"use client";
import { useEffect, useRef } from "react";
import { addDays, toKey } from "@/lib/date";
import {
  playPattern,
  registerServiceWorker,
  showSystemNotification,
  startAlarm,
  unlockAudio,
} from "@/lib/alerts";
import { arrivalTime, saveClockStyle } from "@/lib/alert-log";
import { useCloud } from "@/lib/cloud";
import { eveningEvent } from "@/lib/missed";
import { eventsFor, occursOn } from "@/lib/plan";
import { usePushSync } from "@/lib/push";
import { usePlanner } from "@/lib/store";
import type { PlanEvent } from "@/lib/types";
import { OPEN_NOTIFICATIONS } from "./NotificationBox";
import { clearSystemNotification, showAlert } from "./Toasts";

const FIRED_KEY = "skyplan-fired-v1";

function loadFired(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FIRED_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

/** Watches the clock and fires reminders, break alerts and alarms */
export default function Scheduler() {
  const { data, loaded, setTaskDone } = usePlanner();
  const { user } = useCloud();
  // keep the server's copy of upcoming reminders fresh, for alarms while the app is closed
  usePushSync(data.tasks, data.settings.eveningTime, loaded, user?.id ?? null);
  const lastCheck = useRef<number>(0);
  const tasksRef = useRef(data.tasks);
  const settingsRef = useRef(data.settings);
  const setDoneRef = useRef(setTaskDone);

  useEffect(() => {
    tasksRef.current = data.tasks;
    settingsRef.current = data.settings;
    setDoneRef.current = setTaskDone;
  }, [data.tasks, data.settings, setTaskDone]);

  useEffect(() => {
    if (loaded) void saveClockStyle(data.settings.use24h);
  }, [loaded, data.settings.use24h]);

  useEffect(() => {
    void registerServiceWorker();
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    // the "test alarm in 1 minute" arrived while the app is on screen
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== "skyplan-push" || !String(e.data.tag).startsWith("test|")) return;
      if (settingsRef.current.sound) startAlarm("start", 10, settingsRef.current.alarmSound);
      showAlert({
        key: e.data.tag,
        kind: "start",
        title: e.data.title,
        body: e.data.body,
        due: Number(e.data.at) || Date.now(),
        use24h: settingsRef.current.use24h,
      });
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    // Catch anything due in the last 2 minutes (e.g. after a reload)
    if (!lastCheck.current) lastCheck.current = Date.now() - 2 * 60_000;

    const tick = () => {
      const now = Date.now();
      const from = lastCheck.current;
      lastCheck.current = now;
      const today = toKey(new Date(now));
      const yesterday = addDays(today, -1);
      const fired = loadFired();
      const due: PlanEvent[] = [];

      for (const date of [yesterday, today]) {
        for (const task of tasksRef.current) {
          if (!occursOn(task, date) || task.completed.includes(date)) continue;
          for (const ev of eventsFor(task, date)) {
            const t = ev.at.getTime();
            if (t > from && t <= now && !fired.has(ev.key)) due.push(ev);
          }
        }
        const ev = eveningEvent(tasksRef.current, date, settingsRef.current.eveningTime);
        if (ev && ev.at.getTime() > from && ev.at.getTime() <= now && !fired.has(ev.key)) due.push(ev);
      }
      if (!due.length) return;

      due.forEach((ev) => fired.add(ev.key));
      // keep the fired list small: only the last two days
      const kept = [...fired].filter((k) => (k.split("|")[1] ?? "") >= yesterday);
      localStorage.setItem(FIRED_KEY, JSON.stringify(kept));

      // if several are due together, a plan's alarm matters more than the evening list
      const latest = due.filter((ev) => ev.kind !== "evening").pop() ?? due[due.length - 1];
      const task = tasksRef.current.find((t) => t.id === latest.taskId);
      const s = settingsRef.current;
      if (s.sound) {
        if (task?.alarm && latest.kind !== "remind") startAlarm(latest.kind, 45, task.sound || s.alarmSound);
        else playPattern(latest.kind, s.alertSound);
      }
      const onScreen = document.visibilityState === "visible";
      for (const ev of due) {
        showAlert({
          key: ev.key,
          kind: ev.kind,
          title: ev.title,
          body: ev.body,
          due: ev.at.getTime(),
          use24h: s.use24h,
          action:
            ev.kind === "finish"
              ? { label: "Mark done", run: () => setDoneRef.current(ev.taskId, ev.date, true) }
              : ev.kind === "evening"
                ? { label: "See them", run: () => window.dispatchEvent(new Event(OPEN_NOTIFICATIONS)) }
                : undefined,
        });
        // the browser's own notification only when a toast can't be seen: another tab or app is in front
        if (onScreen) void clearSystemNotification(ev.key);
        else void showSystemNotification(ev.title, `${arrivalTime(now, ev.at.getTime(), s.use24h)} · ${ev.body}`, ev.key);
      }
    };

    tick();
    const id = setInterval(tick, 10_000);
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loaded]);

  return null;
}
