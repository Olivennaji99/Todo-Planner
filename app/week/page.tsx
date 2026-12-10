"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Checkbox, FoldAllButton, FoldButton, Icon, Loading, Modal } from "@/components/ui";
import { addDays, DAY_LONG, DAY_SHORT, fmtDateShort, fmtTime, fmtWeekRange, monthOf, weekDays, weekday, weekStart } from "@/lib/date";
import { buildICS, download } from "@/lib/ics";
import { isRepeating, tasksForDate } from "@/lib/plan";
import { useFold, useFoldAll } from "@/lib/fold";
import { usePlanner } from "@/lib/store";
import type { Task } from "@/lib/types";

export default function WeekPage() {
  const router = useRouter();
  const { data, loaded, today, selectedDate, setSelectedDate, openEditor, updateTarget, addTarget, deleteTarget } =
    usePlanner();
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const [newTarget, setNewTarget] = useState("");
  const [goalId, setGoalId] = useState("");

  const ws = selectedDate ? weekStart(selectedDate) : "";
  const days = ws ? weekDays(ws) : [];
  const [targetsOpen, toggleTargets] = useFold("week:targets");
  const allDays = useFoldAll(days.map((d) => `day:${d}`));

  if (!loaded || !selectedDate) return <Loading />;

  const months = Array.from(new Set([monthOf(ws), monthOf(addDays(ws, 6))]));
  const goals = data.goals.filter((g) => months.includes(g.month));
  const targets = data.targets.filter((t) => t.weekStart === ws);
  const goalTitle = (id: string) => data.goals.find((g) => g.id === id)?.title ?? "Goal";
  const chosenGoal = goalId || goals[0]?.id || "";

  const openDay = (d: string) => {
    setSelectedDate(d);
    router.push("/");
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-wider text-sky-600 uppercase">Week plan</p>
          <h1 className="text-xl font-extrabold text-black sm:text-2xl">{fmtWeekRange(ws)}</h1>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button className="btn btn-soft px-2.5" onClick={() => setSelectedDate(addDays(ws, -7))} aria-label="Previous week">
            <Icon name="left" />
          </button>
          <button className="btn btn-soft" onClick={() => setSelectedDate(today)}>
            This week
          </button>
          <button className="btn btn-soft px-2.5" onClick={() => setSelectedDate(addDays(ws, 7))} aria-label="Next week">
            <Icon name="right" />
          </button>
          <button
            className="btn btn-soft"
            onClick={() => download(`skyplan-week-${ws}.ics`, buildICS(data.tasks, days), "text/calendar")}
            title="Add this week's plans (with alarms) to your phone or Google calendar"
          >
            <Icon name="download" /> <span className="sm:hidden">Calendar</span><span className="hidden sm:inline">Calendar (.ics)</span>
          </button>
        </div>
      </div>

      {/* Weekly targets */}
      <section className="card mb-4 p-4">
        <div className={`flex items-center justify-between gap-2 ${targetsOpen ? "mb-3" : ""}`}>
          <button
            type="button"
            onClick={toggleTargets}
            aria-expanded={targetsOpen}
            aria-controls="week-targets"
            className="-m-1 flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left hover:bg-sky-50"
          >
            <Icon
              name="down"
              className={`h-4 w-4 shrink-0 text-black/50 transition-transform duration-200 ${targetsOpen ? "" : "-rotate-90"}`}
            />
            <h2 className="font-extrabold text-black">Weekly targets</h2>
          </button>
          <span className="shrink-0 text-sm text-black/60">
            {targets.filter((t) => t.done).length}/{targets.length} achieved
          </span>
        </div>
        {targetsOpen && (
        <div id="week-targets">
        {targets.length > 0 && (
          <ul className="mb-3 grid gap-2 sm:grid-cols-2">
            {targets.map((t) => (
              <li key={t.id} className="flex items-start gap-3 rounded-xl bg-sky-50 p-3">
                <Checkbox checked={t.done} onChange={() => updateTarget(t.id, { done: !t.done })} label={t.title} />
                <div className="min-w-0 flex-1">
                  <p className={`font-semibold break-words text-black ${t.done ? "line-through opacity-60" : ""}`}>
                    {t.title}
                  </p>
                  <p className="text-xs break-words text-black/60">{goalTitle(t.goalId)}</p>
                  <div className="mt-2 -ml-2 flex gap-1">
                    <button
                      className="btn btn-ghost px-2 py-1 text-xs"
                      onClick={() => openEditor({ date: days.includes(today) ? today : ws, targetId: t.id })}
                    >
                      <Icon name="plus" className="h-3.5 w-3.5" /> Daily plan
                    </button>
                    <button className="btn btn-ghost px-2 py-1 text-xs" onClick={() => deleteTarget(t.id)}>
                      <Icon name="trash" className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {goals.length === 0 ? (
          <p className="text-sm text-black/60">
            Add a monthly goal first on the{" "}
            <button className="font-semibold text-sky-600 underline" onClick={() => router.push("/month")}>
              Month
            </button>{" "}
            page, then break it into weekly targets here.
          </p>
        ) : (
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTarget.trim() || !chosenGoal) return;
              addTarget(chosenGoal, ws, newTarget.trim());
              setNewTarget("");
            }}
          >
            <select className="input sm:w-56" value={chosenGoal} onChange={(e) => setGoalId(e.target.value)}>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
            <input
              className="input flex-1"
              value={newTarget}
              onChange={(e) => setNewTarget(e.target.value)}
              placeholder="What do you want to achieve this week?"
            />
            <button className="btn btn-primary">
              <Icon name="plus" /> Add target
            </button>
          </form>
        )}
        </div>
        )}
      </section>

      {/* Day columns */}
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold tracking-wider text-black/60 uppercase">Days</h2>
        <FoldAllButton {...allDays} what="days" />
      </div>
      <div className="grid grid-cols-1 items-start gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {days.map((d, i) => (
          <DayColumn
            key={d}
            date={d}
            index={i}
            list={tasksForDate(data.tasks, d)}
            isToday={d === today}
            use24h={data.settings.use24h}
            onOpenDay={() => openDay(d)}
            onRepeat={() => setCopyFrom(d)}
          />
        ))}
      </div>

      {copyFrom && <CopyDayModal source={copyFrom} onClose={() => setCopyFrom(null)} />}
    </div>
  );
}

