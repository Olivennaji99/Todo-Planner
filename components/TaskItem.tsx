"use client";
import { fmtDuration, fmtTime } from "@/lib/date";
import { isRepeating, repeatLabel, span } from "@/lib/plan";
import { usePlanner } from "@/lib/store";
import type { Task } from "@/lib/types";
import { useFold } from "@/lib/fold";
import { Checkbox, FoldButton, Icon } from "./ui";

export default function TaskItem({ task, date }: { task: Task; date: string }) {
  const { data, toggleDone, openEditor, openRepeat } = usePlanner();
  const done = task.completed.includes(date);
  const target = task.targetId ? data.targets.find((t) => t.id === task.targetId) : undefined;
  const { s, e } = span(task);
  const use24h = data.settings.use24h;
  const edited = !!task.overrides[date];
  const [open, toggle] = useFold(`plan:${task.id}`);

  return (
    <li className={`card flex gap-3 p-3 ${done ? "opacity-60" : ""}`}>
      <Checkbox checked={done} onChange={() => toggleDone(task.id, date)} label={`Mark ${task.title} done`} />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => openEditor({ taskId: task.id, date, scope: "day" })}
          className="block w-full text-left"
          title="Tap to edit"
        >
          <p className={`font-bold break-words text-black ${done ? "line-through" : ""}`}>{task.title}</p>
          {open && task.notes && (
            <p className="mt-0.5 line-clamp-2 text-sm whitespace-pre-line text-black/70">{task.notes}</p>
          )}
          {!open && (
            <p className="text-xs text-black/50">
              {fmtTime(task.start, use24h)} – {fmtTime(task.end, use24h)}
            </p>
          )}
        </button>
        {open && (
        <div id={`plan-${task.id}`} className="mt-2 flex flex-wrap gap-1.5">
          <span className="chip bg-sky-50 text-black">
            <Icon name="clock" className="h-3.5 w-3.5" />
            {fmtTime(task.start, use24h)} – {fmtTime(task.end, use24h)} · {fmtDuration(e - s)}
          </span>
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
          {target && (
            <span className="chip bg-ink text-on-ink">
              <Icon name="target" className="h-3.5 w-3.5" />
              {target.title}
            </span>
          )}
          {edited && <span className="chip bg-sky-100 text-black">edited for today</span>}
        </div>
        )}
      </div>
      <FoldButton open={open} onToggle={toggle} label={`details of ${task.title}`} controls={`plan-${task.id}`} className="-mt-1 -mr-1" />
    </li>
  );
}
