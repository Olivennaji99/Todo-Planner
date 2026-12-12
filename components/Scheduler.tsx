"use client";
import { useEffect, useRef, useState } from "react";
import { addDays, toKey } from "@/lib/date";
import {
  playPattern,
  registerServiceWorker,
  showSystemNotification,
  startAlarm,
  stopAlarm,
  unlockAudio,
} from "@/lib/alerts";
import { useCloud } from "@/lib/cloud";
import { eventsFor, occursOn } from "@/lib/plan";
import { ackPush, usePushSync } from "@/lib/push";
import { usePlanner } from "@/lib/store";
import type { EventKind, PlanEvent } from "@/lib/types";
import { Icon } from "./ui";

const FIRED_KEY = "skyplan-fired-v1";

const KIND_STYLE: Record<EventKind, { label: string; cls: string }> = {
  remind: { label: "Reminder", cls: "bg-sky-100 text-black" },
  start: { label: "Start now", cls: "bg-sky-500 text-white" },
  break: { label: "Break", cls: "bg-surface text-black ring-1 ring-sky-300" },
  resume: { label: "Back to focus", cls: "bg-sky-500 text-white" },
  finish: { label: "Finish", cls: "bg-ink text-on-ink" },
};

function loadFired(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FIRED_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

/** Watches the clock and fires reminders, break alerts and alarms */
export default function Scheduler() {
  const { data, loaded, toggleDone } = usePlanner();
  const { user } = useCloud();
  // keep the server's copy of upcoming reminders fresh, for alarms while the app is closed
  usePushSync(data.tasks, loaded, user?.id ?? null);
  const [alerts, setAlerts] = useState<PlanEvent[]>([]);
  const lastCheck = useRef<number>(0);
  const tasksRef = useRef(data.tasks);
  const settingsRef = useRef(data.settings);

  useEffect(() => {
    tasksRef.current = data.tasks;
    settingsRef.current = data.settings;
  }, [data.tasks, data.settings]);

  useEffect(() => {
    void registerServiceWorker();
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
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
      }
      if (!due.length) return;

      due.forEach((ev) => fired.add(ev.key));
      // keep the fired list small: only the last two days
      const kept = [...fired].filter((k) => (k.split("|")[1] ?? "") >= yesterday);
      localStorage.setItem(FIRED_KEY, JSON.stringify(kept));

      const latest = due[due.length - 1];
      const task = tasksRef.current.find((t) => t.id === latest.taskId);
      const s = settingsRef.current;
      if (s.sound) {
        if (task?.alarm && latest.kind !== "remind") startAlarm(latest.kind, 45, task.sound || s.alarmSound);
        else playPattern(latest.kind, s.alertSound);
      }
      due.forEach((ev) => void showSystemNotification(ev.title, ev.body, ev.key));
      setAlerts((a) => [...a, ...due].slice(-5));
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

  const dismiss = (key: string) => {
    ackPush(key); // stop the closed-app alarm repeats for this one too
    setAlerts((a) => {
      const next = a.filter((x) => x.key !== key);
      if (next.length === 0) stopAlarm();
      return next;
    });
  };

  if (!alerts.length) return null;

  return (
    <div className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-60 flex max-h-[70vh] flex-col gap-2 overflow-y-auto sm:left-auto sm:right-4 sm:bottom-4 sm:w-96">
      {alerts.map((a) => {
        const style = KIND_STYLE[a.kind];
        return (
          <div key={a.key} className="card p-4 shadow-xl ring-2 ring-sky-400">
            <div className="flex items-start gap-3">
              <span className={`chip shrink-0 ${style.cls}`}>
                <Icon name={a.kind === "break" ? "coffee" : "bell"} className="h-3.5 w-3.5" />
                {style.label}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-black">{a.title}</p>
                <p className="text-sm text-black/70">{a.body}</p>
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              {a.kind === "finish" && (
                <button
                  className="btn btn-soft"
                  onClick={() => {
                    toggleDone(a.taskId, a.date);
                    dismiss(a.key);
                  }}
                >
                  <Icon name="check" /> Mark done
                </button>
              )}
              <button className="btn btn-primary" onClick={() => dismiss(a.key)}>
                {a.kind === "remind" ? "OK" : "Stop alarm"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
