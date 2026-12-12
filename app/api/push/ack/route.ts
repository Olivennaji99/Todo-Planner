import { fail, json, readBody, sameOrigin, withStore } from "@/lib/server/auth";
import { ack, ownerOf } from "@/lib/server/push";

/** An alarm was stopped on a device (tapped or swiped away): don't ring it again */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  return withStore(async (store) => {
    const body = await readBody<{ endpoint: string; tag: string }>(req);
    const endpoint = String(body.endpoint ?? "");
    const tag = String(body.tag ?? "").slice(0, 120);
    const owner = endpoint && tag && (await ownerOf(store, endpoint));
    if (owner) await ack(store, owner, tag);
    return json({ ok: true });
  });
}
