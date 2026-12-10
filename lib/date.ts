export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAY_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const pad = (n: number) => String(n).padStart(2, "0");

export function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(k: string): Date {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(k: string, n: number): string {
  const d = fromKey(k);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

/** 0 = Monday … 6 = Sunday */
export function weekday(k: string): number {
  return (fromKey(k).getDay() + 6) % 7;
}

export function weekStart(k: string): string {
  return addDays(k, -weekday(k));
}

export function weekDays(ws: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(ws, i));
}

export function monthOf(k: string): string {
  return k.slice(0, 7);
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** Monday-start weeks that overlap the month */
export function weeksOfMonth(month: string): string[] {
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const weeks: string[] = [];
  for (let ws = weekStart(`${month}-01`); ws <= last; ws = addDays(ws, 7)) weeks.push(ws);
  return weeks;
}

export function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function minToHHMM(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function fmtTime(t: string | number, use24h: boolean): string {
  const min = typeof t === "number" ? ((t % 1440) + 1440) % 1440 : toMin(t);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (use24h) return `${pad(h)}:${pad(m)}`;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${suffix}`;
}

export function fmtDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function fmtDateLong(k: string): string {
  return fromKey(k).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function fmtDateShort(k: string): string {
  return fromKey(k).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function fmtMonth(month: string): string {
  return fromKey(`${month}-01`).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function fmtWeekRange(ws: string): string {
  return `${fmtDateShort(ws)} – ${fmtDateShort(addDays(ws, 6))}`;
}
