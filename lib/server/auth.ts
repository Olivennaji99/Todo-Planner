// Server only. Accounts: create, check passwords, log-in sessions.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { promisify } from "util";
import { getStore, type Store } from "./db";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const SESSION_COOKIE = "skyplan_session";
const SESSION_DAYS = 90;
const SESSION_SECONDS = SESSION_DAYS * 24 * 3600;

export type Account = {
  id: string;
  name: string;
  email: string;
  /** scrypt hash and salt, base64 */
  hash: string;
  salt: string;
  createdAt: number;
};
export type PublicUser = { id: string; name: string; email: string };

export const publicUser = (a: Account): PublicUser => ({ id: a.id, name: a.name, email: a.email });

/* ---------- keys in the database ---------- */
export const keys = {
  account: (email: string) => `account:${email}`,
  idToEmail: (id: string) => `account-id:${id}`,
  session: (tokenHash: string) => `session:${tokenHash}`,
  planner: (id: string) => `planner:${id}`,
  attempts: (what: string) => `attempts:${what}`,
};

export const normalizeEmail = (e: string) => e.trim().toLowerCase();
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;
export const MIN_PASSWORD = 8;

/* ---------- passwords ---------- */
export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return { hash: hash.toString("base64"), salt: salt.toString("base64") };
}

export async function checkPassword(password: string, account: Account): Promise<boolean> {
  const expected = Buffer.from(account.hash, "base64");
  const actual = await scrypt(password, Buffer.from(account.salt, "base64"), expected.length);
  return timingSafeEqual(expected, actual);
}

/* ---------- accounts ---------- */
export async function findAccount(store: Store, email: string): Promise<Account | null> {
  const raw = await store.get(keys.account(normalizeEmail(email)));
  return raw ? (JSON.parse(raw) as Account) : null;
}

export async function saveAccount(store: Store, a: Account) {
  await store.set(keys.account(a.email), JSON.stringify(a));
}

/* ---------- sessions (only a hash of the token is stored, so a database leak can't log anyone in) ---------- */
const tokenHash = (t: string) => createHash("sha256").update(t).digest("base64url");

export async function startSession(store: Store, account: Account) {
  const token = randomBytes(32).toString("base64url");
  await store.set(keys.session(tokenHash(token)), account.id, { ex: SESSION_SECONDS });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function endSession(store: Store | null) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token && store) await store.del(keys.session(tokenHash(token)));
  jar.delete(SESSION_COOKIE);
}

/** The logged-in account, or null */
export async function currentAccount(store: Store): Promise<Account | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = await store.get(keys.session(tokenHash(token)));
  if (!id) return null;
  const email = await store.get(keys.idToEmail(id));
  return email ? findAccount(store, email) : null;
}

/* ---------- request helpers ---------- */

/** Blocks other websites from posting to these routes with your cookie (CSRF). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // same-origin fetches from older browsers may omit it; the cookie is SameSite=Lax
  try {
    return new URL(origin).host === new URL(req.url).host || new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const fail = (message: string, status = 400) => json({ error: message }, status);

export const NOT_SET_UP =
  "Accounts aren't switched on for this site yet. The site owner needs to connect a database (README → Accounts).";

/** Runs a route with the database, turning surprises into a friendly error */
export async function withStore(fn: (store: Store) => Promise<Response>): Promise<Response> {
  const store = getStore();
  if (!store) return fail(NOT_SET_UP, 503);
  try {
    return await fn(store);
  } catch (e) {
    console.error(e);
    return fail("Something went wrong on our side. Please try again in a moment.", 500);
  }
}

/** Slows down password guessing: at most `max` tries per `minutes` */
export async function tooManyTries(store: Store, what: string, max = 10, minutes = 15): Promise<boolean> {
  return (await store.incr(keys.attempts(what), minutes * 60)) > max;
}

export async function readBody<T>(req: Request): Promise<Partial<T>> {
  try {
    return (await req.json()) as Partial<T>;
  } catch {
    return {};
  }
}
