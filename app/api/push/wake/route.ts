import { fail, json, tooManyTries, withStore } from "@/lib/server/auth";
import { fromQStash, localTimer, wake } from "@/lib/server/push";

// Called by Upstash QStash at each reminder time, and once a day by a Vercel cron as a safety net.
export const maxDuration = 60;

async function handle(req: Request) {
  const body = req.method === "POST" ? await req.text() : "";
  const cron = process.env.CRON_SECRET && req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
  const trusted = cron || localTimer() || fromQStash(req.headers.get("upstash-signature"), body);
  return withStore(async (store) => {
    // anyone else may only nudge it once a minute (it only ever sends what's already due)
    if (!trusted && (await tooManyTries(store, "push-wake", 1, 1))) return fail("Too soon.", 429);
    const base = process.env.VERCEL_PROJECT_PRODUCTION_URL && cron
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : new URL(req.url).origin;
    return json({ sent: await wake(store, base) });
  });
}

export const GET = handle;
export const POST = handle;
