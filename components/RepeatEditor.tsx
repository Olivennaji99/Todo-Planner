"use client";
import { useState } from "react";
import { weekday } from "@/lib/date";
import { repeatSummary } from "@/lib/plan";
import { usePlanner } from "@/lib/store";
import type { Task } from "@/lib/types";
import { RepeatFields, ruleToValue, valueToRule, type RepeatValue } from "./RepeatFields";
import { Modal } from "./ui";

/** Opens when the repeat write-up chip on a plan is tapped */
export default function RepeatEditor() {
  const { repeatTaskId, closeRepeat, data } = usePlanner();
  const task = data.tasks.find((t) => t.id === repeatTaskId);
  if (!task) return null;
  return <Form key={task.id} task={task} onClose={closeRepeat} />;
}

function Form({ task, onClose }: { task: Task; onClose: () => void }) {
  const { patchTask } = usePlanner();
  const [value, setValue] = useState<RepeatValue>(ruleToValue(task.repeat.mode, task.repeat.days, task.repeat.weekly));
  const [label, setLabel] = useState(task.repeat.label);
  const auto = repeatSummary({ ...valueToRule(value), label: "" });

  const save = () => {
    if (value.preset === "custom" && value.days.length === 0) return;
    patchTask(task.id, { repeat: { ...valueToRule(value), label: value.preset === "once" ? "" : label } });
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={`Repeat: ${task.title}`}>
      <div className="space-y-4">
        <RepeatFields value={value} onChange={setValue} anchorWeekday={weekday(task.date)} />

        {value.preset !== "once" && (
          <div>
            <label className="label" htmlFor="r-label">Repeat write-up</label>
            <textarea
              id="r-label"
              className="input min-h-20"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={auto}
            />
            <p className="mt-1 text-xs text-black/50">
              Leave empty to show “{auto}”. Tap the write-up on any plan to change it again.
            </p>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save}>
            Save repeat
          </button>
        </div>
      </div>
    </Modal>
  );
}
