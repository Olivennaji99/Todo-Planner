"use client";
import type { EventKind } from "./types";

import { BUILTIN_TONES, customSoundUrl, DEFAULT_SOUND, isCustom, SKYPLAN_PATTERNS, type Note } from "./sounds";

/* ---------------- Sound ---------------- */

let ctx: AudioContext | null = null;
let loop: ReturnType<typeof setInterval> | null = null;
let stopTimer: ReturnType<typeof setTimeout> | null = null;
let audioEl: HTMLAudioElement | null = null;
/** bumps on every start/stop so a slow file load can't start ringing after Stop */
let generation = 0;

export function unlockAudio() {
  if (typeof window === "undefined") return;
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    /* audio not available */
  }
  // Mobile browsers only let a page play <audio> after a tap: prime one element now.
  if (!audioEl && typeof Audio !== "undefined") {
    audioEl = new Audio();
    audioEl.preload = "auto";
  }
}

function beep(freq: number, offset: number, dur: number, wave: OscillatorType, vol = 0.3) {
  if (!ctx) return;
  const t0 = ctx.currentTime + offset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.value = freq;
  const v = wave === "sine" || wave === "triangle" ? vol : vol * 0.45; // square/saw are much louder
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(v, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function toneFor(soundId: string) {
  return BUILTIN_TONES[soundId] ?? BUILTIN_TONES[DEFAULT_SOUND];
}

function playTone(soundId: string, kind: EventKind) {
  unlockAudio();
  const tone = toneFor(soundId);
  const notes: Note[] = tone.notes ?? SKYPLAN_PATTERNS[kind];
  notes.forEach(([f, o, d]) => beep(f, o, d, tone.wave));
}

/** Plays one of your own sounds. Returns false if it can't (not on this device, or blocked). */
async function playCustom(soundId: string, repeat: boolean, maxSeconds: number, gen: number): Promise<boolean> {
  const url = await customSoundUrl(soundId);
  if (!url || gen !== generation) return false;
  unlockAudio();
  const el = audioEl ?? new Audio();
  audioEl = el;
  el.src = url;
  el.loop = repeat;
  el.currentTime = 0;
  try {
    await el.play();
  } catch {
    return false;
  }
  if (gen !== generation) {
    el.pause();
    return true;
  }
  stopTimer = setTimeout(stopAlarm, maxSeconds * 1000);
  return true;
}

/** One short alert sound (reminders, breaks). Your own songs play for a few seconds. */
export function playPattern(kind: EventKind, soundId: string = DEFAULT_SOUND) {
  if (!isCustom(soundId)) return playTone(soundId, kind);
  stopAlarm();
  const gen = generation;
  void playCustom(soundId, false, 8, gen).then((ok) => !ok && playTone(DEFAULT_SOUND, kind));
}

/** Rings repeatedly until stopAlarm() or the timeout */
export function startAlarm(kind: EventKind, seconds = 45, soundId: string = DEFAULT_SOUND) {
  stopAlarm();
  const gen = generation;
  const ringTone = (id: string) => {
    playTone(id, kind);
    loop = setInterval(() => playTone(id, kind), toneFor(id).every);
    stopTimer = setTimeout(stopAlarm, seconds * 1000);
  };
  if (isCustom(soundId)) {
    // If the song is missing (e.g. chosen on another phone) or blocked, fall back to a built-in alarm
    void playCustom(soundId, true, seconds, gen).then((ok) => !ok && gen === generation && ringTone(DEFAULT_SOUND));
  } else {
    ringTone(soundId);
  }
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate?.([400, 200, 400, 200, 400]);
  }
}

/** Plays a sound so you can hear it before choosing it */
export function previewSound(soundId: string, kind: EventKind = "start") {
  startAlarm(kind, isCustom(soundId) ? 15 : 4, soundId);
}

export function stopAlarm() {
  generation++;
  if (loop) clearInterval(loop);
  if (stopTimer) clearTimeout(stopTimer);
  loop = null;
  stopTimer = null;
  if (audioEl && !audioEl.paused) audioEl.pause();
}

/* ---------------- System notifications ---------------- */

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export async function registerServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js");
  } catch {
    return null;
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  unlockAudio();
  if (!notificationsSupported()) return "unsupported";
  await registerServiceWorker();
  if (Notification.permission === "granted") return "granted";
  const result = await Notification.requestPermission();
  window.dispatchEvent(new Event("skyplan-push-change")); // lets closed-app alarms switch on
  return result;
}

export async function showSystemNotification(title: string, body: string, tag: string) {
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body,
    tag,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    requireInteraction: true,
    vibrate: [300, 150, 300],
    renotify: true,
  };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, options);
      return;
    }
  } catch {
    /* fall through */
  }
  try {
    new Notification(title, options);
  } catch {
    /* some mobile browsers only allow SW notifications */
  }
}
