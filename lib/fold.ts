"use client";
import { useCallback, useSyncExternalStore } from "react";

/* Remembers which lists you've opened or closed (goals, weeks, days, day sections),
   in this browser, so they stay the way you left them. */

const KEY = "skyplan-folds-v1";
const MAX_KEYS = 400; // old day/week entries fall off the end

type Folds = Record<string, boolean>; // key → open?
let folds: Folds | null = null;
const listeners = new Set<() => void>();
const EMPTY: Folds = {};

function read(): Folds {
  if (folds) return folds;
  try {
    folds = JSON.parse(localStorage.getItem(KEY) || "{}") as Folds;
  } catch {
    folds = {};
  }
  return folds;
}

function write(patch: Folds) {
  const next = { ...read(), ...patch };
  const keys = Object.keys(next);
  if (keys.length > MAX_KEYS) keys.slice(0, keys.length - MAX_KEYS).forEach((k) => delete next[k]);
  folds = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or private mode: still works until reload */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const useFolds = () => useSyncExternalStore(subscribe, read, () => EMPTY);

/** One list's open/closed state. */
export function useFold(key: string, defaultOpen = true): [open: boolean, toggle: () => void] {
  const all = useFolds();
  const open = all[key] ?? defaultOpen;
  const toggle = useCallback(() => write({ [key]: !open }), [key, open]);
  return [open, toggle];
}

/** Open or close several lists at once ("Collapse all" / "Expand all"). */
export function useFoldAll(keys: string[], defaultOpen = true) {
  const all = useFolds();
  const anyOpen = keys.some((k) => all[k] ?? defaultOpen);
  const setAll = (open: boolean) => write(Object.fromEntries(keys.map((k) => [k, open])));
  return { anyOpen, setAll };
}
