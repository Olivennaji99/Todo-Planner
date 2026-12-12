import { currentAccount, fail, json, keys, readBody, sameOrigin, withStore } from "@/lib/server/auth";

const MAX_BYTES = 900_000;

/** Your saved planner: { json, updatedAt } or { json: null } if nothing is saved yet */
export async function GET() {
  return withStore(async (store) => {
    const account = await currentAccount(store);
    if (!account) return fail("Please log in again.", 401);
    const raw = await store.get(keys.planner(account.id));
    return json(raw ? JSON.parse(raw) : { json: null, updatedAt: 0 });
  });
}

/** Save your planner */
export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  return withStore(async (store) => {
    const account = await currentAccount(store);
    if (!account) return fail("Please log in again.", 401);
    const body = await readBody<{ json: string }>(req);
    let data = body.json;
    if (typeof data !== "string") return fail("Nothing to save.");
    if (data.length > MAX_BYTES) return fail("Your planner is too big to save. Try deleting old plans or notepad pages.", 413);
    try {
      const parsed = JSON.parse(data) as Record<string, unknown>;
      if (!Array.isArray(parsed.tasks)) throw new Error();
      // A device still running an older SkyPlan doesn't know about these and leaves them out: keep what's saved
      const missing = ["read", "notes"].filter((k) => !(k in parsed));
      const saved = missing.length ? await store.get(keys.planner(account.id)) : null;
      if (saved) {
        const before = JSON.parse((JSON.parse(saved) as { json: string }).json) as Record<string, unknown>;
        for (const k of missing) if (k in before) parsed[k] = before[k];
        data = JSON.stringify(parsed);
      }
    } catch {
      return fail("That isn't a SkyPlan planner.");
    }
    const doc = { json: data, updatedAt: Date.now() };
    await store.set(keys.planner(account.id), JSON.stringify(doc));
    return json({ updatedAt: doc.updatedAt });
  });
}
