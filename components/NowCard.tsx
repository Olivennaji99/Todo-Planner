"use client";
import { fmtDuration, fmtTime } from "@/lib/date";
import { breakSegments, span } from "@/lib/plan";
import type { Task } from "@/lib/types";

/** Shows what you should be doing right now: focus, break, or what's next */
export default function NowCard({
  tasks,
  spill,
  nowMin,
  date,
  use24h,
}: {
  tasks: Task[];
  spill: Task[];
  nowMin: number;
  date: string;
  use24h: boolean;
}) {
  const active =
    tasks.find((t) => {
      const { s, e } = span(t);
      return s <= nowMin && nowMin < e && !t.completed.includes(date);
    }) ??
    spill.find((t) => nowMin < span(t).e - 1440);

  if (active) {
    const shift = spill.includes(active) ? 1440 : 0;
    const now = nowMin + shift;
    const { s, e } = span(active);
    const brk = breakSegments(active).find((b) => b.from <= now && now < b.to);
    const nextBreak = breakSegments(active).find((b) => b.from > now);
    const pct = Math.min(100, ((now - s) / (e - s)) * 100);
    return (
      <div className={`card mb-4 p-4 ${brk ? "" : "bg-sky-500 text-white"}`}>
        <p className={`text-xs font-bold uppercase tracking-wider ${brk ? "text-sky-600" : "text-sky-100"}`}>
          {brk ? "On a break" : "Focus now"}
        </p>
        <p className={`mt-1 text-xl font-extrabold ${brk ? "text-black" : ""}`}>{active.title}</p>
        <p className={`text-sm ${brk ? "text-black/70" : "text-white/90"}`}>
          {brk
            ? `Back to focus in ${fmtDuration(brk.to - now)}`
            : nextBreak
              ? `Break in ${fmtDuration(nextBreak.from - now)} · ends ${fmtTime(e, use24h)}`
              : `Ends in ${fmtDuration(e - now)} (${fmtTime(e, use24h)})`}
        </p>
        <div className={`mt-3 h-2 overflow-hidden rounded-full ${brk ? "bg-sky-100" : "bg-sky-300"}`}>
          <div className={`h-full ${brk ? "bg-sky-500" : "bg-white"}`} style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  }

  const next = tasks.find((t) => span(t).s > nowMin && !t.completed.includes(date));
  return (
    <div className="card mb-4 p-4">
      <p className="text-xs font-bold tracking-wider text-sky-600 uppercase">Right now</p>
      {next ? (
        <p className="mt-1 text-black">
          Free time. Next up: <b>{next.title}</b> at {fmtTime(next.start, use24h)} (in{" "}
          {fmtDuration(span(next).s - nowMin)})
        </p>
      ) : (
        <p className="mt-1 text-black">Nothing else planned for today. Tap the timeline to add a plan.</p>
      )}
    </div>
  );
}
