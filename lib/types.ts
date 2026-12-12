export type RepeatRule = {
  /** "once" = only on task.date, "days" = on the chosen weekdays */
  mode: "once" | "days";
  /** 0 = Monday … 6 = Sunday */
  days: number[];
  /** true = keep repeating every week from the anchor week onward */
  weekly: boolean;
  /** Editable write-up shown on the repeat chip (empty = auto summary) */
  label: string;
};

export type Override = {
  title?: string;
  notes?: string;
  start?: string;
  end?: string;
  skip?: boolean;
};

export type Task = {
  id: string;
  title: string;
  notes: string;
  /** Anchor date YYYY-MM-DD (the day, or the first week, of the plan) */
  date: string;
  start: string; // HH:MM
  end: string; // HH:MM (may be earlier than start = runs past midnight)
  repeat: RepeatRule;
  targetId: string | null;
  focusMinutes: number; // 0 = no scheduled breaks
  breakMinutes: number;
  remindBefore: number; // minutes before start
  alarm: boolean; // ring an alarm sound (not just a chime)
  /** alarm sound for this plan ("" = the default alarm sound from Settings) */
  sound?: string;
  overrides: Record<string, Override>;
  completed: string[];
  createdAt: number;
};

export type Goal = {
  id: string;
  month: string; // YYYY-MM
  title: string;
  description: string;
  done: boolean;
  createdAt: number;
};

export type WeeklyTarget = {
  id: string;
  goalId: string;
  weekStart: string; // Monday YYYY-MM-DD
  title: string;
  notes: string;
  done: boolean;
  createdAt: number;
};

export type Settings = {
  use24h: boolean;
  sound: boolean;
  /** sound that rings for alarms (start / back to focus / finish) */
  alarmSound: string;
  /** sound for short alerts (reminders, breaks, plans without an alarm) */
  alertSound: string;
  /** HH:MM when unfinished plans are added to the notification box */
  eveningTime: string;
};

/** A page in the notepad */
export type NotePage = {
  id: string;
  title: string;
  /** what's written on it, as HTML from the editor */
  content: string;
  createdAt: number;
  updatedAt: number;
};

export type Data = {
  goals: Goal[];
  targets: WeeklyTarget[];
  tasks: Task[];
  settings: Settings;
  /** notifications (missed plans) marked as read: "taskId|date" */
  read: string[];
  notes: NotePage[];
};

export type EventKind = "remind" | "start" | "break" | "resume" | "finish" | "evening";

export type PlanEvent = {
  key: string;
  at: Date;
  kind: EventKind;
  title: string;
  body: string;
  taskId: string;
  date: string;
};
