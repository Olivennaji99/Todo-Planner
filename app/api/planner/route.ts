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
    const data = body.json;
    if (typeof data !== "string") return fail("Nothing to save.");
    if (data.length > MAX_BYTES) return fail("Your planner is too big to save. Try deleting old plans.", 413);
    try {
      const parsed = JSON.parse(data) as { tasks?: unknown };
      if (!Array.isArray(parsed.tasks)) throw new Error();
    } catch {
      return fail("That isn't a SkyPlan planner.");
    }
    const doc = { json: data, updatedAt: Date.now() };
    await store.set(keys.planner(account.id), JSON.stringify(doc));
    return json({ updatedAt: doc.updatedAt });
  });
}
