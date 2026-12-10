import { addDays, toMin } from "./date";
import { breakSegments, span, tasksForDate } from "./plan";
import type { Task } from "./types";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

function stamp(date: string, min: number): string {
  const day = addDays(date, Math.floor(min / 1440));
  const m = min % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  return `${day.replace(/-/g, "")}T${hh}${mm}00`;
}

function alarm(trigger: string, text: string): string[] {
  return ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(text)}`, trigger, "END:VALARM"];
}

/** Calendar file with alarms — phone calendars ring these even when the app is closed */
export function buildICS(tasks: Task[], dates: string[]): string {
  const now = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SkyPlan//Planner//EN", "CALSCALE:GREGORIAN"];
  for (const date of dates) {
    for (const t of tasksForDate(tasks, date)) {
      const { s, e } = span(t);
      lines.push(
        "BEGIN:VEVENT",
        `UID:${t.id}-${date}@skyplan`,
        `DTSTAMP:${now}`,
        `DTSTART:${stamp(date, s)}`,
        `DTEND:${stamp(date, e)}`,
        `SUMMARY:${esc(t.title)}`,
      );
      if (t.notes) lines.push(`DESCRIPTION:${esc(t.notes)}`);
      if (t.remindBefore > 0) lines.push(...alarm(`TRIGGER:-PT${t.remindBefore}M`, `Coming up: ${t.title}`));
      lines.push(...alarm("TRIGGER:PT0M", `Start: ${t.title}`));
      for (const b of breakSegments(t)) {
        lines.push(...alarm(`TRIGGER:PT${b.from - toMin(t.start)}M`, `Break time — ${t.title}`));
      }
      lines.push(...alarm("TRIGGER;RELATED=END:PT0M", `Finish: ${t.title}`));
      lines.push("END:VEVENT");
    }
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
