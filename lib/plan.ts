import { DAY_SHORT, fmtDuration, fromKey, toMin, weekday, weekStart } from "./date";
import type { PlanEvent, RepeatRule, Task } from "./types";

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function occursOn(task: Task, date: string): boolean {
  if (task.overrides[date]?.skip) return false;
  if (task.repeat.mode === "once") return task.date === date;
  if (!task.repeat.days.includes(weekday(date))) return false;
  const ws = weekStart(date);
  const anchor = weekStart(task.date);
  return task.repeat.weekly ? ws >= anchor : ws === anchor;
}

/** The task as it looks on a given day (per-day edits applied) */
export function instance(task: Task, date: string): Task {
  const o = task.overrides[date];
  if (!o) return task;
  return {
    ...task,
    title: o.title ?? task.title,
    notes: o.notes ?? task.notes,
    start: o.start ?? task.start,
    end: o.end ?? task.end,
  };
}

export function tasksForDate(tasks: Task[], date: string): Task[] {
  return tasks
    .filter((t) => occursOn(t, date))
    .map((t) => instance(t, date))
    .sort((a, b) => toMin(a.start) - toMin(b.start));
}

/** Start/end in minutes from midnight of the task's day; end may exceed 1440 */
export function span(t: Task): { s: number; e: number } {
  const s = toMin(t.start);
  let e = toMin(t.end);
  if (e <= s) e += 1440;
  return { s, e };
}

export function breakSegments(t: Task): { from: number; to: number }[] {
  const { s, e } = span(t);
  const out: { from: number; to: number }[] = [];
  if (t.focusMinutes <= 0 || t.breakMinutes <= 0) return out;
  let cursor = s + t.focusMinutes;
  while (cursor < e) {
    const to = Math.min(cursor + t.breakMinutes, e);
    out.push({ from: cursor, to });
    cursor = to + t.focusMinutes;
  }
  return out;
}

export function isRepeating(t: Task): boolean {
  return t.repeat.mode === "days";
}

export function repeatSummary(r: RepeatRule): string {
  if (r.mode === "once") return "One-time plan";
  const d = [...r.days].sort();
  let days: string;
  if (d.length === 7) days = "Every day";
  else if (d.join() === "0,1,2,3,4") days = "Weekdays";
  else if (d.join() === "5,6") days = "Weekends";
  else days = d.map((i) => DAY_SHORT[i]).join(", ");
  return `${days} · ${r.weekly ? "every week" : "this week only"}`;
}

export function repeatLabel(r: RepeatRule): string {
  return r.label.trim() || repeatSummary(r);
}

export function eventsFor(task: Task, date: string): PlanEvent[] {
  const t = instance(task, date);
  const base = fromKey(date);
  const at = (m: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, m);
  const { s, e } = span(t);
  const key = (kind: string, i = 0) => `${task.id}|${date}|${kind}|${i}`;
  const ev: PlanEvent[] = [];
  const common = { taskId: task.id, date };

  if (t.remindBefore > 0) {
    ev.push({
      ...common,
      key: key("remind"),
      at: at(s - t.remindBefore),
      kind: "remind",
      title: `Coming up: ${t.title}`,
      body: `Starts in ${fmtDuration(t.remindBefore)}. Get ready.`,
    });
  }
  ev.push({
    ...common,
    key: key("start"),
    at: at(s),
    kind: "start",
    title: `Time to start: ${t.title}`,
    body: `Focus time — ${fmtDuration(e - s)} planned.`,
  });
  breakSegments(t).forEach((b, i) => {
    ev.push({
      ...common,
      key: key("break", i),
      at: at(b.from),
      kind: "break",
      title: `Take a break`,
      body: `${t.title}: rest for ${fmtDuration(b.to - b.from)}.`,
    });
    if (b.to < e) {
      ev.push({
        ...common,
        key: key("resume", i),
        at: at(b.to),
        kind: "resume",
        title: `Back to focus`,
        body: `Break over — continue ${t.title}.`,
      });
    }
  });
  ev.push({
    ...common,
    key: key("finish"),
    at: at(e),
    kind: "finish",
    title: `Time's up: ${t.title}`,
    body: `Wrap up and mark it done.`,
  });
  // The time is part of the key, so a plan moved to a new time rings again even if it already rang today
  return ev.map((x) => ({ ...x, key: `${x.key}|${x.at.getTime()}` }));
}

export function defaultTask(date: string, start = "09:00", targetId: string | null = null): Task {
  const s = toMin(start);
  const end = s + 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    id: newId(),
    title: "",
    notes: "",
    date,
    start,
    end: `${pad(Math.floor((end % 1440) / 60))}:${pad(end % 60)}`,
    repeat: { mode: "once", days: [], weekly: false, label: "" },
    targetId,
    focusMinutes: 0,
    breakMinutes: 0,
    remindBefore: 5,
    alarm: true,
    overrides: {},
    completed: [],
    createdAt: Date.now(),
  };
}

