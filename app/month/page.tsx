"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Checkbox, FoldAllButton, FoldButton, Icon, Loading, Progress } from "@/components/ui";
import { addMonths, fmtMonth, fmtWeekRange, monthOf, weekDays, weeksOfMonth } from "@/lib/date";
import { useFold, useFoldAll } from "@/lib/fold";
import { goalProgress, pct, targetProgress } from "@/lib/progress";
import { usePlanner } from "@/lib/store";
import type { Goal, WeeklyTarget } from "@/lib/types";

export default function MonthPage() {
  const { data, loaded, selectedDate } = usePlanner();

  if (!loaded || !selectedDate) return <Loading />;
  const month = monthOf(selectedDate);
  const goals = data.goals.filter((g) => g.month === month).sort((a, b) => a.createdAt - b.createdAt);
  const goalsDone = goals.filter((g) => goalProgress(g, data.targets, data.tasks).complete).length;
  return <MonthView month={month} goals={goals} goalsDone={goalsDone} />;
}

function MonthView({ month, goals, goalsDone }: { month: string; goals: Goal[]; goalsDone: number }) {
  const { today, setSelectedDate, addGoal } = usePlanner();
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const allGoals = useFoldAll(goals.map((g) => `goal:${g.id}`));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-wider text-sky-600 uppercase">Monthly goals</p>
          <h1 className="text-xl font-extrabold text-black sm:text-2xl">{fmtMonth(month)}</h1>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-soft px-2.5" onClick={() => setSelectedDate(`${addMonths(month, -1)}-01`)} aria-label="Previous month">
            <Icon name="left" />
          </button>
          <button className="btn btn-soft" onClick={() => setSelectedDate(today)}>
            This month
          </button>
          <button className="btn btn-soft px-2.5" onClick={() => setSelectedDate(`${addMonths(month, 1)}-01`)} aria-label="Next month">
            <Icon name="right" />
          </button>
        </div>
      </div>

      <form
        className="card mb-4 space-y-2 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          addGoal(month, title.trim(), desc.trim());
          setTitle("");
          setDesc("");
        }}
      >
        <p className="font-extrabold text-black">What do you want to achieve in {fmtMonth(month)}?</p>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Launch the clinic website" />
        <textarea
          className="input min-h-16"
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Why it matters / what success looks like (optional)"
        />
        <div className="flex justify-end">
          <button className="btn btn-primary">
            <Icon name="plus" /> Add monthly goal
          </button>
        </div>
      </form>

      {goals.length > 0 && (
        <div className="card mb-4 p-4">
          <div className="mb-2 flex justify-between text-sm">
            <span className="font-bold text-black">Month progress</span>
            <span className="text-black/60">
              {goalsDone}/{goals.length} goals achieved
            </span>
          </div>
          <Progress value={goals.length ? goalsDone / goals.length : 0} />
        </div>
      )}

      {goals.length > 0 && (
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-wider text-black/60 uppercase">Goals ({goals.length})</h2>
          <FoldAllButton {...allGoals} what="goals" />
        </div>
      )}

      <div className="space-y-4">
        {goals.length === 0 && (
          <div className="card p-8 text-center text-sm text-black/60">
            No goals for this month yet. Add your first one above, then break it into weekly targets.
          </div>
        )}
        {goals.map((g) => (
          <GoalCard key={g.id} goal={g} month={month} />
        ))}
      </div>
    </div>
  );
}

