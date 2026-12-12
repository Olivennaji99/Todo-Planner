// Server only. Sends reminders and alarms to phones and computers while SkyPlan is closed.
//
// How it works:
// 1. Each device that allows notifications gives us a "push subscription" (an address at Google, Apple,
//    Mozilla or Microsoft's push service) and uploads its upcoming reminders for the next week.
// 2. We keep, for every owner (an account, or a single device when not logged in), the time of the next
//    reminder in one sorted list.
// 3. Upstash QStash calls /api/push/wake at that exact time (like an alarm clock for the server); the wake
//    sends whatever is due, then asks QStash to call again at the next reminder time.
// A daily Vercel cron also calls the wake, in case a call was ever lost.
import { createHash, createHmac, timingSafeEqual } from "crypto";
import webpush from "web-push";
import type { Store } from "./db";
import { envEnding } from "./db";

export type PushSub = { endpoint: string; keys: { p256dh: string; auth: string } };

/** One notification to send */
export type PushEvent = {
  key: string;
  /** time in ms */
  at: number;
  title: string;
  body: string;
  /** ring as an alarm (stays on screen, repeats twice a minute apart until stopped) */
  alarm: boolean;
  /** notification tag: a repeat replaces the earlier one instead of stacking */
  tag?: string;
  /** repeat of an alarm that hasn't been stopped yet */
  again?: number;
};

type OwnerDoc = { subs: Record<string, PushSub>; events: PushEvent[]; base: string; updated: number };

const DUE = "push:due";
const WAKE_AT = "push:wake-at";
const k = {
  owner: (o: string) => `push:owner:${o}`,
  subOwner: (h: string) => `push:sub:${h}`,
  sent: (o: string, key: string) => `push:sent:${o}:${key}`,
  ack: (o: string, tag: string) => `push:ack:${o}:${tag}`,
  vapid: "push:vapid",
  last: (h: string) => `push:last:${h}`,
  got: (h: string) => `push:got:${h}`,
};
const WEEK = 60 * 60 * 24 * 7;

/** send this early so it arrives on time */
const LEAD = 15_000;
/** don't send reminders older than this (e.g. the server was asleep) */
const STALE = 15 * 60_000;
export const MAX_EVENTS = 400;
const ALARM_REPEATS = 2;

export const subHash = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex").slice(0, 32);

/* ---------------- QStash ---------------- */

const QSTASH_TOKEN = envEnding("QSTASH_TOKEN");
const QSTASH_URL = (envEnding("QSTASH_URL") || "https://qstash.upstash.io").replace(/\/$/, "");
const SIGNING_KEYS = [envEnding("QSTASH_CURRENT_SIGNING_KEY"), envEnding("QSTASH_NEXT_SIGNING_KEY")].filter(Boolean);
// on your computer: npm run dev, or next start with SKYPLAN_FILE_DB=1
const DEV = process.env.NODE_ENV !== "production" || process.env.SKYPLAN_FILE_DB === "1";

/** Closed-app alarms need QStash on the live site. On your computer, a timer stands in for it. */
export const pushReady = () => Boolean(QSTASH_TOKEN) || DEV;
/** on your computer without QStash, the wake-up timer calls the wake route itself */
export const localTimer = () => !QSTASH_TOKEN && DEV;

let devTimer: ReturnType<typeof setTimeout> | null = null;

async function callAt(base: string, at: number) {
  const url = `${base}/api/push/wake`;
  if (!QSTASH_TOKEN) {
    // development only: wake ourselves up with a timer
    if (devTimer) clearTimeout(devTimer);
    devTimer = setTimeout(() => void fetch(url, { method: "POST" }).catch(() => {}), Math.max(0, at - Date.now()));
    return;
  }
  const res = await fetch(`${QSTASH_URL}/v2/publish/${url}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${QSTASH_TOKEN}`,
      "Upstash-Not-Before": String(Math.floor(at / 1000)),
      "Upstash-Retries": "2",
      "Content-Type": "application/json",
    },
    body: "{}",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`QStash ${res.status}: ${await res.text()}`);
}

