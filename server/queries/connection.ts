// server/queries/connection.ts
import { AsyncLocalStorage } from "node:async_hooks";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { env } from "../lib/env";
import * as schema from "../../db/schema";

// Neon's pooled endpoint is pgbouncer in transaction mode: no session-level
// prepared statements, so `prepare: false`. SSL + SNI (from the hostname) is
// how Neon routes to the right compute, so it must stay on.
function cleanUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const keep = new URLSearchParams();
    keep.set("sslmode", "require");
    u.search = keep.toString();
    return u.toString();
  } catch {
    return raw;
  }
}

type Db = ReturnType<typeof drizzle<typeof schema>>;

function createClient(url: string) {
  return postgres(cleanUrl(url), {
    max: 1,
    prepare: false,
    ssl: "require",
    idle_timeout: 20,
    connect_timeout: 15,
    // Server-side guards so a stuck query becomes a fast error, never a hang.
    connection: {
      statement_timeout: 12_000,
      idle_in_transaction_session_timeout: 12_000,
    },
  });
}

// Node (local dev, Vercel): one long-lived client.
let client: ReturnType<typeof postgres> | undefined;
let instance: Db | undefined;

// Cloudflare Workers: a socket can't be shared between requests, so each
// request gets its own client (server/worker-entry.ts calls runWithDb).
// Through Hyperdrive the real Neon connections stay warm, so this is cheap.
const requestDb = new AsyncLocalStorage<Db>();

export async function runWithDb<T>(
  url: string,
  fn: () => Promise<T>,
  waitUntil: (p: Promise<unknown>) => void,
): Promise<T> {
  const c = postgres(url, {
    max: 5,
    prepare: false,
    fetch_types: false,
    connect_timeout: 15,
    connection: {
      statement_timeout: 12_000,
      idle_in_transaction_session_timeout: 12_000,
    },
  });
  try {
    return await requestDb.run(drizzle(c, { schema }), fn);
  } finally {
    waitUntil(c.end({ timeout: 5 }).catch(() => {}));
  }
}

export function getDb(): Db {
  const scoped = requestDb.getStore();
  if (scoped) return scoped;
  if (!instance) {
    client = createClient(env.databaseUrl);
    instance = drizzle(client, { schema });
  }
  return instance;
}

// ── Cold-start resilience ─────────────────────────────────────

const CONNECT_PHASE_ERRORS = [
  "econnrefused",
  "enotfound",
  "getaddrinfo",
  "connect_timeout",
  "connection timeout",
  "timeout expired",
  "the database system is starting up",
  "fetch failed",
  "failed to fetch",
  "und_err",
  "timeouterror",
  "aborted",
  "the operation was aborted",
  "connect timeout",
  "write connect_timeout",
];

const IN_FLIGHT_ERRORS = [
  "econnreset",
  "epipe",
  "connection terminated",
  "connection closed",
  "terminating connection",
  "server closed the connection",
  "connection ended unexpectedly",
  "socket hang up",
  "client has encountered a connection error",
  "terminated",
  "cannot use a pool after calling end",
];

function matches(err: unknown, patterns: string[]): boolean {
  let cur: unknown = err;
  for (let depth = 0; depth < 5 && cur; depth++) {
    const text = (
      cur instanceof Error
        ? `${cur.name} ${cur.message} ${(cur as { code?: string }).code ?? ""}`
        : String(cur)
    ).toLowerCase();
    if (patterns.some((p) => text.includes(p))) return true;
    cur = cur instanceof Error ? (cur as { cause?: unknown }).cause : undefined;
  }
  return false;
}

export function isTransientDbError(err: unknown): boolean {
  return matches(err, [...CONNECT_PHASE_ERRORS, ...IN_FLIGHT_ERRORS]);
}

export function isConnectPhaseError(err: unknown): boolean {
  return matches(err, CONNECT_PHASE_ERRORS);
}

export async function withDbRetry<T>(fn: () => Promise<T>): Promise<T> {
  const backoff = [0, 400, 1200, 2500];
  let lastErr: unknown;
  for (let i = 0; i < backoff.length; i++) {
    if (backoff[i]) await new Promise((r) => setTimeout(r, backoff[i]));
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientDbError(err)) throw err;
    }
  }
  throw lastErr;
}
