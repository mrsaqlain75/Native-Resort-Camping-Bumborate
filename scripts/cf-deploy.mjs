// Build the site and deploy it to Cloudflare Workers (Sadevzlabs account).
//
//   node scripts/cf-deploy.mjs           build + deploy
//   node scripts/cf-deploy.mjs --dry     build + check the bundle only
//
// Wrangler's login for this project lives in .wrangler-home/ (gitignored), so
// it never mixes with the Chitral Bazaar account's login on this computer.
// First time on a new computer: XDG_CONFIG_HOME=.wrangler-home npx wrangler login
import { spawnSync } from "node:child_process";
import path from "node:path";

const env = { ...process.env, XDG_CONFIG_HOME: path.resolve(".wrangler-home") };
const shell = process.platform === "win32";
function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit", env, shell });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run("npx", ["vite", "build"]);
run("npx", ["wrangler", "deploy", ...(process.argv.includes("--dry") ? ["--dry-run"] : [])]);
