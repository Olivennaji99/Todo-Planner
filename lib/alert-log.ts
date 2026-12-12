"use client";
// A record of every reminder, alarm and message that reached this device, and when.
// Kept in IndexedDB because the service worker (public/sw.js) adds to it while SkyPlan is closed.
import { useCallback, useEffect, useState } from "react";
import { fmtTime } from "./date";

export type AlertEntry = {
  id: string;
  /** which alert this belongs to (an alarm's repeats share one) */
  tag: string;
  title: string;
  body: string;
  /** when it came in (ms) */
  at: number;
  /** when it was meant to come in (ms) */
  due: number;
  read: boolean;
};

// keep these the same as in public/sw.js
const DB = "skyplan-alerts";
const CHANNEL = "skyplan-alert-log";
const DAYS_KEPT = 30;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("log", { keyPath: "id" });
      req.result.createObjectStore("prefs");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Runs `work` on a store and waits for it to be saved */
async function store<T>(name: "log" | "prefs", mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void) {
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(name, mode);
      const req = work(tx.objectStore(name));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const changed = () => {
  window.dispatchEvent(new Event(CHANNEL));
  if (!("BroadcastChannel" in window)) return;
  const channel = new BroadcastChannel(CHANNEL); // other tabs
  channel.postMessage(1);
  channel.close();
};

/** Saves an alert with the time it arrived. If it already came in while the app was closed, that first time is kept. */
export async function logAlert(entry: AlertEntry) {
  await store("log", "readwrite", (s) => {
    const had = s.get(entry.id);
    had.onsuccess = () => {
      if (!had.result) s.put(entry);
    };
  }).catch(() => {});
  changed();
}

/** Marks alerts as read, by id or by tag */
export async function readAlerts(match: (e: AlertEntry) => boolean) {
  await store("log", "readwrite", (s) => {
    const all = s.getAll() as IDBRequest<AlertEntry[]>;
    all.onsuccess = () => all.result.filter((e) => !e.read && match(e)).forEach((e) => s.put({ ...e, read: true }));
  }).catch(() => {});
  changed();
}

export async function clearAlerts() {
  await store("log", "readwrite", (s) => void s.clear()).catch(() => {});
  changed();
}

/** Lets the service worker write times the way you chose in Settings */
export const saveClockStyle = (use24h: boolean) =>
  store("prefs", "readwrite", (s) => void s.put(use24h, "use24h")).catch(() => {});

/** Every alert from the last 30 days, newest first */
export function useAlertLog(): AlertEntry[] {
  const [list, setList] = useState<AlertEntry[]>([]);
  const load = useCallback(async () => {
    const oldest = Date.now() - DAYS_KEPT * 86_400_000;
    const all = (await store("log", "readonly", (s) => s.getAll() as IDBRequest<AlertEntry[]>).catch(() => [])) ?? [];
    const old = all.filter((e) => e.at < oldest);
    if (old.length) await store("log", "readwrite", (s) => old.forEach((e) => s.delete(e.id))).catch(() => {});
    setList(all.filter((e) => e.at >= oldest).sort((a, b) => b.at - a.at));
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const channel = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;
    const reload = () => void load();
    channel?.addEventListener("message", reload);
    window.addEventListener(CHANNEL, reload);
    document.addEventListener("visibilitychange", reload);
    return () => {
      channel?.close();
      window.removeEventListener(CHANNEL, reload);
      document.removeEventListener("visibilitychange", reload);
    };
  }, [load]);
  return list;
}

const clock = (ms: number, use24h: boolean) => {
  const d = new Date(ms);
  return fmtTime(d.getHours() * 60 + d.getMinutes(), use24h);
};

/** "3:45 PM", or "3:52 PM (due 3:45 PM)" when it came in late */
export const arrivalTime = (at: number, due: number, use24h: boolean) =>
  at - due >= 60_000 ? `${clock(at, use24h)} (due ${clock(due, use24h)})` : clock(at, use24h);

/** "Today", "Yesterday" or "Sat, Dec 12" */
export function arrivalDay(at: number, now: number) {
  const day = (ms: number) => new Date(ms).toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (day(at) === day(now)) return "Today";
  if (day(at) === yesterday.toDateString()) return "Yesterday";
  return new Date(at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}
