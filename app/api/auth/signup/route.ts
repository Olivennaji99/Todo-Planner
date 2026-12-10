import { randomUUID } from "crypto";
import {
  fail,
  hashPassword,
  json,
  keys,
  MIN_PASSWORD,
  normalizeEmail,
  publicUser,
  readBody,
  sameOrigin,
  startSession,
  tooManyTries,
  validEmail,
  withStore,
  type Account,
} from "@/lib/server/auth";

/** Create an account, then log straight in */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  return withStore(async (store) => {
    const body = await readBody<{ name: string; email: string; password: string }>(req);
    const name = String(body.name ?? "").trim().slice(0, 80);
    const email = normalizeEmail(String(body.email ?? ""));
    const password = String(body.password ?? "");

    if (!validEmail(email)) return fail("That doesn't look like an email address.");
    if (password.length < MIN_PASSWORD) return fail(`Choose a password with at least ${MIN_PASSWORD} characters.`);
    if (password.length > 200) return fail("That password is too long.");
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (await tooManyTries(store, `signup:${ip}`, 10, 60))
      return fail("Too many new accounts from here. Please try again later.", 429);

    const account: Account = {
      id: randomUUID(),
      name,
      email,
      ...(await hashPassword(password)),
      createdAt: Date.now(),
    };
    // nx: only if no account with this email exists (safe even if two sign-ups race)
    const created = await store.set(keys.account(email), JSON.stringify(account), { nx: true });
    if (!created) return fail("There's already an account with this email. Log in instead.", 409);
    await store.set(keys.idToEmail(account.id), email);
    await startSession(store, account);
    return json({ user: publicUser(account) }, 201);
  });
}
