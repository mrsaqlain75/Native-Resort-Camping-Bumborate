// Local development server. Production runs on Vercel via api/index.ts.
import { serve } from "@hono/node-server";
import app from "./app";

// Production (Cloudflare/Vercel) runs in UTC. The postgres driver reads the
// stored UTC timestamps in the process timezone, so a PC set to Pakistan
// time would see every time 5 hours off. Match production.
process.env.TZ = "UTC";

const port = Number(process.env.PORT) || 3000;

serve({ fetch: app.fetch, port, hostname: "0.0.0.0" }, () => {
  console.log(`API dev server running on http://localhost:${port}`);
});