/** "Use this day's plan on other days" */
function CopyDayModal({ source, onClose }: { source: string; onClose: () => void }) {
  const { copyDayTo } = usePlanner();
  const src = weekday(source);
  const [days, setDays] = useState<number[]>([]);
  const [weekly, setWeekly] = useState(false);

  return (
    <Modal open onClose={onClose} title={`Repeat ${DAY_LONG[src]}'s plan`}>
      <p className="mb-3 text-sm text-black/70">
        Every plan on {DAY_LONG[src]} will also happen on the days you choose.
      </p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <button className="chip bg-sky-100 text-black" onClick={() => setDays([0, 1, 2, 3, 4, 5, 6].filter((d) => d !== src))}>
          Whole week
        </button>
        <button className="chip bg-sky-100 text-black" onClick={() => setDays([0, 1, 2, 3, 4].filter((d) => d !== src))}>
          Weekdays
        </button>
        <button className="chip bg-sky-100 text-black" onClick={() => setDays([])}>
          Clear
        </button>
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {DAY_SHORT.map((d, i) => {
          const on = i === src || days.includes(i);
          return (
            <button
              key={d}
              disabled={i === src}
              onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i])}
              className={`h-10 w-11 rounded-xl text-xs font-bold ${
                on ? "bg-sky-500 text-white" : "bg-surface text-black ring-1 ring-sky-200"
              } disabled:opacity-60`}
            >
              {d}
            </button>
          );
        })}
      </div>
      <label className="mb-4 flex items-center gap-2 text-sm text-black">
        <input type="checkbox" className="h-4 w-4 accent-sky-500" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} />
        Keep repeating every week
      </label>
      <div className="flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn btn-primary"
          disabled={days.length === 0}
          onClick={() => {
            copyDayTo(source, days, weekly);
            onClose();
          }}
        >
          Apply
        </button>
      </div>
    </Modal>
  );
}

/** One day of the week: its plans open and close on their own */
function DayColumn({
  date,
  index,
  list,
  isToday,
  use24h,
  onOpenDay,
  onRepeat,
}: {
  date: string;
  index: number;
  list: Task[];
  isToday: boolean;
  use24h: boolean;
  onOpenDay: () => void;
  onRepeat: () => void;
}) {
  const { openEditor } = usePlanner();
  const [open, toggle] = useFold(`day:${date}`);
  const done = list.filter((t) => t.completed.includes(date)).length;

  return (
    <section className={`card flex flex-col p-3 ${isToday ? "ring-2 ring-sky-500" : ""}`}>
      <div className="flex items-start gap-1">
        <button className="min-w-0 flex-1 text-left" onClick={onOpenDay} title="Open day plan">
          <p className={`text-xs font-bold uppercase ${isToday ? "text-sky-600" : "text-black/50"}`}>
            {DAY_SHORT[index]} {isToday && "· today"}
          </p>
          <p className="font-extrabold text-black">{fmtDateShort(date)}</p>
        </button>
        <FoldButton open={open} onToggle={toggle} label={`plans for ${DAY_LONG[index]}`} controls={`day-${date}`} />
      </div>

      {open ? (
        <div id={`day-${date}`} className="mt-2 flex flex-1 flex-col">
          <ul className="flex-1 space-y-1.5">
            {list.length === 0 && <li className="text-xs text-black/40">No plans</li>}
            {list.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => openEditor({ taskId: t.id, date, scope: "day" })}
                  className={`w-full rounded-lg px-2 py-1.5 text-left text-xs ${
                    t.completed.includes(date) ? "bg-sky-50 line-through opacity-60" : "bg-sky-100"
                  }`}
                >
                  <span className="block font-semibold break-words text-black">{t.title}</span>
                  <span className="text-black/60">
                    {fmtTime(t.start, use24h)}
                    {isRepeating(t) && " · ↻"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-1">
            <button className="btn btn-ghost flex-1 px-2 py-1 text-xs" onClick={() => openEditor({ date })}>
              <Icon name="plus" className="h-3.5 w-3.5" /> Add
            </button>
            {list.length > 0 && (
              <button className="btn btn-ghost flex-1 px-2 py-1 text-xs" onClick={onRepeat}>
                <Icon name="repeat" className="h-3.5 w-3.5" /> Repeat
              </button>
            )}
          </div>
        </div>
      ) : (
        <button type="button" onClick={toggle} className="mt-1 text-left text-xs text-black/50 hover:text-black">
          {list.length === 0 ? "No plans" : `${list.length} plan${list.length > 1 ? "s" : ""} · ${done} done`}
        </button>
      )}
    </section>
  );
}
