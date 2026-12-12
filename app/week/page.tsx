"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PlanRow } from "@/components/TaskItem";
import { Checkbox, FoldButton, Icon, Loading, Modal, Progress } from "@/components/ui";
import { addDays, DAY_LONG, DAY_SHORT, fmtDateLong, fmtWeekRange, fromKey, monthOf, weekDays, weekday, weekStart } from "@/lib/date";
import { useFold } from "@/lib/fold";
import { buildICS, download } from "@/lib/ics";
import { daysProgress, pct, targetOccurrences, targetProgress } from "@/lib/progress";
import { tasksForDate } from "@/lib/plan";
import { usePlanner } from "@/lib/store";
import type { WeeklyTarget } from "@/lib/types";

export default function WeekPage() {
  const { data, loaded, today, selectedDate, setSelectedDate } = usePlanner();
  const [picked, setPicked] = useState<string | null>(null);
  const [copyFrom, setCopyFrom] = useState<string | null>(null);

  if (!loaded || !selectedDate) return <Loading />;

  const ws = weekStart(selectedDate);
  const days = weekDays(ws);
  // The day shown in the checklist: the one you tapped, else today (if it's this week), else Monday
  const day = picked && days.includes(picked) ? picked : days.includes(today) ? today : days[0];
  const targets = data.targets.filter((t) => t.weekStart === ws);
  const week = daysProgress(data.tasks, days);
  const targetsDone = targets.filter((t) => targetProgress(t, data.tasks).complete).length;

  const goWeek = (n: number) => {
    setPicked(null);
    setSelectedDate(addDays(ws, n * 7));
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-wider text-sky-600 uppercase">Week plan</p>
          <h1 className="text-xl font-extrabold text-black sm:text-2xl">{fmtWeekRange(ws)}</h1>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button className="btn btn-soft px-2.5" onClick={() => goWeek(-1)} aria-label="Previous week">
            <Icon name="left" />
          </button>
          <button
            className="btn btn-soft"
            onClick={() => {
              setPicked(null);
              setSelectedDate(today);
            }}
          >
            This week
          </button>
          <button className="btn btn-soft px-2.5" onClick={() => goWeek(1)} aria-label="Next week">
            <Icon name="right" />
          </button>
          <button
            className="btn btn-soft"
            onClick={() => download(`skyplan-week-${ws}.ics`, buildICS(data.tasks, days), "text/calendar")}
            title="Add this week's plans (with alarms) to your phone or Google calendar"
          >
            <Icon name="download" /> <span className="sm:hidden">Calendar</span>
            <span className="hidden sm:inline">Calendar (.ics)</span>
          </button>
        </div>
      </div>

      {/* Summary + day strip */}
      <section className="card mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat label="Daily plans done" done={week.done} total={week.total} />
          <Stat label="Weekly targets complete" done={targetsDone} total={targets.length} />
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1 sm:gap-2" role="tablist" aria-label="Days of this week">
          {days.map((d, i) => {
            const p = daysProgress(data.tasks, [d]);
            const active = d === day;
            const isToday = d === today;
            return (
              <button
                key={d}
                role="tab"
                aria-selected={active}
                onClick={() => setPicked(d)}
                className={`flex flex-col items-center gap-1 rounded-xl px-0.5 py-2 transition ${
                  active ? "bg-sky-500 text-white shadow-sm" : "hover:bg-sky-50"
                }`}
              >
                <span className={`text-[11px] font-bold uppercase ${active ? "text-white/85" : isToday ? "text-sky-600" : "text-black/50"}`}>
                  {DAY_SHORT[i]}
                </span>
                <span className={`text-base leading-none font-extrabold ${active ? "" : "text-black"}`}>
                  {fromKey(d).getDate()}
                </span>
                <span className={`h-1 w-7 overflow-hidden rounded-full ${active ? "bg-white/30" : "bg-sky-100"}`}>
                  <span
                    className={`block h-full rounded-full ${active ? "bg-white" : "bg-sky-500"}`}
                    style={{ width: `${pct(p) * 100}%` }}
                  />
                </span>
                <span className={`text-[10px] ${active ? "text-white/85" : "text-black/45"}`}>
                  {p.total ? `${p.done}/${p.total}` : "–"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_420px]">
        <DayChecklist day={day} onRepeat={() => setCopyFrom(day)} />
        <TargetsPanel ws={ws} days={days} day={day} targets={targets} />
      </div>

      {copyFrom && <CopyDayModal source={copyFrom} onClose={() => setCopyFrom(null)} />}
    </div>
  );
}

function Stat({ label, done, total }: { label: string; done: number; total: number }) {
  return (
    <div className="rounded-xl bg-sky-50 p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold text-black">{label}</span>
        <span className="text-sm text-black/60">{total ? `${done}/${total}` : "None yet"}</span>
      </div>
      <Progress value={total ? done / total : 0} />
    </div>
  );
}

/** The chosen day's plans as a checklist */
function DayChecklist({ day, onRepeat }: { day: string; onRepeat: () => void }) {
  const router = useRouter();
  const { data, today, setSelectedDate, openEditor } = usePlanner();
  const list = tasksForDate(data.tasks, day);
  const p = daysProgress(data.tasks, [day]);
  const label = day === today ? "Today" : DAY_LONG[weekday(day)];

  return (
    <section className="card p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className={`text-xs font-bold tracking-wider uppercase ${day === today ? "text-sky-600" : "text-black/50"}`}>{label}</p>
          <h2 className="text-lg font-extrabold text-black">{fmtDateLong(day)}</h2>
          <p className="text-sm text-black/60">
            {p.total ? `${p.done} of ${p.total} plan${p.total > 1 ? "s" : ""} done` : "Nothing planned yet"}
          </p>
        </div>
        <div className="flex gap-1">
          <button className="btn btn-primary px-3 py-1.5 text-xs" onClick={() => openEditor({ date: day })}>
            <Icon name="plus" className="h-3.5 w-3.5" /> Add plan
          </button>
          <button
            className="btn btn-soft px-3 py-1.5 text-xs"
            onClick={() => {
              setSelectedDate(day);
              router.push("/");
            }}
            title="Open this day's timeline"
          >
            <Icon name="clock" className="h-3.5 w-3.5" /> Timeline
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <button
          type="button"
          onClick={() => openEditor({ date: day })}
          className="w-full rounded-xl border-2 border-dashed border-sky-200 p-6 text-center text-sm text-black/60 hover:border-sky-400 hover:bg-sky-50"
        >
          No plans for {label.toLowerCase() === "today" ? "today" : label}. Tap to add one.
        </button>
      ) : (
        <>
          <ul className="space-y-2">
            {list.map((t) => (
              <PlanRow key={t.id} task={t} date={day} />
            ))}
          </ul>
          <button className="btn btn-ghost mt-3 px-2.5 py-1.5 text-xs" onClick={onRepeat}>
            <Icon name="repeat" className="h-3.5 w-3.5" /> Use this day&apos;s plan on other days
          </button>
        </>
      )}
    </section>
  );
}

/** Weekly targets with their progress and the daily plans that count toward them */
function TargetsPanel({ ws, days, day, targets }: { ws: string; days: string[]; day: string; targets: WeeklyTarget[] }) {
  const router = useRouter();
  const { data, addTarget } = usePlanner();
  const [open, toggle] = useFold("week:targets");
  const [newTarget, setNewTarget] = useState("");
  const [goalId, setGoalId] = useState("");
  const months = Array.from(new Set([monthOf(ws), monthOf(addDays(ws, 6))]));
  const goals = data.goals.filter((g) => months.includes(g.month));
  const chosenGoal = goalId || goals[0]?.id || "";

  return (
    <section className="card p-4">
      <div className={`flex items-center justify-between gap-2 ${open ? "mb-3" : ""}`}>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls="week-targets"
          className="-m-1 flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left hover:bg-sky-50"
        >
          <Icon name="down" className={`h-4 w-4 shrink-0 text-black/50 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
          <h2 className="font-extrabold text-black">Weekly targets</h2>
        </button>
        <span className="shrink-0 text-sm text-black/60">
          {targets.filter((t) => targetProgress(t, data.tasks).complete).length}/{targets.length} complete
        </span>
      </div>

      {open && (
        <div id="week-targets" className="space-y-3">
          <p className="text-xs text-black/55">
            Targets tick themselves when all their daily plans are done. Ticking a target ticks all its plans this week.
          </p>
          {targets.length > 0 && (
            <ul className="space-y-2">
              {targets.map((t) => (
                <TargetCard key={t.id} target={t} days={days} day={day} />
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
              className="space-y-2 rounded-xl bg-sky-50 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTarget.trim() || !chosenGoal) return;
                addTarget(chosenGoal, ws, newTarget.trim());
                setNewTarget("");
              }}
            >
              <p className="text-xs font-bold text-black/60">New target for this week</p>
              <select className="input" value={chosenGoal} onChange={(e) => setGoalId(e.target.value)} aria-label="Monthly goal">
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    Goal: {g.title}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  className="input flex-1"
                  value={newTarget}
                  onChange={(e) => setNewTarget(e.target.value)}
                  placeholder="What do you want to achieve this week?"
                />
                <button className="btn btn-primary px-3" aria-label="Add target">
                  <Icon name="plus" />
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}

function TargetCard({ target, days, day }: { target: WeeklyTarget; days: string[]; day: string }) {
  const { data, today, setTargetDone, deleteTarget, openEditor } = usePlanner();
  const [open, toggle] = useFold(`target:${target.id}`, false);
  const tp = targetProgress(target, data.tasks);
  const occ = targetOccurrences(target, data.tasks);
  const goal = data.goals.find((g) => g.id === target.goalId);
  const planDay = days.includes(today) ? today : day;

  return (
    <li className={`rounded-xl p-3 ring-1 transition ${tp.complete ? "bg-sky-50 ring-sky-200" : "bg-surface ring-sky-100"}`}>
      <div className="flex items-start gap-3">
        <Checkbox
          checked={tp.complete}
          onChange={() =>
            (!tp.auto ||
              confirm(tp.complete ? "Untick this target and all its daily plans this week?" : "Tick this target and all its daily plans this week as done?")) &&
            setTargetDone(target.id, !tp.complete)
          }
          label={target.title}
        />
        <div className="min-w-0 flex-1">
          <p className={`font-semibold break-words text-black ${tp.complete ? "line-through opacity-60" : ""}`}>{target.title}</p>
          {goal && <p className="text-xs break-words text-black/55">Goal: {goal.title}</p>}
          <div className="mt-2 flex items-center gap-2">
            <div className="flex-1">
              <Progress value={tp.auto ? pct(tp) : tp.complete ? 1 : 0} />
            </div>
            <span className="shrink-0 text-xs text-black/60">
              {tp.auto ? `${tp.done}/${tp.total} plans` : tp.complete ? "Done" : "No plans linked"}
            </span>
          </div>
        </div>
        <FoldButton open={open} onToggle={toggle} label={`plans for ${target.title}`} controls={`target-${target.id}`} />
      </div>

      {open && (
        <div id={`target-${target.id}`} className="mt-3 space-y-2">
          {occ.length === 0 ? (
            <p className="text-xs text-black/55">
              No daily plans count toward this yet. Add one and its progress will show here and on the Month page.
            </p>
          ) : (
            days.map((d, i) => {
              const items = occ.filter((o) => o.date === d);
              if (!items.length) return null;
              return (
                <div key={d}>
                  <p className={`mb-1 text-[11px] font-bold uppercase ${d === today ? "text-sky-600" : "text-black/45"}`}>
                    {DAY_LONG[i]}
                    {d === today && " · today"}
                  </p>
                  <ul className="space-y-1.5">
                    {items.map((o) => (
                      <PlanRow key={`${o.task.id}-${d}`} task={o.task} date={d} showTarget={false} />
                    ))}
                  </ul>
                </div>
              );
            })
          )}
          <div className="flex gap-1 pt-1">
            <button
              className="btn btn-soft px-2.5 py-1.5 text-xs"
              onClick={() => openEditor({ date: planDay, targetId: target.id })}
            >
              <Icon name="plus" className="h-3.5 w-3.5" /> Daily plan
            </button>
            <button
              className="btn btn-ghost px-2.5 py-1.5 text-xs text-red-600"
              onClick={() => confirm(`Delete the target "${target.title}"?`) && deleteTarget(target.id)}
            >
              <Icon name="trash" className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        </div>
      )}
    </li>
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
