import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { createRouter, authedQuery, adminQuery } from "./middleware";
import { getDb } from "./queries/connection";
import * as schema from "../db/schema";
import {
  usernameSchema,
  newPasswordSchema,
  verifyPassword,
  hashPassword,
  generateToken,
} from "./lib/auth";
import { findUserById } from "./queries/users";

async function requireCurrentPassword(userId: number, password: string) {
  const user = await findUserById(userId);
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Current password is incorrect" });
  }
  return user;
}

// Account settings (/account). Owner-only procedures manage other users.
export const accountRouter = createRouter({
  changeUsername: authedQuery
    .input(z.object({ currentPassword: z.string().min(1), newUsername: usernameSchema }))
    .mutation(async ({ input, ctx }) => {
      const user = await requireCurrentPassword(ctx.user.id, input.currentPassword);
      if (input.newUsername === user.username) return { username: user.username };

      const db = getDb();
      const taken = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(eq(schema.users.username, input.newUsername), ne(schema.users.id, user.id)))
        .limit(1);
      if (taken.length > 0) {
        throw new TRPCError({ code: "CONFLICT", message: "That username is already taken" });
      }

      await db
        .update(schema.users)
        .set({ username: input.newUsername })
        .where(eq(schema.users.id, user.id));
      return { username: input.newUsername };
    }),

  // Changes your own password and signs out every other device. Returns a
  // fresh token so this device stays signed in.
  changePassword: authedQuery
    .input(z.object({ currentPassword: z.string().min(1), newPassword: newPasswordSchema }))
    .mutation(async ({ input, ctx }) => {
      const user = await requireCurrentPassword(ctx.user.id, input.currentPassword);
      const [updated] = await getDb()
        .update(schema.users)
        .set({
          passwordHash: await hashPassword(input.newPassword),
          tokenVersion: sql`${schema.users.tokenVersion} + 1`,
        })
        .where(eq(schema.users.id, user.id))
        .returning({
          id: schema.users.id,
          role: schema.users.role,
          tokenVersion: schema.users.tokenVersion,
        });
      return { token: generateToken(updated) };
    }),

  // Owner: the other accounts whose password can be reset.
  listUsers: adminQuery.query(async ({ ctx }) => {
    return getDb()
      .select({
        id: schema.users.id,
        username: schema.users.username,
        name: schema.users.name,
        role: schema.users.role,
      })
      .from(schema.users)
      .where(ne(schema.users.id, ctx.user.id))
      .orderBy(asc(schema.users.username));
  }),

  // Owner: set a new password for another account (e.g. a forgotten manager
  // password). That account is signed out everywhere.
  resetPassword: adminQuery
    .input(z.object({ userId: z.number().int(), newPassword: newPasswordSchema }))
    .mutation(async ({ input, ctx }) => {
      if (input.userId === ctx.user.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Use Change Password for your own account",
        });
      }
      const target = await findUserById(input.userId);
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });

      await getDb()
        .update(schema.users)
        .set({
          passwordHash: await hashPassword(input.newPassword),
          tokenVersion: sql`${schema.users.tokenVersion} + 1`,
        })
        .where(eq(schema.users.id, target.id));
      return { username: target.username };
    }),
});
