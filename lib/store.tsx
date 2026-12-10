"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toKey, weekday } from "./date";
import { newId, occursOn } from "./plan";
import { DEFAULT_SOUND } from "./sounds";
import type { Data, Goal, Override, Settings, Task, WeeklyTarget } from "./types";

const STORAGE_KEY = "skyplan-data-v1";

const EMPTY: Data = {
  goals: [],
  targets: [],
  tasks: [],
  settings: { use24h: false, sound: true, alarmSound: DEFAULT_SOUND, alertSound: DEFAULT_SOUND },
};

export type EditorRequest = {
  taskId?: string; // edit existing
  date: string; // day the editor was opened from
  start?: string;
  targetId?: string | null;
  scope?: "all" | "day";
};

type Ctx = {
  data: Data;
  loaded: boolean;
  today: string;
  selectedDate: string;
  setSelectedDate: (d: string) => void;

  addGoal: (month: string, title: string, description: string) => void;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;

  addTarget: (goalId: string, weekStart: string, title: string) => void;
  updateTarget: (id: string, patch: Partial<WeeklyTarget>) => void;
  deleteTarget: (id: string) => void;

  saveTask: (task: Task) => void;
  patchTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  setOverride: (id: string, date: string, patch: Override | null) => void;
  toggleDone: (id: string, date: string) => void;
  copyDayTo: (source: string, days: number[], weekly: boolean) => void;

  updateSettings: (patch: Partial<Settings>) => void;
  replaceAll: (d: Data) => void;

  editor: (EditorRequest & { nonce: number }) | null;
  openEditor: (r: EditorRequest) => void;
  closeEditor: () => void;
  repeatTaskId: string | null;
  openRepeat: (taskId: string) => void;
  closeRepeat: () => void;
};

const PlannerContext = createContext<Ctx | null>(null);

export function normalize(raw: Partial<Data> | null): Data {
  if (!raw) return EMPTY;
  return {
    goals: raw.goals ?? [],
    targets: raw.targets ?? [],
    tasks: (raw.tasks ?? []).map((t) => ({ ...t, overrides: t.overrides ?? {}, completed: t.completed ?? [] })),
    settings: { ...EMPTY.settings, ...(raw.settings ?? {}) },
  };
}

export function PlannerProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [editor, setEditor] = useState<(EditorRequest & { nonce: number }) | null>(null);
  const [repeatTaskId, setRepeatTaskId] = useState<string | null>(null);

  // Load once on the client
  useEffect(() => {
    let parsed: Partial<Data> | null = null;
    try {
      parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch {
      parsed = null;
    }
    const t = toKey(new Date());
    /* eslint-disable react-hooks/set-state-in-effect */
    setData(normalize(parsed));
    setToday(t);
    setSelectedDate(t);
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Persist
  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data, loaded]);

  // Keep "today" fresh past midnight
  useEffect(() => {
    const id = setInterval(() => setToday(toKey(new Date())), 30_000);
    return () => clearInterval(id);
  }, []);

  const mutate = useCallback((fn: (d: Data) => Data) => setData((d) => fn(d)), []);

  const value = useMemo<Ctx>(
    () => ({
      data,
      loaded,
      today,
      selectedDate,
      setSelectedDate,

      addGoal: (month, title, description) =>
        mutate((d) => ({
          ...d,
          goals: [...d.goals, { id: newId(), month, title, description, done: false, createdAt: Date.now() }],
        })),
      updateGoal: (id, patch) =>
        mutate((d) => ({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) })),
      deleteGoal: (id) =>
        mutate((d) => {
          const removed = new Set(d.targets.filter((t) => t.goalId === id).map((t) => t.id));
          return {
            ...d,
            goals: d.goals.filter((g) => g.id !== id),
            targets: d.targets.filter((t) => t.goalId !== id),
            tasks: d.tasks.map((t) => (t.targetId && removed.has(t.targetId) ? { ...t, targetId: null } : t)),
          };
        }),

      addTarget: (goalId, weekStart, title) =>
        mutate((d) => ({
          ...d,
          targets: [
            ...d.targets,
            { id: newId(), goalId, weekStart, title, notes: "", done: false, createdAt: Date.now() },
          ],
        })),
      updateTarget: (id, patch) =>
        mutate((d) => ({ ...d, targets: d.targets.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      deleteTarget: (id) =>
        mutate((d) => ({
          ...d,
          targets: d.targets.filter((t) => t.id !== id),
          tasks: d.tasks.map((t) => (t.targetId === id ? { ...t, targetId: null } : t)),
        })),

      saveTask: (task) =>
        mutate((d) => ({
          ...d,
          tasks: d.tasks.some((t) => t.id === task.id)
            ? d.tasks.map((t) => (t.id === task.id ? task : t))
            : [...d.tasks, task],
        })),
      patchTask: (id, patch) =>
        mutate((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      deleteTask: (id) => mutate((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) })),
      setOverride: (id, date, patch) =>
        mutate((d) => ({
          ...d,
          tasks: d.tasks.map((t) => {
            if (t.id !== id) return t;
            const overrides = { ...t.overrides };
            if (patch === null) delete overrides[date];
            else overrides[date] = { ...overrides[date], ...patch };
            return { ...t, overrides };
          }),
        })),
      toggleDone: (id, date) =>
        mutate((d) => ({
          ...d,
          tasks: d.tasks.map((t) =>
            t.id !== id
              ? t
              : {
                  ...t,
                  completed: t.completed.includes(date)
                    ? t.completed.filter((x) => x !== date)
                    : [...t.completed, date],
                },
          ),
        })),
      copyDayTo: (source, days, weekly) =>
        mutate((d) => ({
          ...d,
          tasks: d.tasks.map((t) => {
            if (!occursOn(t, source)) return t;
            const base = t.repeat.mode === "once" ? [weekday(source)] : t.repeat.days;
            const merged = Array.from(new Set([...base, ...days])).sort();
            return {
              ...t,
              date: t.repeat.mode === "once" ? source : t.date,
              repeat: { ...t.repeat, mode: "days", days: merged, weekly: weekly || t.repeat.weekly },
            };
          }),
        })),

      updateSettings: (patch) => mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } })),
      replaceAll: (next) => setData(normalize(next)),

      editor,
      openEditor: (r) => setEditor({ ...r, nonce: Date.now() }),
      closeEditor: () => setEditor(null),
      repeatTaskId,
      openRepeat: (id) => setRepeatTaskId(id),
      closeRepeat: () => setRepeatTaskId(null),
    }),
    [data, loaded, today, selectedDate, editor, repeatTaskId, mutate],
  );

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
}

export function usePlanner(): Ctx {
  const ctx = useContext(PlannerContext);
  if (!ctx) throw new Error("usePlanner must be used inside PlannerProvider");
  return ctx;
}

/** Ticking clock for live UI (null until mounted) */
export function useNow(intervalMs = 15_000): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
