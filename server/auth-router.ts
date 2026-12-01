import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRouter, publicQuery, authedQuery } from "./middleware";
import { findUserByUsername, bootstrapAccountsIfEmpty } from "./queries/users";
import { verifyPassword, generateToken } from "./lib/auth";
import { ErrorMessages } from "../contracts/constants";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Enter your username"),
  password: z.string().min(1, "Enter your password"),
});

const invalid = () =>
  new TRPCError({ code: "UNAUTHORIZED", message: "Invalid username or password" });

export const authRouter = createRouter({
  login: publicQuery
    .input(loginSchema)
    .mutation(async ({ input }) => {
      let user = await findUserByUsername(input.username);

      // First run only (no accounts at all): create owner + manager.
      if (!user) {
        await bootstrapAccountsIfEmpty();
        user = await findUserByUsername(input.username);
      }
      if (!user) throw invalid();

      if (!(await verifyPassword(input.password, user.passwordHash))) {
        throw invalid();
      }

      return {
        success: true,
        token: generateToken(user),
        user: {
          id: user.id,
          username: user.username,
          name: user.name,
          role: user.role,
        },
      };
    }),

  me: authedQuery.query(async ({ ctx }) => {
    if (!ctx.user) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: ErrorMessages.unauthenticated,
      });
    }
    return {
      id: ctx.user.id,
      username: ctx.user.username,
      email: ctx.user.email,
      name: ctx.user.name,
      role: ctx.user.role,
      avatar: ctx.user.avatar,
    };
  }),

  logout: authedQuery.mutation(async () => {
    return { success: true };
  }),
});
