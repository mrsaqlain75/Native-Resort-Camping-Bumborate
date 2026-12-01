import { verifyToken, getTokenFromHeaders } from "./auth";
import { findUserById } from "../queries/users";
import { withDbRetry } from "../queries/connection";

export async function authenticateRequest(headers: Headers) {
  const token = getTokenFromHeaders(headers);
  if (!token) return null;

  const decoded = verifyToken(token);
  if (!decoded || !decoded.userId) return null;

  // Retry through a Neon cold start so a valid session isn't rejected.
  const user = await withDbRetry(() => findUserById(decoded.userId!));
  if (!user) return null;

  // A password change/reset bumps token_version: older tokens (other
  // devices) stop working. Tokens issued before versioning carry no `tv`
  // and are treated as version 0.
  if ((decoded.tv ?? 0) !== user.tokenVersion) return null;

  return user;
}
