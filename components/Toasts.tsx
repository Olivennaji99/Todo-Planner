"use client";
import { toast, Toaster } from "sonner";
import { arrivalTime, logAlert, readAlerts } from "@/lib/alert-log";
import { stopAlarm } from "@/lib/alerts";
import { ackPush } from "@/lib/push";
import { useTheme } from "@/lib/theme";
import type { EventKind } from "@/lib/types";
import { Icon } from "./ui";

/** Where toasts appear: under the top bar, clear of the bell and the bottom tabs */
export default function Toasts() {
  const [theme] = useTheme();
  return (
    <Toaster
      theme={theme}
      position="top-right"
      expand
      visibleToasts={4}
      offset={{ top: "4.75rem", right: "1rem" }}
      mobileOffset={{ top: "calc(4.25rem + env(safe-area-inset-top))", left: "0.75rem", right: "0.75rem" }}
      style={{ "--width": "24rem" } as React.CSSProperties}
      containerAriaLabel="Alerts"
    />
  );
}

const KIND_STYLE: Record<EventKind, { label: string; cls: string }> = {
  remind: { label: "Reminder", cls: "bg-sky-100 text-black" },
  start: { label: "Start now", cls: "bg-sky-500 text-white" },
  break: { label: "Break", cls: "bg-surface text-black ring-1 ring-sky-300" },
  resume: { label: "Back to focus", cls: "bg-sky-500 text-white" },
  finish: { label: "Finish", cls: "bg-ink text-on-ink" },
  evening: { label: "Not finished", cls: "bg-sky-100 text-black" },
};

const open = new Set<string>(); // alerts on screen now

/** An alert was answered or swiped away; the sound stops with the last one */
function closed(key: string) {
  if (!open.delete(key)) return;
  void ackPush(key); // stop the closed-app repeats of this alarm too
  void clearSystemNotification(key);
  void readAlerts((e) => e.tag === key);
  if (!open.size) stopAlarm();
}

/** Takes an alert out of the phone's or computer's own notification list */
export async function clearSystemNotification(tag: string) {
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  (await reg?.getNotifications({ tag }).catch(() => []))?.forEach((n) => n.close());
}

/** A plan's reminder or alarm. Stays until it's answered. */
export function showAlert(alert: {
  key: string;
  kind: EventKind;
  title: string;
  body: string;
  /** when it was meant to ring (ms) */
  due: number;
  use24h: boolean;
  /** an extra button, e.g. "Mark done" */
  action?: { label: string; run: () => void };
}) {
  const { key, kind, title, body, due, use24h, action } = alert;
  const at = Math.max(Date.now(), due);
  const style = KIND_STYLE[kind];
  const close = () => {
    closed(key);
    toast.dismiss(key);
  };
  open.add(key);
  // the evening list has its own unread marks, so it isn't counted twice
  void logAlert({ id: key, tag: key, title, body, at, due, read: kind === "evening" });
  toast.custom(
    () => (
      <div className="card w-full p-4 shadow-xl ring-2 ring-sky-400" role="alert">
        <div className="flex items-start gap-3">
          <span className={`chip shrink-0 ${style.cls}`}>
            <Icon name={kind === "break" ? "coffee" : "bell"} className="h-3.5 w-3.5" />
            {style.label}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold break-words text-black">{title}</p>
            <p className="text-sm break-words text-black/70">{body}</p>
            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-black/60">
              <Icon name="clock" className="h-3.5 w-3.5" /> {arrivalTime(at, due, use24h)}
            </p>
          </div>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          {action && (
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => {
                action.run();
                close();
              }}
            >
              {action.label}
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={close}>
            {kind === "remind" || kind === "evening" ? "OK" : "Stop alarm"}
          </button>
        </div>
      </div>
    ),
    { id: key, duration: Infinity, onDismiss: () => closed(key) },
  );
}
