import { endSession, fail, json, sameOrigin } from "@/lib/server/auth";
import { getStore } from "@/lib/server/db";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  await endSession(getStore()).catch(() => {});
  return json({ ok: true });
}
