"use client";
import { useEffect, useState } from "react";
import type { EventKind } from "./types";

/* ---------------- Built-in tones (made with Web Audio, no files) ---------------- */

export type Note = [freq: number, offset: number, dur: number];
export type Tone = {
  name: string;
  wave: OscillatorType;
  /** null = SkyPlan's own tone, which differs for each kind of alert */
  notes: Note[] | null;
  /** how often the alarm repeats while ringing, ms */
  every: number;
};

export const SKYPLAN_PATTERNS: Record<EventKind, Note[]> = {
  remind: [[880, 0, 0.25], [1175, 0.3, 0.35]],
  start: [[880, 0, 0.18], [1109, 0.22, 0.18], [1319, 0.44, 0.4]],
  break: [[784, 0, 0.35], [587, 0.4, 0.5]],
  evening: [[659, 0, 0.25], [523, 0.3, 0.4]],
  resume: [[587, 0, 0.2], [784, 0.25, 0.2], [988, 0.5, 0.35]],
  finish: [[1047, 0, 0.14], [1047, 0.2, 0.14], [1047, 0.4, 0.14], [784, 0.62, 0.5]],
};

export const DEFAULT_SOUND = "builtin:skyplan";

export const BUILTIN_TONES: Record<string, Tone> = {
  "builtin:skyplan": { name: "SkyPlan (changes with each alert)", wave: "sine", notes: null, every: 1800 },
  "builtin:classic": {
    name: "Classic alarm clock",
    wave: "square",
    notes: [[988, 0, 0.09], [988, 0.14, 0.09], [988, 0.28, 0.09], [988, 0.42, 0.09]],
    every: 1000,
  },
  "builtin:digital": {
    name: "Digital beep",
    wave: "square",
    notes: [[2093, 0, 0.12], [2093, 0.25, 0.12]],
    every: 900,
  },
  "builtin:chime": {
    name: "Soft chime",
    wave: "sine",
    notes: [[1319, 0, 0.6], [1047, 0.35, 0.6], [784, 0.7, 0.9]],
    every: 2400,
  },
  "builtin:bell": {
    name: "Bell",
    wave: "triangle",
    notes: [[660, 0, 1.4], [1320, 0, 0.9], [990, 0.02, 1.1]],
    every: 2200,
  },
  "builtin:rise": {
    name: "Gentle rise",
    wave: "sine",
    notes: [[523, 0, 0.3], [659, 0.3, 0.3], [784, 0.6, 0.3], [1047, 0.9, 0.6]],
    every: 2200,
  },
  "builtin:marimba": {
    name: "Marimba",
    wave: "triangle",
    notes: [[784, 0, 0.18], [988, 0.18, 0.18], [1175, 0.36, 0.18], [988, 0.54, 0.18], [784, 0.72, 0.35]],
    every: 1800,
  },
  "builtin:siren": {
    name: "Siren (loud)",
    wave: "sawtooth",
    notes: [[700, 0, 0.25], [1000, 0.25, 0.25], [700, 0.5, 0.25], [1000, 0.75, 0.25]],
    every: 1000,
  },
  "builtin:pulse": {
    name: "Heartbeat pulse",
    wave: "sine",
    notes: [[220, 0, 0.12], [220, 0.2, 0.18]],
    every: 1100,
  },
};

export const isCustom = (id: string) => id.startsWith("custom:");

/* ---------------- Your own sounds (stored in this browser, IndexedDB) ---------------- */

export type CustomSound = { id: string; name: string; type: string; size: number; createdAt: number };
type Stored = CustomSound & { blob: Blob };

const DB_NAME = "skyplan-sounds";
const STORE = "sounds";
export const MAX_SOUND_BYTES = 30 * 1024 * 1024;
const CHANGE_EVENT = "skyplan-sounds-changed";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const req = run(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).finally(() => db.close());
}

export async function listCustomSounds(): Promise<CustomSound[]> {
  if (typeof indexedDB === "undefined") return [];
  const all = await tx<Stored[]>("readonly", (s) => s.getAll() as IDBRequest<Stored[]>);
  return all
    .map(({ id, name, type, size, createdAt }) => ({ id, name, type, size, createdAt }))
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function addCustomSound(file: File): Promise<CustomSound> {
  if (!file.type.startsWith("audio/") && !/\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i.test(file.name)) {
    throw new Error("That file isn't an audio file. Pick a song or ringtone (MP3, M4A, WAV, OGG…).");
  }
  if (file.size > MAX_SOUND_BYTES) {
    throw new Error("That file is too big (over 30 MB). Pick a shorter song or ringtone.");
  }
  const rec: Stored = {
    id: `custom:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    name: file.name.replace(/\.[^.]+$/, "") || "My sound",
    type: file.type || "audio/mpeg",
    size: file.size,
    createdAt: Date.now(),
    blob: file,
  };
  await tx("readwrite", (s) => s.put(rec));
  window.dispatchEvent(new Event(CHANGE_EVENT));
  const { blob: _blob, ...meta } = rec;
  void _blob;
  return meta;
}

export async function renameCustomSound(id: string, name: string) {
  const rec = await tx<Stored | undefined>("readonly", (s) => s.get(id) as IDBRequest<Stored | undefined>);
  if (!rec) return;
  await tx("readwrite", (s) => s.put({ ...rec, name: name.trim() || rec.name }));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export async function deleteCustomSound(id: string) {
  await tx("readwrite", (s) => s.delete(id));
  const url = urlCache.get(id);
  if (url) URL.revokeObjectURL(url);
  urlCache.delete(id);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

const urlCache = new Map<string, string>();

/** A playable URL for one of your sounds, or null if it isn't on this device */
export async function customSoundUrl(id: string): Promise<string | null> {
  const hit = urlCache.get(id);
  if (hit) return hit;
  try {
    const rec = await tx<Stored | undefined>("readonly", (s) => s.get(id) as IDBRequest<Stored | undefined>);
    if (!rec) return null;
    const url = URL.createObjectURL(rec.blob);
    urlCache.set(id, url);
    return url;
  } catch {
    return null;
  }
}

/** Your sounds, kept up to date when one is added or removed */
export function useCustomSounds(): CustomSound[] {
  const [list, setList] = useState<CustomSound[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      listCustomSounds()
        .then((l) => alive && setList(l))
        .catch(() => alive && setList([]));
    void load();
    window.addEventListener(CHANGE_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(CHANGE_EVENT, load);
    };
  }, []);
  return list;
}

export function soundName(id: string, custom: CustomSound[]): string {
  return BUILTIN_TONES[id]?.name ?? custom.find((c) => c.id === id)?.name ?? "Sound not on this device";
}
