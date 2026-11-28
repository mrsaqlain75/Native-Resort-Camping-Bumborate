// Cloudflare Workers entry (wrangler.jsonc `main`).
//
// The React app is served by Workers static assets (dist/, single-page-app
// fallback); only /api/* and /health reach this code (`run_worker_first`).
// Each request gets its own database client through Hyperdrive — see
// runWithDb in server/queries/connection.ts.
import app from "./app";
import { runWithDb } from "./queries/connection";

type Env = {
  HYPERDRIVE: { connectionString: string };
};
// The parts of Cloudflare's ExecutionContext this entry uses.
type Ctx = { waitUntil(promise: Promise<unknown>): void; passThroughOnException(): void };

export default {
  async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
    return runWithDb(
      env.HYPERDRIVE.connectionString,
      async () => app.fetch(request, env, ctx as never),
      (p) => ctx.waitUntil(p),
    );
  },
};