const b64url = (b: Buffer) => b.toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

/** Checks that a wake call really came from QStash (signed with our signing keys) */
export function fromQStash(signature: string | null, body: string): boolean {
  if (!signature || !SIGNING_KEYS.length) return false;
  const [h, p, sig] = signature.split(".");
  if (!h || !p || !sig) return false;
  for (const key of SIGNING_KEYS) {
    const want = Buffer.from(b64url(createHmac("sha256", key).update(`${h}.${p}`).digest()));
    const got = Buffer.from(sig.replace(/=+$/, ""));
    if (want.length !== got.length || !timingSafeEqual(want, got)) continue;
    try {
      const claims = JSON.parse(Buffer.from(p, "base64url").toString()) as {
        iss?: string; exp?: number; nbf?: number; body?: string;
      };
      const now = Date.now() / 1000;
      if (claims.iss !== "Upstash") return false;
      if (claims.exp && now > claims.exp + 60) return false;
      if (claims.nbf && now < claims.nbf - 60) return false;
      const bodyHash = b64url(createHash("sha256").update(body).digest());
      return (claims.body ?? "").replace(/=+$/, "") === bodyHash;
    } catch {
      return false;
    }
  }
  return false;
}

/* ---------------- Web Push keys ---------------- */

async function vapid(store: Store): Promise<{ publicKey: string; privateKey: string }> {
  const saved = await store.get(k.vapid);
  if (saved) return JSON.parse(saved);
  const fresh = webpush.generateVAPIDKeys();
  await store.set(k.vapid, JSON.stringify(fresh), { nx: true });
  return JSON.parse((await store.get(k.vapid)) ?? JSON.stringify(fresh));
}

export const publicKey = async (store: Store) => (await vapid(store)).publicKey;

/* ---------------- Schedules ---------------- */

async function getOwner(store: Store, owner: string): Promise<OwnerDoc | null> {
  const raw = await store.get(k.owner(owner));
  return raw ? (JSON.parse(raw) as OwnerDoc) : null;
}

const putOwner = (store: Store, owner: string, doc: OwnerDoc) =>
  store.set(k.owner(owner), JSON.stringify(doc), { ex: 60 * 60 * 24 * 60 });

