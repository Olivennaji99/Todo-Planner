import {
  checkPassword,
  currentAccount,
  endSession,
  fail,
  hashPassword,
  json,
  keys,
  MIN_PASSWORD,
  readBody,
  sameOrigin,
  saveAccount,
  tooManyTries,
  withStore,
} from "@/lib/server/auth";
import { forgetOwner } from "@/lib/server/push";

/** Change your password (needs the current one) */
export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  return withStore(async (store) => {
    const account = await currentAccount(store);
    if (!account) return fail("Please log in again.", 401);
    const body = await readBody<{ current: string; next: string }>(req);
    const next = String(body.next ?? "");
    if (await tooManyTries(store, `password:${account.id}`)) return fail("Too many tries. Please wait 15 minutes.", 429);
    if (!(await checkPassword(String(body.current ?? ""), account))) return fail("Your current password isn't right.", 401);
    if (next.length < MIN_PASSWORD) return fail(`Choose a new password with at least ${MIN_PASSWORD} characters.`);
    await saveAccount(store, { ...account, ...(await hashPassword(next)) });
    return json({ ok: true });
  });
}

/** Delete your account and everything saved in it (needs your password) */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  return withStore(async (store) => {
    const account = await currentAccount(store);
    if (!account) return fail("Please log in again.", 401);
    const body = await readBody<{ password: string }>(req);
    if (await tooManyTries(store, `password:${account.id}`)) return fail("Too many tries. Please wait 15 minutes.", 429);
    if (!(await checkPassword(String(body.password ?? ""), account))) return fail("That password isn't right.", 401);
    await store.del(keys.planner(account.id));
    await forgetOwner(store, `acct:${account.id}`);
    await store.del(keys.idToEmail(account.id));
    await store.del(keys.account(account.email));
    await endSession(store);
    return json({ ok: true });
  });
}
