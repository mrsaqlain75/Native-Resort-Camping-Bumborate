// server/lib/auth.ts
import bcrypt from "bcryptjs";
import jwt, { type SignOptions, type JwtPayload } from "jsonwebtoken";
import { z } from "zod";
import { env } from "./env";

const SALT_ROUNDS = 10;

// Login usernames: lowercase letters, digits, dot, underscore, hyphen.
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9._-]{3,32}$/,
    "Username must be 3–32 characters: letters, numbers, dot, underscore or hyphen"
  );

export const newPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long");

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export type TokenPayload = JwtPayload & {
  userId?: number;
  role?: string;
  // users.token_version at the time the token was issued.
  tv?: number;
};

export function generateToken(user: {
  id: number;
  role: string;
  tokenVersion: number;
}): string {
  const options = {
    expiresIn: env.jwtExpiresIn || "7d",
  } as SignOptions;
  return jwt.sign(
    { userId: user.id, role: user.role, tv: user.tokenVersion },
    env.jwtSecret,
    options
  );
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, env.jwtSecret) as TokenPayload;
  } catch {
    return null;
  }
}

export function getTokenFromHeaders(headers: Headers): string | null {
  const authHeader = headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  return authHeader.substring(7);
}
