import { addDays, weekStart } from "./date";
import { instance, isRepeating, occursOn, span, tasksForDate } from "./plan";
import type { Task } from "./types";

/** A plan that's already using the time, and the day it does */
export type Clash = { task: Task; date: string };

/** How far ahead to check a plan that repeats every week */
const WEEKS_AHEAD = 4;

/** The days to check for a plan: its one day, or its repeating days from today on */
function daysToCheck(plan: Task, today: string): string[] {
  if (!isRepeating(plan)) return [plan.date];
  const first = weekStart(plan.date);
  const from = plan.repeat.weekly && first < today ? today : first;
  const days = Array.from({ length: plan.repeat.weekly ? WEEKS_AHEAD * 7 : 7 }, (_, i) => addDays(from, i)).filter((d) =>
    occursOn(plan, d),
  );
  const ahead = days.filter((d) => d >= today);
  return ahead.length ? ahead : days;
}

/** Other plans that overlap this one. Plans that only touch (one ends as the next starts) don't clash. */
export function findClashes(tasks: Task[], plan: Task, today: string, onlyDay?: string): Clash[] {
  const others = tasks.filter((t) => t.id !== plan.id);
  const found = new Map<string, Clash>();
  for (const day of onlyDay ? [onlyDay] : daysToCheck(plan, today)) {
    const mine = span(instance(plan, day));
    // yesterday's plans can run past midnight into this day, and this one can run into tomorrow
    for (const offset of [-1, 0, 1]) {
      const date = addDays(day, offset);
      const shift = offset * 1440;
      for (const other of tasksForDate(others, date)) {
        const { s, e } = span(other);
        // each plan is listed once, with the first day it clashes
        if (s + shift < mine.e && e + shift > mine.s && !found.has(other.id)) found.set(other.id, { task: other, date });
      }
    }
  }
  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date) || a.task.start.localeCompare(b.task.start));
}
