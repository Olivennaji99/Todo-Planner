"use client";
import { useMemo, useRef, useState } from "react";
import { findClashes, type Clash } from "@/lib/clash";
import { fmtDateLong, fmtTime, fmtWeekRange, weekday, weekStart } from "@/lib/date";
import { defaultTask, instance, isRepeating, repeatSummary } from "@/lib/plan";
import { usePlanner, type EditorRequest } from "@/lib/store";
import type { Task } from "@/lib/types";
import ClashDialog from "./ClashDialog";
import { RepeatFields, ruleToValue, valueToRule, type RepeatValue } from "./RepeatFields";
import { SoundSelect } from "./SoundPicker";
import { Modal } from "./ui";

const FOCUS_PRESETS = [
  { label: "No breaks", focus: 0, brk: 0 },
  { label: "25 / 5", focus: 25, brk: 5 },
  { label: "50 / 10", focus: 50, brk: 10 },
  { label: "90 / 15", focus: 90, brk: 15 },
];

export default function TaskEditor() {
  const { editor, closeEditor } = usePlanner();
  if (!editor) return null;
  return <EditorForm key={editor.nonce} req={editor} onClose={closeEditor} />;
}

function EditorForm({ req, onClose }: { req: EditorRequest; onClose: () => void }) {
  const { data, today, saveTask, deleteTask, setOverride } = usePlanner();
  const existing = req.taskId ? data.tasks.find((t) => t.id === req.taskId) : undefined;
  const base: Task = existing ?? defaultTask(req.date, req.start, req.targetId ?? null);
  const repeating = existing ? isRepeating(existing) : false;

  const [scope, setScope] = useState<"all" | "day">(repeating ? (req.scope ?? "day") : "all");
  const shown = existing && scope === "day" ? instance(existing, req.date) : base;

  const [title, setTitle] = useState(shown.title);
  const [notes, setNotes] = useState(shown.notes);
  const [date, setDate] = useState(base.date);
  const [start, setStart] = useState(shown.start);
  const [end, setEnd] = useState(shown.end);
  const [targetId, setTargetId] = useState<string>(base.targetId ?? "");
  const [repeat, setRepeat] = useState<RepeatValue>(
    ruleToValue(base.repeat.mode, base.repeat.days, base.repeat.weekly),
  );
  const [label, setLabel] = useState(base.repeat.label);
  const [focus, setFocus] = useState(base.focusMinutes);
  const [brk, setBrk] = useState(base.breakMinutes);
  const [remindBefore, setRemindBefore] = useState(base.remindBefore);
  const [alarm, setAlarm] = useState(base.alarm);
  const [sound, setSound] = useState(base.sound ?? "");
  const [error, setError] = useState("");
  const [clash, setClash] = useState<Clash[] | null>(null); // the "time already taken" popup
  const startInput = useRef<HTMLInputElement>(null);

  const switchScope = (s: "all" | "day") => {
    if (!existing) return;
    const src = s === "day" ? instance(existing, req.date) : existing;
    setTitle(src.title);
    setNotes(src.notes);
    setStart(src.start);
    setEnd(src.end);
    setScope(s);
  };

  const ws = weekStart(date);
  const targets = useMemo(() => data.targets.filter((t) => t.weekStart === ws), [data.targets, ws]);
  const goalTitle = (id: string) => data.goals.find((g) => g.id === id)?.title ?? "Goal";
  const dayOnly = scope === "day" && repeating;

  /** The plan with the times, date and repeat that are on screen now */
  const planned: Task =
    dayOnly && existing
      ? { ...existing, overrides: { ...existing.overrides, [req.date]: { ...existing.overrides[req.date], start, end } } }
      : { ...base, date, start, end, repeat: { ...valueToRule(repeat), label: "" } };
  // editing only the title or write-up of a plan that already overlaps shouldn't ask again
  const when = (t: Task) => JSON.stringify([t.date, t.start, t.end, t.repeat.mode, t.repeat.days, t.repeat.weekly]);
  const timeChanged = !existing || (dayOnly ? start !== shown.start || end !== shown.end : when(planned) !== when(existing));
  const clashes =
    timeChanged && start && end && start !== end
      ? findClashes(data.tasks, planned, today, dayOnly ? req.date : undefined)
      : [];

  const save = (anyway = false) => {
    if (!title.trim()) return setError("Give this plan a title.");
    if (!start || !end) return setError("Choose a start and a finish time.");
    if (start === end) return setError("Start and finish times can't be the same.");
    if (repeat.preset === "custom" && repeat.days.length === 0) return setError("Pick at least one day.");
    if (focus < 0 || brk < 0) return setError("Focus and break minutes can't be negative.");
    setError("");
    if (!anyway && clashes.length) return setClash(clashes);

    if (dayOnly && existing) {
      setOverride(existing.id, req.date, { title: title.trim(), notes, start, end });
    } else {
      saveTask({
        ...base,
        title: title.trim(),
        notes,
        date,
        start,
        end,
        targetId: targetId || null,
        repeat: { ...valueToRule(repeat), label: repeat.preset === "once" ? "" : label },
        focusMinutes: brk > 0 ? focus : 0,
        breakMinutes: focus > 0 ? brk : 0,
        remindBefore,
        alarm,
        sound,
      });
    }
    onClose();
  };

  const changeTime = () => {
    setClash(null);
    // once the popup has gone: back to the start time
    setTimeout(() => {
      startInput.current?.focus();
      startInput.current?.scrollIntoView({ block: "center" });
    }, 0);
  };

  return (
    <>
    <Modal open onClose={() => !clash && onClose()} title={existing ? "Edit plan" : "New plan"}>
      <div className="space-y-4">
        {repeating && (
          <div>
            <span className="label">Apply changes to</span>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-sky-50 p-1">
              {(["day", "all"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => switchScope(s)}
                  className={`rounded-lg px-2 py-2 text-xs font-semibold ${
                    scope === s ? "bg-sky-500 text-white" : "text-black hover:bg-sky-100"
                  }`}
                >
                  {s === "day" ? `Only ${fmtDateLong(req.date).split(",")[0]}` : "All repeated days"}
                </button>
              ))}
            </div>
            {dayOnly && (
              <p className="mt-1.5 text-xs text-black/60">
                Editing just this day&apos;s write-up and time. Other days keep the original.
              </p>
            )}
          </div>
        )}

        <div>
          <label className="label" htmlFor="t-title">What will you do?</label>
          <input
            id="t-title"
            className="input"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Write chapter 2, Gym, Team meeting"
          />
        </div>

        <div>
          <label className="label" htmlFor="t-notes">Write-up / details</label>
          <textarea
            id="t-notes"
            className="input min-h-20"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Steps, links, what 'done' looks like…"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="t-start">Start</label>
            <input ref={startInput} id="t-start" type="time" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="t-end">Finish</label>
            <input id="t-end" type="time" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        {end < start && end !== "" && (
          <p className="-mt-2 text-xs text-black/60">Finishes after midnight (next day).</p>
        )}
        {clashes.length > 0 && (
          <p className="-mt-2 text-xs font-semibold break-words text-sky-600" role="status">
            Already taken by {clashes[0].task.title} ({fmtTime(clashes[0].task.start, data.settings.use24h)} –{" "}
            {fmtTime(clashes[0].task.end, data.settings.use24h)})
            {clashes.length > 1 && ` and ${clashes.length - 1} more`}
          </p>
        )}

        {!dayOnly && (
          <>
            <div>
              <label className="label" htmlFor="t-date">{repeat.preset === "once" ? "Date" : "Starting week of"}</label>
              <input
                id="t-date"
                type="date"
                className="input"
                value={date}
                onChange={(e) => e.target.value && setDate(e.target.value)}
              />
            </div>

            <div>
              <span className="label">Repeat</span>
              <RepeatFields value={repeat} onChange={setRepeat} anchorWeekday={weekday(date)} />
              {repeat.preset !== "once" && (
                <div className="mt-3">
                  <label className="label" htmlFor="t-rlabel">Repeat write-up (optional)</label>
                  <input
                    id="t-rlabel"
                    className="input"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder={repeatSummary({ ...valueToRule(repeat), label: "" })}
                  />
                </div>
              )}
            </div>

            <div>
              <span className="label">Focus blocks &amp; breaks</span>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {FOCUS_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setFocus(p.focus);
                      setBrk(p.brk);
                    }}
                    className={`chip ${
                      focus === p.focus && brk === p.brk ? "bg-sky-500 text-white" : "bg-sky-50 text-black ring-1 ring-sky-200"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-black/70">
                  Focus for (min)
                  <input
                    type="number"
                    min={0}
                    className="input mt-1"
                    value={focus}
                    onChange={(e) => setFocus(Number(e.target.value))}
                  />
                </label>
                <label className="text-xs text-black/70">
                  Then break for (min)
                  <input
                    type="number"
                    min={0}
                    className="input mt-1"
                    value={brk}
                    onChange={(e) => setBrk(Number(e.target.value))}
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="t-remind">Remind me</label>
                <select
                  id="t-remind"
                  className="input"
                  value={remindBefore}
                  onChange={(e) => setRemindBefore(Number(e.target.value))}
                >
                  <option value={0}>At start only</option>
                  {[5, 10, 15, 30, 60].map((m) => (
                    <option key={m} value={m}>
                      {m} min before
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <span className="label">Alarm sound</span>
                <label className="flex h-[38px] items-center gap-2 text-sm text-black">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-sky-500"
                    checked={alarm}
                    onChange={(e) => setAlarm(e.target.checked)}
                  />
                  Ring until I stop it
                </label>
              </div>
            </div>

            {alarm && (
              <div>
                <label className="label" htmlFor="t-sound">Alarm tone for this plan</label>
                <SoundSelect id="t-sound" value={sound} onChange={setSound} defaultLabel="My default alarm (Settings)" />
              </div>
            )}

            <div>
              <label className="label" htmlFor="t-target">Counts toward weekly target</label>
              <select id="t-target" className="input" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                <option value="">— None —</option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {goalTitle(t.goalId)} → {t.title}
                  </option>
                ))}
              </select>
              {targets.length === 0 && (
                <p className="mt-1 text-xs text-black/50">No weekly targets for {fmtWeekRange(ws)} yet.</p>
              )}
            </div>
          </>
        )}

        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex gap-2">
            {existing && repeating && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setOverride(existing.id, req.date, { skip: true });
                  onClose();
                }}
              >
                Skip this day
              </button>
            )}
            {existing && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  if (confirm(repeating ? "Delete this plan from all days?" : "Delete this plan?")) {
                    deleteTask(existing.id);
                    onClose();
                  }
                }}
              >
                {repeating ? "Delete all" : "Delete"}
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => save()}>
              Save plan
            </button>
          </div>
        </div>
      </div>
    </Modal>
    {clash && (
      <ClashDialog
        clashes={clash}
        use24h={data.settings.use24h}
        onChangeTime={changeTime}
        onContinue={() => save(true)}
      />
    )}
    </>
  );
}
