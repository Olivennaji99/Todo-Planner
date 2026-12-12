import { fail, json, readBody, sameOrigin, tooManyTries, withStore } from "@/lib/server/auth";
import { addEvent, ownerOf, subHash } from "@/lib/server/push";

/** Sends a test alarm to this device in a minute, so you can close the app and check it rings */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  return withStore(async (store) => {
    const body = await readBody<{ endpoint: string }>(req);
    const endpoint = String(body.endpoint ?? "");
    const owner = endpoint && (await ownerOf(store, endpoint));
    if (!owner) return fail("Turn on closed-app alarms first.", 400);
    if (await tooManyTries(store, `push-test:${subHash(endpoint)}`, 5, 60)) return fail("That's enough tests for now. Try again in an hour.", 429);
    const at = Date.now() + 60_000;
    await addEvent(
      store,
      owner,
      { key: `test|${at}`, at, title: "Test alarm from SkyPlan", body: "Closed-app alarms are working. Tap to stop.", alarm: true },
      new URL(req.url).origin,
    );
    return json({ ok: true, at });
  });
}
