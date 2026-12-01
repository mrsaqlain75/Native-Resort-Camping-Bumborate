# Hosting on Cloudflare Workers

Live: https://admin.nativeresortkalash.com (also https://native-resort-camping.sadevzlabs.workers.dev)
Account: Sadevzlabs@gmail.com's Cloudflare account (`9e574458…`, pinned in `wrangler.jsonc`).

| Piece | How it runs |
|---|---|
| React app (`dist/`) | Workers static assets, single-page-app fallback (free, unlimited) |
| API (`server/app.ts`, Hono + tRPC) | Worker `native-resort-camping`, entry `server/worker-entry.ts`; only `/api/*` and `/health` reach it |
| Database | Neon via Hyperdrive `native-resort-db` (query cache off); one client per request (`runWithDb` in `server/queries/connection.ts`) |
| Placement | `aws:ap-southeast-1`, next to Neon (Singapore) |

## Deploy

```bash
npm run cf:deploy     # vite build + wrangler deploy
```

Wrangler's login for this project is kept in `.wrangler-home/` (gitignored),
separate from any other Cloudflare account on the same computer. On a new
computer: `XDG_CONFIG_HOME=.wrangler-home npx wrangler login`.

## Secrets

Set with `XDG_CONFIG_HOME=.wrangler-home npx wrangler secret put NAME`:
`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `OWNER_EMAIL`, `OWNER_PASSWORD`,
`MANAGER_EMAIL`, `MANAGER_PASSWORD`, `CLOUDINARY_CLOUD_NAME`,
`CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.

## Notes

- Vercel still works from the same code (`vercel.json`, `api/index.js`).
- Workers Free allows 10 ms CPU per request; a login (bcrypt) needs more but
  usually passes on the burst allowance. If logins ever fail with a 503,
  subscribe this account to Workers Paid ($5/month).
