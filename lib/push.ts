"use client";
// Closed-app alarms: this device subscribes to push messages and uploads its upcoming reminders,
// so the server can send them at the right time even when SkyPlan isn't open.
import { useCallback, useEffect, useState } from "react";
import { registerServiceWorker } from "./alerts";
import { addDays, toKey } from "./date";
import { eveningEvent } from "./missed";
import { eventsFor, occursOn } from "./plan";
import type { Task } from "./types";

const OFF_KEY = "skyplan-push-off";
const CHANGE = "skyplan-push-change";
/** how far ahead to upload reminders (the app re-uploads whenever it's opened or plans change) */
const DAYS_AHEAD = 7;

export type PushState =
  | "loading"
  | "unsupported" // this browser can't receive push
  | "ios-install" // iPhone/iPad: only works from the Home Screen app
  | "not-ready" // the site owner hasn't switched it on yet
  | "denied" // notifications blocked
  | "off"
  | "on";

let info: Promise<{ ready: boolean; publicKey?: string }> | null = null;
function serverInfo() {
  info ??= fetch("/api/push", { cache: "no-store" })
    .then((r) => r.json())
    .catch(() => {
      info = null;
      return { ready: false };
    });
  return info;
}

const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function pushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export const pushTurnedOff = () => localStorage.getItem(OFF_KEY) === "1";
const changed = () => window.dispatchEvent(new Event(CHANGE));

/** The service worker, once it's active (subscribing fails before that, e.g. on a first visit) */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!(await navigator.serviceWorker.getRegistration()) && !(await registerServiceWorker())) return null;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((r) => setTimeout(() => r(null), 10_000)),
  ]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await registration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

function keyBytes(base64: string) {
  const s = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return typeof window !== "undefined" && isIOS() && !standalone() ? "ios-install" : "unsupported";
  if (!(await serverInfo()).ready) return "not-ready";
  if (Notification.permission === "denied") return "denied";
  if (pushTurnedOff() || Notification.permission !== "granted") return "off";
  return (await currentSubscription()) ? "on" : "off";
}

