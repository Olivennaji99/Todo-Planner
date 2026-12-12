"use client";
import DayTimeline from "@/components/DayTimeline";
import NotificationBanner from "@/components/NotificationBanner";
import NowCard from "@/components/NowCard";
import TaskItem from "@/components/TaskItem";
import { FoldAllButton, Icon, Loading, Progress } from "@/components/ui";
import { addDays, fmtDateLong, weekStart } from "@/lib/date";
import { span, tasksForDate } from "@/lib/plan";
import { useFold, useFoldAll } from "@/lib/fold";
import { pct, targetProgress } from "@/lib/progress";
import { useNow, usePlanner } from "@/lib/store";

export default function DayPage() {
  const { data, loaded, today, selectedDate: date, setSelectedDate, openEditor, setTargetDone } = usePlanner();
  const now = useNow();
  const tasks = date ? tasksForDate(data.tasks, date) : [];
  const [timelineOpen, toggleTimeline] = useFold("dayview:timeline");
  const [plansOpen, togglePlans] = useFold("dayview:plans");
  const [targetsOpen, toggleTargets] = useFold("dayview:targets");
  const allPlans = useFoldAll(tasks.map((t) => `plan:${t.id}`));
  if (!loaded || !date) return <Loading />;

  const spill = tasksForDate(data.tasks, addDays(date, -1)).filter((t) => span(t).e > 1440);
  const isToday = date === today;
  const nowMin = isToday && now ? now.getHours() * 60 + now.getMinutes() : null;
  const done = tasks.filter((t) => t.completed.includes(date)).length;
  const weekTargets = data.targets.filter((t) => t.weekStart === weekStart(date));

  return (
    <div>
      <NotificationBanner />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-wider text-sky-600 uppercase">
            {isToday ? "Today" : date < today ? "Past day" : "Upcoming"}
          </p>
          <h1 className="text-xl font-extrabold text-black sm:text-2xl">{fmtDateLong(date)}</h1>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button className="btn btn-soft px-2.5" onClick={() => setSelectedDate(addDays(date, -1))} aria-label="Previous day">
            <Icon name="left" />
          </button>
          {!isToday && (
            <button className="btn btn-soft" onClick={() => setSelectedDate(today)}>
              Today
            </button>
          )}
          <input
            type="date"
            className="input min-w-0 flex-1 sm:w-auto sm:flex-none"
            value={date}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            aria-label="Pick a date"
          />
          <button className="btn btn-soft px-2.5" onClick={() => setSelectedDate(addDays(date, 1))} aria-label="Next day">
            <Icon name="right" />
          </button>
          <button className="btn btn-primary hidden sm:inline-flex" onClick={() => openEditor({ date })}>
            <Icon name="plus" /> Add plan
          </button>
          {/* Phones: floating add button above the tab bar */}
          <button
            className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500 text-white shadow-lg shadow-sky-500/30 transition active:scale-95 sm:hidden"
            onClick={() => openEditor({ date })}
            aria-label="Add plan"
          >
            <Icon name="plus" className="h-6 w-6" />
          </button>
        </div>
      </div>

      {isToday && nowMin !== null && (
        <NowCard tasks={tasks} spill={spill} nowMin={nowMin} date={date} use24h={data.settings.use24h} />
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0">
        <SectionHeader open={timelineOpen} onToggle={toggleTimeline} id="day-timeline" title="24-hour timeline">
          {!timelineOpen && <span className="text-xs text-black/50">{tasks.length} plans</span>}
        </SectionHeader>
        {timelineOpen && (
        <div id="day-timeline">
        <DayTimeline
          date={date}
          tasks={tasks}
          spill={spill}
          use24h={data.settings.use24h}
          nowMin={nowMin}
          onSlot={(start) => openEditor({ date, start })}
          onOpen={(t, fromYesterday) =>
            openEditor({ taskId: t.id, date: fromYesterday ? addDays(date, -1) : date, scope: "day" })
          }
        />
        </div>
        )}
        </div>

        <aside className="space-y-4">
          <div className="card p-4">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-bold text-black">Day progress</span>
              <span className="text-black/60">
                {done}/{tasks.length} done
              </span>
            </div>
            <Progress value={tasks.length ? done / tasks.length : 0} />
          </div>

          <SectionHeader open={plansOpen} onToggle={togglePlans} id="day-plans" title={`Plans (${tasks.length})`}>
            {plansOpen && tasks.length > 1 && <FoldAllButton {...allPlans} what="plan details" />}
          </SectionHeader>
          {!plansOpen ? null : tasks.length === 0 ? (
            <div className="card p-6 text-center">
              <p className="font-bold text-black">No plans for this day yet</p>
              <p className="mt-1 text-sm text-black/60">Tap any time on the timeline, or use “Add plan”.</p>
            </div>
          ) : (
            <ul id="day-plans" className="space-y-2">
              {tasks.map((t) => (
                <TaskItem key={t.id} task={t} date={date} />
              ))}
            </ul>
          )}

          {weekTargets.length > 0 && (
            <div className="card p-4">
              <button
                type="button"
                onClick={toggleTargets}
                aria-expanded={targetsOpen}
                aria-controls="day-week-targets"
                className={`-m-1 flex w-[calc(100%+0.5rem)] items-center gap-2 rounded-lg p-1 text-left hover:bg-sky-50 ${targetsOpen ? "mb-1" : ""}`}
              >
                <Icon
                  name="down"
                  className={`h-4 w-4 shrink-0 text-sky-600 transition-transform duration-200 ${targetsOpen ? "" : "-rotate-90"}`}
                />
                <span className="flex-1 text-xs font-bold tracking-wider text-sky-600 uppercase">This week&apos;s targets</span>
                <span className="text-xs text-black/50">
                  {weekTargets.filter((t) => targetProgress(t, data.tasks).complete).length}/{weekTargets.length}
                </span>
              </button>
              {targetsOpen && (
              <ul id="day-week-targets" className="mt-2 space-y-2.5 text-sm text-black">
                {weekTargets.map((t) => {
                  const tp = targetProgress(t, data.tasks);
                  return (
                    <li key={t.id} className="flex items-start gap-2.5">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={tp.complete}
                        aria-label={`${t.title}: ${tp.complete ? "done" : "not done"}`}
                        onClick={() => setTargetDone(t.id, !tp.complete)}
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${
                          tp.complete ? "border-sky-500 bg-sky-500 text-white" : "border-sky-300 bg-surface"
                        }`}
                      >
                        {tp.complete && <Icon name="check" className="h-3 w-3" />}
                      </button>
                      <span className="min-w-0 flex-1">
                        <span className={`block break-words ${tp.complete ? "line-through opacity-60" : ""}`}>{t.title}</span>
                        {tp.auto && (
                          <span className="mt-1 flex items-center gap-2">
                            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sky-100">
                              <span className="block h-full rounded-full bg-sky-500 transition-all" style={{ width: `${pct(tp) * 100}%` }} />
                            </span>
                            <span className="text-xs text-black/50">
                              {tp.done}/{tp.total}
                            </span>
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

/** Title row that opens / closes a section of the day */
function SectionHeader({
  open,
  onToggle,
  id,
  title,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  id: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={id}
        className="-ml-1 flex items-center gap-1.5 rounded-lg px-1 py-1 text-left hover:bg-sky-100"
      >
        <Icon
          name="down"
          className={`h-4 w-4 text-black/50 transition-transform duration-200 ${open ? "" : "-rotate-90"}`}
        />
        <span className="text-sm font-bold tracking-wider text-black/60 uppercase">{title}</span>
      </button>
      {children}
    </div>
  );
}
