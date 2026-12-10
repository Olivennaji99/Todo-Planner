"use client";
import { useEffect, useRef } from "react";
import { fmtTime, minToHHMM } from "@/lib/date";
import { breakSegments, span } from "@/lib/plan";
import type { Task } from "@/lib/types";

const HOUR = 64; // px per hour

type Item = { task: Task; s: number; e: number; spill: boolean; col: number; cols: number };

function layout(tasks: Task[], spill: Task[]): Item[] {
  const items: Item[] = [
    ...spill.map((t) => ({ task: t, s: 0, e: span(t).e - 1440, spill: true, col: 0, cols: 1 })),
    ...tasks.map((t) => {
      const { s, e } = span(t);
      return { task: t, s, e: Math.min(e, 1440), spill: false, col: 0, cols: 1 };
    }),
  ].sort((a, b) => a.s - b.s || b.e - a.e);

  // Group overlapping items and give each a column
  let group: Item[] = [];
  let groupEnd = -1;
  const flush = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1));
    group.forEach((g) => (g.cols = cols));
    group = [];
  };
  for (const it of items) {
    if (it.s >= groupEnd && group.length) flush();
    const used = new Set(group.filter((g) => g.e > it.s).map((g) => g.col));
    let c = 0;
    while (used.has(c)) c++;
    it.col = c;
    group.push(it);
    groupEnd = Math.max(groupEnd, it.e);
  }
  if (group.length) flush();
  return items;
}

export default function DayTimeline({
  date,
  tasks,
  spill,
  use24h,
  nowMin,
  onSlot,
  onOpen,
}: {
  date: string;
  tasks: Task[];
  spill: Task[];
  use24h: boolean;
  nowMin: number | null; // minutes since midnight if the date is today
  onSlot: (start: string) => void;
  onOpen: (task: Task, spill: boolean) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const items = layout(tasks, spill);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const first = items.find((i) => !i.spill)?.s;
    const target = nowMin ?? first ?? 7 * 60;
    el.scrollTop = Math.max(0, (target / 60) * HOUR - 80);
    // only on date change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  return (
    <div ref={scroller} className="card relative h-[70vh] overflow-y-auto">
      <div className="relative" style={{ height: 24 * HOUR }}>
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} className="absolute inset-x-0 flex" style={{ top: h * HOUR, height: HOUR }}>
            <div className="w-16 shrink-0 -translate-y-2 pr-2 text-right text-[11px] font-medium text-black/50">
              {h === 0 ? "" : fmtTime(h * 60, use24h)}
            </div>
            <div className="flex flex-1 flex-col border-t border-sky-100">
              {[0, 30].map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-label={`Add plan at ${fmtTime(h * 60 + m, use24h)}`}
                  onClick={() => onSlot(minToHHMM(h * 60 + m))}
                  className={`flex-1 text-left text-xs text-transparent transition hover:bg-sky-50 hover:text-sky-600 ${
                    m === 30 ? "border-t border-dashed border-sky-50" : ""
                  }`}
                >
                  <span className="pl-2">+ {fmtTime(h * 60 + m, use24h)}</span>
                </button>
              ))}
            </div>
          </div>
        ))}

        <div className="pointer-events-none absolute inset-y-0 left-16 right-2">
          {items.map((it) => {
            const done = it.task.completed.includes(date);
            const top = (it.s / 60) * HOUR;
            const height = Math.max(((it.e - it.s) / 60) * HOUR, 22);
            const breaks = it.spill ? [] : breakSegments(it.task);
            return (
              <button
                key={`${it.task.id}-${it.spill}`}
                type="button"
                onClick={() => onOpen(it.task, it.spill)}
                className={`pointer-events-auto absolute overflow-hidden rounded-xl border-l-4 border-sky-500 bg-sky-200 px-2 py-1 text-left text-black shadow-sm transition hover:ring-2 hover:ring-sky-400 ${
                  done ? "opacity-50" : ""
                }`}
                style={{
                  top,
                  height,
                  left: `calc(${(it.col / it.cols) * 100}% + 2px)`,
                  width: `calc(${100 / it.cols}% - 4px)`,
                }}
              >
                {breaks.map((b, i) => (
                  <span
                    key={i}
                    className="break-stripes absolute inset-x-0 flex items-center justify-end pr-2 text-[10px] font-semibold text-black/60"
                    style={{
                      top: ((b.from - it.s) / 60) * HOUR,
                      height: Math.max(((Math.min(b.to, it.e) - b.from) / 60) * HOUR, 2),
                    }}
                  >
                    {(b.to - b.from) * (HOUR / 60) >= 14 ? "break" : ""}
                  </span>
                ))}
                <span className="relative block truncate text-sm font-bold">
                  {done && "✓ "}
                  {it.task.title}
                </span>
                {height > 36 && (
                  <span className="relative block truncate text-[11px] text-black/70">
                    {it.spill ? "continues · " : ""}
                    {fmtTime(it.task.start, use24h)} – {fmtTime(it.task.end, use24h)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {nowMin !== null && (
          <div
            className="pointer-events-none absolute left-14 right-0 z-10 flex items-center"
            style={{ top: (nowMin / 60) * HOUR }}
          >
            <span className="h-3 w-3 -translate-x-1/2 rounded-full border-2 border-surface bg-sky-500 shadow" />
            <span className="h-0.5 flex-1 bg-ink" />
          </div>
        )}
      </div>
    </div>
  );
}
