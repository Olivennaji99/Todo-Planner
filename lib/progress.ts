import { weekDays } from "./date";
import { instance, occursOn } from "./plan";
import type { Goal, Task, WeeklyTarget } from "./types";

/* Progress rolls up: daily plans → weekly target → monthly goal.
   Ticking daily plans is the source of truth; targets and goals tick themselves when everything under them
   is done, and untick when something under them is unticked. A target/goal with nothing linked to it keeps
   its own manual tick. */

export type Progress = {
  done: number;
  total: number;
  /** ticked: everything under it is done (or, with nothing under it, ticked by hand) */
  complete: boolean;
  /** true = worked out from the plans under it; false = a manual tick */
  auto: boolean;
};

export type Occurrence = { task: Task; date: string; done: boolean };

/** Every day a target's linked plans happen in the target's week */
export function targetOccurrences(target: WeeklyTarget, tasks: Task[]): Occurrence[] {
  const days = weekDays(target.weekStart);
  const out: Occurrence[] = [];
  for (const t of tasks) {
    if (t.targetId !== target.id) continue;
    for (const d of days) {
      if (occursOn(t, d)) out.push({ task: instance(t, d), date: d, done: t.completed.includes(d) });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.task.start.localeCompare(b.task.start));
}

export function targetProgress(target: WeeklyTarget, tasks: Task[]): Progress {
  const occ = targetOccurrences(target, tasks);
  if (!occ.length) return { done: target.done ? 1 : 0, total: 1, complete: target.done, auto: false };
  const done = occ.filter((o) => o.done).length;
  return { done, total: occ.length, complete: done === occ.length, auto: true };
}

export function goalProgress(goal: Goal, targets: WeeklyTarget[], tasks: Task[]): Progress {
  const mine = targets.filter((t) => t.goalId === goal.id);
  if (!mine.length) return { done: goal.done ? 1 : 0, total: 1, complete: goal.done, auto: false };
  const done = mine.filter((t) => targetProgress(t, tasks).complete).length;
  return { done, total: mine.length, complete: done === mine.length, auto: true };
}

/** Daily-plan progress for a set of days (a day, or a week) */
export function daysProgress(tasks: Task[], days: string[]): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const d of days)
    for (const t of tasks)
      if (occursOn(t, d)) {
        total++;
        if (t.completed.includes(d)) done++;
      }
  return { done, total };
}

export const pct = (p: { done: number; total: number }) => (p.total ? p.done / p.total : 0);
