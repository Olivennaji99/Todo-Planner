import { currentAccount, fail, json, readBody, sameOrigin, tooManyTries, withStore } from "@/lib/server/auth";
import { getStore } from "@/lib/server/db";
import { cleanEvents, ownerOf, publicKey, pushReady, removeSub, saveSchedule, subHash, validSub } from "@/lib/server/push";

/** Can this site send alarms while the app is closed? (and the key browsers need to subscribe) */
export async function GET() {
  const store = getStore();
  if (!store || !pushReady()) return json({ ready: false });
  try {
    return json({ ready: true, publicKey: await publicKey(store) });
  } catch (e) {
    console.error(e);
    return json({ ready: false });
  }
}

/** Saves this device's upcoming reminders and alarms */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  if (!pushReady()) return fail("Closed-app alarms aren't switched on for this site yet.", 503);
  return withStore(async (store) => {
    const body = await readBody<{ subscription: unknown; events: unknown }>(req);
    if (!validSub(body.subscription)) return fail("That device address doesn't look right.");
    const sub = body.subscription;
    const h = subHash(sub.endpoint);
    if (await tooManyTries(store, `push:${h}`, 300, 10)) return fail("Too many updates. Please wait a few minutes.", 429);
    const account = await currentAccount(store);
    const owner = account ? `acct:${account.id}` : `dev:${h}`;
    const events = cleanEvents(body.events);
    await saveSchedule(store, owner, { endpoint: sub.endpoint, keys: sub.keys }, events, new URL(req.url).origin);
    return json({ ok: true, count: events.length });
  });
}

/** Stops sending alarms to this device */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  return withStore(async (store) => {
    const body = await readBody<{ endpoint: string }>(req);
    const endpoint = String(body.endpoint ?? "");
    const owner = endpoint && (await ownerOf(store, endpoint));
    if (owner) await removeSub(store, owner, subHash(endpoint));
    return json({ ok: true });
  });
}
