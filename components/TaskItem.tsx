"use client";
import { useState } from "react";
import { fmtDuration, fmtTime } from "@/lib/date";
import { useFold } from "@/lib/fold";
import { isRepeating, repeatLabel, span } from "@/lib/plan";
import { targetProgress } from "@/lib/progress";
import { usePlanner } from "@/lib/store";
import type { Task } from "@/lib/types";
import { FoldButton, Icon } from "./ui";

/** Big round tick for a daily plan */
export function DoneTick({ done, onToggle, label }: { done: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onToggle}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 ${
        done ? "border-sky-500 bg-sky-500 text-white" : "border-sky-300 bg-surface hover:border-sky-500 hover:bg-sky-50"
      }`}
    >
      {done && <Icon name="check" className="h-4 w-4" />}
    </button>
  );
}

/** A plan's write-up, editable in place. Repeating plans can save it for this day only or every day. */
export function WriteUp({ task, date, compact = false }: { task: Task; date: string; compact?: boolean }) {
  const { data, setNotes } = usePlanner();
  const base = data.tasks.find((t) => t.id === task.id) ?? task;
  const repeating = isRepeating(base);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(task.notes);
  const [scope, setScope] = useState<"day" | "all">("day");

  if (!editing) {
    return task.notes ? (
      <button
        type="button"
        onClick={() => {
          setText(task.notes);
          setEditing(true);
        }}
        className={`group mt-1 block w-full rounded-lg text-left text-sm whitespace-pre-line text-black/70 hover:bg-sky-50 ${
          compact ? "line-clamp-2" : ""
        }`}
        title="Tap to edit the write-up"
      >
        {task.notes}
        <Icon name="edit" className="ml-1 inline h-3 w-3 align-[-1px] text-sky-600 opacity-60 group-hover:opacity-100" />
      </button>
    ) : (
      <button
        type="button"
        onClick={() => {
          setText("");
          setEditing(true);
        }}
        className="mt-1 text-xs font-semibold text-sky-600 hover:underline"
      >
        + Add write-up
      </button>
    );
  }

  const save = () => {
    setNotes(task.id, date, text.trim(), repeating ? scope : "all");
    setEditing(false);
  };

  return (
    <div className="mt-2 space-y-2" onClick={(e) => e.stopPropagation()}>
      <textarea
        className="input min-h-20"
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setEditing(false);
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
        }}
        placeholder="Steps, links, what 'done' looks like…"
        aria-label={`Write-up for ${task.title}`}
      />
      {repeating && (
        <div className="flex flex-wrap gap-1 text-xs">
          {(["day", "all"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              className={`rounded-full px-2.5 py-1 font-semibold ${
                scope === s ? "bg-sky-500 text-white" : "bg-sky-50 text-black hover:bg-sky-100"
              }`}
            >
              {s === "day" ? "Only this day" : "Every day it repeats"}
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary px-3 py-1.5" onClick={save}>
          Save
        </button>
        <button type="button" className="btn btn-ghost px-3 py-1.5" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The weekly target a plan counts toward, with that target's progress */
function TargetChip({ task }: { task: Task }) {
  const { data } = usePlanner();
  const target = task.targetId ? data.targets.find((t) => t.id === task.targetId) : undefined;
  if (!target) return null;
  const tp = targetProgress(target, data.tasks);
  return (
    <span className={`chip ${tp.complete ? "bg-sky-500 text-white" : "bg-ink text-on-ink"}`} title="Counts toward this weekly target">
      <Icon name="target" className="h-3.5 w-3.5" />
      <span className="max-w-[12rem] truncate">{target.title}</span>
      <span className="opacity-75">
        · {tp.done}/{tp.total}
      </span>
      {tp.complete && <Icon name="check" className="h-3.5 w-3.5" />}
    </span>
  );
}

/** A daily plan: tick it done, edit its write-up in place, see what it counts toward */
export default function TaskItem({ task, date }: { task: Task; date: string }) {
  const { data, setTaskDone, openEditor, openRepeat } = usePlanner();
  const done = task.completed.includes(date);
  const { s, e } = span(task);
  const use24h = data.settings.use24h;
  const edited = !!data.tasks.find((t) => t.id === task.id)?.overrides[date];
  const [open, toggle] = useFold(`plan:${task.id}`);

  return (
    <li className={`card flex gap-3 p-3 transition ${done ? "bg-sky-50/60" : ""}`}>
      <DoneTick done={done} onToggle={() => setTaskDone(task.id, date, !done)} label={`Mark ${task.title} done`} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={() => openEditor({ taskId: task.id, date, scope: "day" })}
            className="min-w-0 flex-1 text-left"
            title="Tap to edit this plan"
          >
            <p className={`font-bold break-words text-black ${done ? "line-through opacity-60" : ""}`}>{task.title}</p>
            <p className="text-xs text-black/55">
              {fmtTime(task.start, use24h)} – {fmtTime(task.end, use24h)} · {fmtDuration(e - s)}
              {done && <span className="ml-1.5 font-semibold text-sky-600">· Done</span>}
            </p>
          </button>
          <FoldButton open={open} onToggle={toggle} label={`details of ${task.title}`} controls={`plan-${task.id}`} className="-mt-1 -mr-1" />
        </div>

        {open && (
          <div id={`plan-${task.id}`}>
            <WriteUp key={`${task.id}-${date}-${task.notes}`} task={task} date={date} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => openRepeat(task.id)}
                className={`chip text-left transition hover:ring-2 hover:ring-sky-300 ${
                  isRepeating(task) ? "bg-sky-500 text-white" : "bg-surface text-black ring-1 ring-sky-200"
                }`}
                title="Tap to edit repeat"
              >
                <Icon name="repeat" className="h-3.5 w-3.5" />
                {repeatLabel(task.repeat)}
              </button>
              {task.focusMinutes > 0 && (
                <span className="chip bg-surface text-black ring-1 ring-sky-200">
                  <Icon name="coffee" className="h-3.5 w-3.5" />
                  {task.focusMinutes}/{task.breakMinutes}
                </span>
              )}
              <TargetChip task={task} />
              {edited && <span className="chip bg-sky-100 text-black">changed for this day</span>}
            </div>
          </div>
        )}
      </div>
    </li>
  );
}

/** Compact checklist row (Week page and target lists) */
export function PlanRow({ task, date, showTarget = true }: { task: Task; date: string; showTarget?: boolean }) {
  const { data, setTaskDone, openEditor } = usePlanner();
  const done = task.completed.includes(date);
  const use24h = data.settings.use24h;
  const [open, setOpen] = useState(false);
  const target = showTarget && task.targetId ? data.targets.find((t) => t.id === task.targetId) : undefined;

  return (
    <li className={`rounded-xl px-2.5 py-2 transition ${done ? "bg-sky-50/70" : "bg-surface ring-1 ring-sky-100"}`}>
      <div className="flex items-start gap-2.5">
        <DoneTick done={done} onToggle={() => setTaskDone(task.id, date, !done)} label={`Mark ${task.title} done`} />
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <p className={`text-sm font-semibold break-words text-black ${done ? "line-through opacity-60" : ""}`}>
            {task.title}
          </p>
          <p className="text-xs text-black/55">
            {fmtTime(task.start, use24h)}
            {isRepeating(task) && " · ↻"}
            {target && (
              <>
                {" · "}
                <Icon name="target" className="inline h-3 w-3 align-[-1px]" /> {target.title}
              </>
            )}
            {!open && task.notes && <span className="text-black/40"> · write-up</span>}
          </p>
        </button>
        <button
          type="button"
          className="btn btn-ghost h-7 w-7 shrink-0 p-0"
          onClick={() => openEditor({ taskId: task.id, date, scope: "day" })}
          aria-label={`Edit ${task.title}`}
          title="Edit plan"
        >
          <Icon name="edit" className="h-3.5 w-3.5" />
        </button>
      </div>
      {open && (
        <div className="pl-9">
          <WriteUp key={`${task.id}-${date}-${task.notes}`} task={task} date={date} compact />
        </div>
      )}
    </li>
  );
}