/** Alarms repeat a minute apart until stopped */
function withRepeats(events: PushEvent[]): PushEvent[] {
  const out: PushEvent[] = [];
  for (const e of events) {
    out.push({ ...e, tag: e.key });
    if (e.alarm) for (let i = 1; i <= ALARM_REPEATS; i++) out.push({ ...e, key: `${e.key}|again${i}`, tag: e.key, at: e.at + i * 60_000, again: i });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** The next time this owner has something to send (not counting what's already sent) */
function nextAt(doc: OwnerDoc, after: number): number | null {
  for (const e of doc.events) if (e.at > after) return e.at;
  return null;
}

async function setDue(store: Store, owner: string, at: number | null, base: string) {
  if (at === null) return store.zrem(DUE, owner);
  await store.zadd(DUE, at, owner);
  await ensureWake(store, base, at);
}

/** Makes sure the server will wake up by `at` */
async function ensureWake(store: Store, base: string, at: number) {
  const planned = Number((await store.get(WAKE_AT)) ?? 0);
  // a wake is already coming before then (and it hasn't been missed)
  if (planned && planned <= at && planned > Date.now() - 2 * 60_000) return;
  await callAt(base, at - LEAD);
  await store.set(WAKE_AT, String(at), { ex: 60 * 60 * 24 * 8 });
}

/** Saves a device's upcoming reminders. `owner` is an account (all its devices get them) or the device itself. */
export async function saveSchedule(store: Store, owner: string, sub: PushSub, events: PushEvent[], base: string) {
  const h = subHash(sub.endpoint);
  // this device belonged to someone else (e.g. it logged out): stop sending it their reminders
  const before = await store.get(k.subOwner(h));
  if (before && before !== owner) await removeSub(store, before, h);
  await store.set(k.subOwner(h), owner, { ex: 60 * 60 * 24 * 60 });

  const doc = (await getOwner(store, owner)) ?? { subs: {}, events: [], base, updated: 0 };
  doc.subs[h] = sub;
  // keep a test alarm that's on its way
  const tests = doc.events.filter((e) => e.key.startsWith("test|") && e.at > Date.now());
  doc.events = [...withRepeats(events), ...tests].sort((a, b) => a.at - b.at);
  doc.base = base;
  doc.updated = Date.now();
  await putOwner(store, owner, doc);
  await setDue(store, owner, nextAt(doc, Date.now()), base);
}

/** Adds one notification (the "send a test" button) */
export async function addEvent(store: Store, owner: string, e: PushEvent, base: string) {
  const doc = await getOwner(store, owner);
  if (!doc) return false;
  doc.events = [...doc.events, ...withRepeats([e])].sort((a, b) => a.at - b.at);
  await putOwner(store, owner, doc);
  await setDue(store, owner, nextAt(doc, Date.now()), base);
  return true;
}

/** Device turned alarms off, or its address stopped working */
export async function removeSub(store: Store, owner: string, h: string) {
  const doc = await getOwner(store, owner);
  if (!doc) return;
  delete doc.subs[h];
  if (Object.keys(doc.subs).length) await putOwner(store, owner, doc);
  else {
    await store.del(k.owner(owner));
    await store.zrem(DUE, owner);
  }
  if ((await store.get(k.subOwner(h))) === owner) await store.del(k.subOwner(h));
}

export async function ownerOf(store: Store, endpoint: string) {
  return store.get(k.subOwner(subHash(endpoint)));
}

/** The alarm was stopped (notification tapped or closed): don't ring it again */
export async function ack(store: Store, owner: string, tag: string) {
  await store.set(k.ack(owner, tag), "1", { ex: 60 * 60 * 3 });
}

/** Delete everything for an account (when the account is deleted) */
export async function forgetOwner(store: Store, owner: string) {
  const doc = await getOwner(store, owner);
  if (doc) for (const h of Object.keys(doc.subs)) if ((await store.get(k.subOwner(h))) === owner) await store.del(k.subOwner(h));
  await store.del(k.owner(owner));
  await store.zrem(DUE, owner);
}

/* ---------------- Sending ---------------- */

async function sendTo(store: Store, owner: string, doc: OwnerDoc, e: PushEvent) {
  const keys = await vapid(store);
  const payload = JSON.stringify({ title: e.title, body: e.body, tag: e.tag ?? e.key, alarm: e.alarm, again: e.again ?? 0, at: e.at });
  await Promise.all(
    Object.entries(doc.subs).map(async ([h, sub]) => {
      // a brief network problem shouldn't lose an alarm: try up to 3 times
      for (let attempt = 1; ; attempt++) {
        try {
          const res = await webpush.sendNotification(sub, payload, {
            vapidDetails: { subject: doc.base.startsWith("https://") ? doc.base : "mailto:alarms@skyplan.app", ...keys },
            TTL: 10 * 60,
            urgency: "high",
            timeout: 8000,
          });
          return void (await noteSent(store, h, e, res.statusCode));
        } catch (err) {
          const code = (err as { statusCode?: number }).statusCode;
          console.error(`push failed (try ${attempt})`, code ?? "no answer", (err as Error).message);
          const temporary = !code || code === 429 || code >= 500;
          if (temporary && attempt < 3) {
            await new Promise((r) => setTimeout(r, attempt * 1500));
            continue;
          }
          await noteSent(store, h, e, code ?? 0);
          if (code === 404 || code === 410) await removeSub(store, owner, h); // the device unsubscribed or reinstalled
          return;
        }
      }
    }),
  );
}

/** Remembers the last alarm sent to a device, for the status in Settings */
const noteSent = (store: Store, h: string, e: PushEvent, code: number) =>
  store.set(k.last(h), JSON.stringify({ title: e.title, sentAt: Date.now(), ok: code >= 200 && code < 300 }), { ex: WEEK });

/** The device tells us when a notification really arrived */
export const noteReceived = (store: Store, endpoint: string) =>
  store.set(k.got(subHash(endpoint)), String(Date.now()), { ex: WEEK });

export type PushStatus = {
  next: { title: string; at: number } | null;
  last: { title: string; sentAt: number; ok: boolean } | null;
  receivedAt: number | null;
};

/** What the server knows about this device's alarms */
export async function deviceStatus(store: Store, endpoint: string): Promise<PushStatus> {
  const h = subHash(endpoint);
  const owner = await store.get(k.subOwner(h));
  const doc = owner ? await getOwner(store, owner) : null;
  const next = doc?.events.find((e) => e.at > Date.now() && !e.again);
  const last = await store.get(k.last(h));
  const got = await store.get(k.got(h));
  return {
    next: next ? { title: next.title, at: next.at } : null,
    last: last ? JSON.parse(last) : null,
    receivedAt: got ? Number(got) : null,
  };
}

/** Sends everything that's due now, then sets the next wake-up. Returns how many were sent. */
export async function wake(store: Store, base: string): Promise<number> {
  let sent = 0;
  for (let round = 0; round < 3; round++) {
    const now = Date.now();
    const owners = await store.zupto(DUE, now + LEAD);
    if (!owners.length) break;
    for (const owner of owners) {
      const doc = await getOwner(store, owner);
      if (!doc || !Object.keys(doc.subs).length) {
        await store.zrem(DUE, owner);
        continue;
      }
      for (const e of doc.events) {
        if (e.at > now + LEAD || e.at < now - STALE) continue;
        if (e.again && (await store.get(k.ack(owner, e.tag ?? e.key)))) continue; // alarm already stopped
        if (!(await store.set(k.sent(owner, e.key), "1", { nx: true, ex: 60 * 60 * 24 * 2 }))) continue; // already sent
        await sendTo(store, owner, doc, e);
        sent++;
      }
      const next = nextAt(doc, now + LEAD);
      if (next === null) await store.zrem(DUE, owner);
      else await store.zadd(DUE, next, owner);
    }
  }
  // clear first, then look: a plan saved in between then books its own wake-up instead of being missed
  await store.del(WAKE_AT);
  const soonest = await store.zmin(DUE);
  if (soonest !== null) await ensureWake(store, base, Math.max(soonest, Date.now() + LEAD + 1000));
  return sent;
}

/** The address QStash calls back. Always the main site: Vercel's per-deployment addresses can be behind a login. */
export function siteBase(req: Request) {
  const main = process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return main ? `https://${main}` : new URL(req.url).origin;
}

/** Checks a push subscription sent by a browser */
export function validSub(x: unknown): x is PushSub {
  const s = x as PushSub;
  return Boolean(
    s && typeof s.endpoint === "string" && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000 &&
      s.keys && typeof s.keys.p256dh === "string" && typeof s.keys.auth === "string" &&
      s.keys.p256dh.length < 200 && s.keys.auth.length < 100,
  );
}

/** Keeps only well-formed, upcoming events */
export function cleanEvents(x: unknown): PushEvent[] {
  if (!Array.isArray(x)) return [];
  const now = Date.now();
  const limit = now + 8 * 24 * 60 * 60_000;
  return x
    .filter((e) => e && typeof e.key === "string" && typeof e.at === "number" && e.at > now - STALE && e.at < limit)
    .slice(0, MAX_EVENTS)
    .map((e) => ({
      key: String(e.key).slice(0, 120),
      at: Math.round(e.at),
      title: String(e.title ?? "SkyPlan").slice(0, 120),
      body: String(e.body ?? "").slice(0, 240),
      alarm: Boolean(e.alarm),
    }));
}
