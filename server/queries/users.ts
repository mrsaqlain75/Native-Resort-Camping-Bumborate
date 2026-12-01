import { eq, sql } from "drizzle-orm";
import * as schema from "../../db/schema";
import type { InsertUser, User } from "../../db/schema";
import { getDb } from "./connection";
import { env } from "../lib/env";
import { hashPassword } from "../lib/auth";

export async function findUserByUsername(username: string): Promise<User | undefined> {
  const rows = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.username, username.trim().toLowerCase()))
    .limit(1);
  return rows.at(0);
}

export async function findUserById(id: number): Promise<User | undefined> {
  const rows = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, id))
    .limit(1);
  return rows.at(0);
}

async function countUsers(): Promise<number> {
  const [row] = await getDb()
    .select({ n: sql<number>`COUNT(*)::int` })
    .from(schema.users);
  return Number(row?.n ?? 0);
}

async function createUser(data: InsertUser): Promise<void> {
  await getDb().insert(schema.users).values(data).onConflictDoNothing();
}

// First-run setup only: creates the owner ("owner") and manager ("manager")
// accounts from the env passwords when the users table is completely empty.
// Once any account exists this does nothing, so renaming an account can
// never let the original setup credentials recreate one.
export async function bootstrapAccountsIfEmpty(): Promise<void> {
  if ((await countUsers()) > 0) return;

  await createUser({
    email: env.ownerEmail,
    username: "owner",
    passwordHash: await hashPassword(env.ownerPassword),
    name: "Owner",
    role: "admin",
  });
  await createUser({
    email: env.managerEmail || "manager@nativeresort.com",
    username: "manager",
    passwordHash: await hashPassword(env.managerPassword || "Manager@123"),
    name: "Manager",
    role: "manager",
  });
}
