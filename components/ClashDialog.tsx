"use client";
import type { Clash } from "@/lib/clash";
import { fmtDateLong, fmtTime } from "@/lib/date";
import { Icon, Modal } from "./ui";

/** Pops up when a plan is saved at a time another plan already uses */
export default function ClashDialog({
  clashes,
  use24h,
  onChangeTime,
  onContinue,
}: {
  clashes: Clash[];
  use24h: boolean;
  onChangeTime: () => void;
  onContinue: () => void;
}) {
  const shown = clashes.slice(0, 4);
  return (
    <Modal open onClose={onChangeTime} title="This time is already taken">
      <p className="mb-3 text-sm text-black/70">
        {clashes.length === 1 ? "You already have a plan at this time:" : `You already have ${clashes.length} plans at this time:`}
      </p>
      <ul className="space-y-2">
        {shown.map(({ task, date }) => (
          <li key={task.id} className="flex items-start gap-3 rounded-xl bg-sky-50 p-3">
            <Icon name="clock" className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
            <div className="min-w-0">
              <p className="font-bold break-words text-black">{task.title}</p>
              <p className="text-sm text-black/70">
                {fmtTime(task.start, use24h)} – {fmtTime(task.end, use24h)}
              </p>
              <p className="text-xs text-black/60">{fmtDateLong(date)}</p>
            </div>
          </li>
        ))}
      </ul>
      {clashes.length > shown.length && <p className="mt-2 text-xs text-black/60">and {clashes.length - shown.length} more</p>}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn btn-soft" onClick={onContinue}>
          Continue anyway
        </button>
        <button type="button" className="btn btn-primary" autoFocus onClick={onChangeTime}>
          Change the time
        </button>
      </div>
    </Modal>
  );
}