/** Subscribes this device (asks for notification permission if needed) */
export async function turnOnPush(): Promise<PushState> {
  if (!pushSupported()) return pushState();
  const { ready, publicKey } = await serverInfo();
  if (!ready || !publicKey) return "not-ready";
  const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  localStorage.removeItem(OFF_KEY);
  const reg = await registration();
  if (!reg) return "unsupported";
  let sub = await reg.pushManager.getSubscription();
  // the site's key changed (e.g. a new database): subscribe again
  const key = keyBytes(publicKey);
  const old = sub?.options.applicationServerKey;
  if (sub && old && !sameBytes(new Uint8Array(old), key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  changed();
  return "on";
}

function sameBytes(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export async function turnOffPush() {
  localStorage.setItem(OFF_KEY, "1");
  const sub = await currentSubscription();
  if (sub) {
    await fetch("/api/push", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  changed();
}

/** Everything that should ring or pop up over the next week */
export function upcomingEvents(tasks: Task[], evening: string, now = Date.now()) {
  const today = toKey(new Date(now));
  const out: { key: string; at: number; title: string; body: string; alarm: boolean }[] = [];
  for (let i = -1; i <= DAYS_AHEAD; i++) {
    const date = addDays(today, i);
    for (const task of tasks) {
      if (!occursOn(task, date) || task.completed.includes(date)) continue;
      for (const ev of eventsFor(task, date)) {
        const at = ev.at.getTime();
        if (at <= now) continue;
        out.push({ key: ev.key, at, title: ev.title, body: ev.body, alarm: task.alarm && ev.kind !== "remind" });
      }
    }
    // the evening "not finished" list; ticking plans done updates or removes it
    const ev = eveningEvent(tasks, date, evening);
    if (ev && ev.at.getTime() > now) {
      out.push({ key: ev.key, at: ev.at.getTime(), title: ev.title, body: ev.body, alarm: false });
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 400);
}

/**
 * Sends this device's upcoming reminders to the server. Quietly does nothing if alarms are off.
 * `onSend` runs when the reminders are actually on their way.
 */
export async function uploadSchedule(tasks: Task[], evening: string, onSend?: () => void) {
  if (!pushSupported() || pushTurnedOff() || Notification.permission !== "granted") return false;
  // known before asking the server, so leaving during a slow connection can still send
  let sub = await currentSubscription();
  lastSub = sub;
  if (!(await serverInfo()).ready) return false;
  if (!sub) {
    // notifications are allowed but this device isn't subscribed yet: do it now
    if ((await turnOnPush()) !== "on") return false;
    sub = await currentSubscription();
    if (!sub) return false;
  }
  lastSub = sub;
  onSend?.();
  const res = await fetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: sub.toJSON(), events: upcomingEvents(tasks, evening) }),
    // lets it finish if the app is closed meanwhile
    keepalive: true,
  }).catch(() => null);
  if (!res) return sendNow(tasks, evening);
  await res.text().catch(() => ""); // read the reply, or the browser keeps the connection open
  return res.ok;
}

let lastSub: PushSubscription | null = null;

/** Sends the soonest reminders at once, small enough for the browser to finish after the app closes (64 KB limit) */
async function sendNow(tasks: Task[], evening: string): Promise<boolean> {
  if (!lastSub || pushTurnedOff()) return false;
  const subscription = lastSub.toJSON();
  let events = upcomingEvents(tasks, evening);
  let body = JSON.stringify({ subscription, events });
  while (new Blob([body]).size > 50_000 && events.length > 1) {
    events = events.slice(0, Math.floor(events.length * 0.7));
    body = JSON.stringify({ subscription, events });
  }
  const res = await fetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => null);
  await res?.text().catch(() => "");
  return Boolean(res?.ok);
}

export type PushStatus = {
  next: { title: string; at: number } | null;
  last: { title: string; sentAt: number; ok: boolean } | null;
  receivedAt: number | null;
};

/** What the server knows about this device's alarms */
export async function pushStatus(): Promise<PushStatus | null> {
  const sub = await currentSubscription();
  if (!sub) return null;
  const res = await fetch("/api/push/status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => null);
  return res?.ok ? ((await res.json()) as PushStatus) : null;
}

export async function sendTestPush(): Promise<string | null> {
  const sub = await currentSubscription();
  if (!sub) return "Turn on closed-app alarms first.";
  const res = await fetch("/api/push/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
  if (res.ok) return null;
  return ((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't send the test.";
}

/** Tells the server an alarm was stopped, so it doesn't ring again */
export async function ackPush(tag: string) {
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return;
  void fetch("/api/push/ack", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint, tag }),
    keepalive: true,
  }).catch(() => {});
}

/** For Settings: the current state and buttons */
export function usePushState() {
  const [state, setState] = useState<PushState>("loading");
  const refresh = useCallback(() => void pushState().then(setState), []);
  useEffect(() => {
    refresh();
    window.addEventListener(CHANGE, refresh);
    return () => window.removeEventListener(CHANGE, refresh);
  }, [refresh]);
  return { state, refresh };
}

/** Keeps the server's copy of this device's reminders up to date */
export function usePushSync(tasks: Task[], evening: string, loaded: boolean, accountId: string | null) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const onVisible = () => document.visibilityState === "visible" && bump();
    window.addEventListener(CHANGE, bump);
    document.addEventListener("visibilitychange", onVisible);
    const id = setInterval(bump, 6 * 60 * 60_000);
    return () => {
      window.removeEventListener(CHANGE, bump);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(id);
    };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    let sent = false;
    const id = setTimeout(() => {
      void uploadSchedule(tasks, evening, () => (sent = true)).catch(() => {});
    }, 400);
    // ready for a quick exit
    void currentSubscription()
      .then((sub) => (lastSub ??= sub))
      .catch(() => {});
    // the app is being closed or left before the change went out: send it right now
    const leaving = () => {
      if (sent || !lastSub || document.visibilityState !== "hidden") return;
      sent = true;
      clearTimeout(id);
      void sendNow(tasks, evening);
    };
    document.addEventListener("visibilitychange", leaving);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", leaving);
    };
  }, [tasks, evening, loaded, accountId, tick]);
}

/** Let the push code know notification permission may have changed */
export const notifyPushChange = () => typeof window !== "undefined" && changed();
