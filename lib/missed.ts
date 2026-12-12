import { addDays, fromKey, toKey, toMin } from "./date";
import { span, tasksForDate } from "./plan";
import type { PlanEvent, Task } from "./types";

/* The evening check-in: each evening, plans whose time has passed without being ticked show up in the
   notification box. The list is worked out from the plans themselves, so it's right even if SkyPlan was closed. */

export const DEFAULT_EVENING = "20:00";
const DAYS_BACK = 30;

export type Missed = {
  key: string;
  task: Task;
  date: string;
  end: number;
  /** when it was added to the notification box (the evening check-in after it ended) */
  noted: number;
};

const atTime = (date: string, minutes: number) => {
  const d = fromKey(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes).getTime();
};

/** Unticked plans that finished after `from`, up to and including `to` */
function unfinished(tasks: Task[], from: number, to: number, evening: string): Missed[] {
  const out: Missed[] = [];
  const lastDay = toKey(new Date(to));
  // a plan can run past midnight, so start a day early
  for (let date = addDays(toKey(new Date(from)), -1); date <= lastDay; date = addDays(date, 1)) {
    for (const task of tasksForDate(tasks, date)) {
      if (task.completed.includes(date)) continue;
      const end = atTime(date, span(task).e);
      // a repeating plan made on Wednesday wasn't missed on Monday
      if (end > from && end <= to && end > task.createdAt) {
        const day = toKey(new Date(end));
        const sameDay = atTime(day, toMin(evening));
        const noted = end <= sameDay ? sameDay : atTime(addDays(day, 1), toMin(evening));
        out.push({ key: `${task.id}|${date}`, task, date, end, noted });
      }
    }
  }
  return out;
}

/** Everything in the notification box, newest first. New ones are added each evening. */
export function missedPlans(tasks: Task[], now: number, evening: string): Missed[] {
  const today = toKey(new Date(now));
  const minutes = toMin(evening);
  const tonight = atTime(today, minutes);
  const to = tonight <= now ? tonight : atTime(addDays(today, -1), minutes); // the latest check-in that has happened
  const from = atTime(addDays(toKey(new Date(to)), -DAYS_BACK), minutes);
  return unfinished(tasks, from, to, evening).sort((a, b) => b.end - a.end);
}

/** The evening notification for a day, or null if everything was done */
export function eveningEvent(tasks: Task[], date: string, evening: string): PlanEvent | null {
  const at = atTime(date, toMin(evening));
  const list = unfinished(tasks, atTime(addDays(date, -1), toMin(evening)), at, evening);
  if (!list.length) return null;
  const names = list.slice(0, 3).map((m) => m.task.title).join(", ");
  const more = list.length > 3 ? ` and ${list.length - 3} more` : "";
  return {
    key: `evening|${date}|evening|0|${at}`,
    at: new Date(at),
    kind: "evening",
    title: list.length === 1 ? "1 plan not finished" : `${list.length} plans not finished`,
    body: `${names}${more}. Tap to see what's left.`,
    taskId: "",
    date,
  };
}
