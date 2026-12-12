import { fail, json, readBody, sameOrigin, withStore } from "@/lib/server/auth";
import { deviceStatus, noteReceived, ownerOf } from "@/lib/server/push";

/** This device's next alarm, the last one sent, and when it arrived. `received` = one has just arrived. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  return withStore(async (store) => {
    const body = await readBody<{ endpoint: string; received: boolean }>(req);
    const endpoint = String(body.endpoint ?? "");
    if (!endpoint || !(await ownerOf(store, endpoint))) return json(null); // not registered yet
    if (body.received) await noteReceived(store, endpoint);
    return json(await deviceStatus(store, endpoint));
  });
}