function GoalCard({ goal, month }: { goal: Goal; month: string }) {
  const router = useRouter();
  const { data, today, updateGoal, deleteGoal, setGoalDone } = usePlanner();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(goal.title);
  const [desc, setDesc] = useState(goal.description);
  const [open, toggle] = useFold(`goal:${goal.id}`);

  const targets = data.targets.filter((t) => t.goalId === goal.id);
  const gp = goalProgress(goal, data.targets, data.tasks);
  const weeks = weeksOfMonth(month);
  const allWeeks = useFoldAll(weeks.map((ws) => `goal:${goal.id}:${ws}`));

  const planDate = (ws: string) => {
    const days = weekDays(ws);
    if (days.includes(today)) return today;
    return days.find((d) => monthOf(d) === month) ?? ws;
  };

  return (
    <article className="card overflow-hidden">
      <div className={`flex items-start gap-3 bg-sky-50 p-4 ${open ? "border-b border-sky-100" : ""}`}>
        <Checkbox
          checked={gp.complete}
          onChange={() =>
            (!gp.auto || confirm(gp.complete ? "Untick this goal and all its weekly targets?" : "Tick this goal and all its weekly targets as done?")) &&
            setGoalDone(goal.id, !gp.complete)
          }
          label={goal.title}
        />
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="space-y-2">
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
              <textarea className="input min-h-16" value={desc} onChange={(e) => setDesc(e.target.value)} />
              <div className="flex gap-2">
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    updateGoal(goal.id, { title: title.trim() || goal.title, description: desc });
                    setEditing(false);
                  }}
                >
                  Save
                </button>
                <button className="btn btn-ghost" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button className="block w-full text-left" onClick={() => setEditing(true)} title="Tap to edit">
              <h2 className={`text-lg font-extrabold text-black ${gp.complete ? "line-through opacity-60" : ""}`}>
                {goal.title}
              </h2>
              {goal.description && <p className="text-sm whitespace-pre-line text-black/70">{goal.description}</p>}
            </button>
          )}
          <div className="mt-3 flex items-center gap-3">
            <div className="flex-1">
              <Progress value={gp.auto ? pct(gp) : gp.complete ? 1 : 0} />
            </div>
            <span className="text-xs text-black/60">
              {gp.auto ? `${gp.done}/${gp.total} weekly targets done` : "No weekly targets yet"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            className="btn btn-ghost px-2"
            onClick={() => confirm(`Delete "${goal.title}" and its weekly targets?`) && deleteGoal(goal.id)}
            aria-label="Delete goal"
          >
            <Icon name="trash" />
          </button>
          <FoldButton open={open} onToggle={toggle} label={`weeks of ${goal.title}`} controls={`goal-${goal.id}`} />
        </div>
      </div>

      {open && (
      <div id={`goal-${goal.id}`}>
      <div className="flex items-center justify-between px-4 pt-3">
        <p className="text-xs font-bold tracking-wider text-black/50 uppercase">Weekly targets</p>
        <FoldAllButton {...allWeeks} what="weeks" />
      </div>

      <div className="divide-y divide-sky-50">
        {weeks.map((ws, i) => (
          <WeekBlock
            key={ws}
            goalId={goal.id}
            ws={ws}
            index={i}
            targets={targets.filter((t) => t.weekStart === ws)}
            planDate={planDate(ws)}
          />
        ))}
      </div>
      <div className="border-t border-sky-100 p-3 text-right">
        <button
          className="text-sm font-semibold text-sky-600 hover:underline"
          onClick={() => {
            router.push("/week");
          }}
        >
          Open week view →
        </button>
      </div>
      </div>
      )}
    </article>
  );
}


/** One week inside a goal: its targets open and close on their own */
function WeekBlock({
  goalId,
  ws,
  index,
  targets,
  planDate,
}: {
  goalId: string;
  ws: string;
  index: number;
  targets: WeeklyTarget[];
  planDate: string;
}) {
  const { data, today, addTarget, setTargetDone, deleteTarget, openEditor } = usePlanner();
  const [open, toggle] = useFold(`goal:${goalId}:${ws}`);
  const [draft, setDraft] = useState("");
  const isCurrent = weekDays(ws).includes(today);
  const done = targets.filter((t) => targetProgress(t, data.tasks).complete).length;
  const id = `goal-${goalId}-${ws}`;

  return (
    <div className={`px-4 py-3 ${isCurrent ? "bg-sky-50/50" : ""}`}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={id}
        className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-sky-50"
      >
        <Icon
          name="down"
          className={`h-4 w-4 shrink-0 text-black/50 transition-transform duration-200 ${open ? "" : "-rotate-90"}`}
        />
        <span className="min-w-0 flex-1 text-sm font-bold text-black">
          Week {index + 1} <span className="font-normal text-black/50">· {fmtWeekRange(ws)}</span>
          {isCurrent && <span className="chip ml-2 bg-sky-500 text-white">this week</span>}
        </span>
        {targets.length > 0 && (
          <span className="shrink-0 text-xs text-black/50">
            {done}/{targets.length} done
          </span>
        )}
      </button>

      {open && (
        <div id={id} className="mt-2">
          {targets.length > 0 && (
            <ul className="mb-2 space-y-1.5">
              {targets.map((t) => {
                const tp = targetProgress(t, data.tasks);
                return (
                  <li key={t.id} className="flex items-center gap-2 rounded-xl bg-surface p-2 ring-1 ring-sky-100">
                    <Checkbox checked={tp.complete} onChange={() => setTargetDone(t.id, !tp.complete)} label={t.title} />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm break-words text-black ${tp.complete ? "line-through opacity-60" : ""}`}>
                        {t.title}
                      </span>
                      {tp.auto && (
                        <span className="mt-1 flex items-center gap-2">
                          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-sky-100">
                            <span className="block h-full rounded-full bg-sky-500" style={{ width: `${pct(tp) * 100}%` }} />
                          </span>
                          <span className="text-xs text-black/50">
                            {tp.done}/{tp.total} daily plans done
                          </span>
                        </span>
                      )}
                    </span>
                    <button
                      className="btn btn-soft px-2 py-1 text-xs"
                      aria-label="Add a daily plan for this target"
                      onClick={() => openEditor({ date: planDate, targetId: t.id })}
                    >
                      <Icon name="plus" className="h-3.5 w-3.5" />
                      <span className="hidden min-[420px]:inline">Daily plan</span>
                    </button>
                    <button className="btn btn-ghost px-2 py-1" onClick={() => deleteTarget(t.id)} aria-label="Delete">
                      <Icon name="trash" className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              addTarget(goalId, ws, draft.trim());
              setDraft("");
            }}
          >
            <input
              className="input py-1.5"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Add a weekly target…"
            />
            <button className="btn btn-soft px-3 py-1.5" aria-label="Add weekly target">
              <Icon name="plus" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
