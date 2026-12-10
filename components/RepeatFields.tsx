"use client";
import { DAY_SHORT } from "@/lib/date";

export type RepeatValue = { preset: "once" | "all" | "custom"; days: number[]; weekly: boolean };

export function RepeatFields({
  value,
  onChange,
  anchorWeekday,
  disabled,
}: {
  value: RepeatValue;
  onChange: (v: RepeatValue) => void;
  anchorWeekday: number;
  disabled?: boolean;
}) {
  const options: { id: RepeatValue["preset"]; label: string }[] = [
    { id: "once", label: "Only this day" },
    { id: "all", label: "Every day this week" },
    { id: "custom", label: "Specific days" },
  ];

  return (
    <fieldset disabled={disabled} className="space-y-3 disabled:opacity-50">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-sky-50 p-1">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() =>
              onChange({
                ...value,
                preset: o.id,
                days: o.id === "custom" ? (value.days.length ? value.days : [anchorWeekday]) : value.days,
              })
            }
            className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${
              value.preset === o.id ? "bg-sky-500 text-white shadow-sm" : "text-black hover:bg-sky-100"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>

      {value.preset === "custom" && (
        <div className="flex flex-wrap gap-1.5">
          {DAY_SHORT.map((d, i) => {
            const on = value.days.includes(i);
            return (
              <button
                key={d}
                type="button"
                onClick={() =>
                  onChange({
                    ...value,
                    days: on ? value.days.filter((x) => x !== i) : [...value.days, i].sort(),
                  })
                }
                className={`h-10 w-11 rounded-xl text-xs font-bold transition ${
                  on ? "bg-sky-500 text-white" : "bg-surface text-black ring-1 ring-sky-200 hover:bg-sky-50"
                }`}
              >
                {d}
              </button>
            );
          })}
        </div>
      )}

      {value.preset !== "once" && (
        <label className="flex items-center gap-2 text-sm text-black">
          <input
            type="checkbox"
            className="h-4 w-4 accent-sky-500"
            checked={value.weekly}
            onChange={(e) => onChange({ ...value, weekly: e.target.checked })}
          />
          Keep repeating every week
        </label>
      )}
    </fieldset>
  );
}

export function ruleToValue(mode: "once" | "days", days: number[], weekly: boolean): RepeatValue {
  if (mode === "once") return { preset: "once", days: [], weekly };
  if (days.length === 7) return { preset: "all", days, weekly };
  return { preset: "custom", days, weekly };
}

export function valueToRule(v: RepeatValue): { mode: "once" | "days"; days: number[]; weekly: boolean } {
  if (v.preset === "once") return { mode: "once", days: [], weekly: false };
  if (v.preset === "all") return { mode: "days", days: [0, 1, 2, 3, 4, 5, 6], weekly: v.weekly };
  return { mode: "days", days: [...v.days].sort(), weekly: v.weekly };
}
