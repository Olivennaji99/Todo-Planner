import {
  checkPassword,
  fail,
  findAccount,
  hashPassword,
  json,
  normalizeEmail,
  publicUser,
  readBody,
  sameOrigin,
  startSession,
  tooManyTries,
  withStore,
} from "@/lib/server/auth";

const WRONG = "That email and password don't match. Check them and try again.";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Not allowed.", 403);
  return withStore(async (store) => {
    const body = await readBody<{ email: string; password: string }>(req);
    const email = normalizeEmail(String(body.email ?? ""));
    const password = String(body.password ?? "");
    if (!email || !password) return fail("Enter your email and password.");
    if (await tooManyTries(store, `login:${email}`))
      return fail("Too many tries. Please wait 15 minutes and try again.", 429);

    const account = await findAccount(store, email);
    if (!account) {
      await hashPassword(password); // take the same time either way, so emails can't be probed
      return fail(WRONG, 401);
    }
    if (!(await checkPassword(password, account))) return fail(WRONG, 401);
    await startSession(store, account);
    return json({ user: publicUser(account) });
  });
}
