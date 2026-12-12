"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { arrivalDay, arrivalTime, readAlerts, useAlertLog, type AlertEntry } from "@/lib/alert-log";
import { fmtTime, fromKey } from "@/lib/date";
import { missedPlans, type Missed } from "@/lib/missed";
import { useNow, usePlanner } from "@/lib/store";
import { Icon } from "./ui";

const PER_PAGE = 5;
/** Sent by the evening alert, and by the service worker when a phone notification is tapped */
export const OPEN_NOTIFICATIONS = "skyplan-open-notifications";

const dayLabel = (date: string) =>
  fromKey(date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

type Tab = "alarms" | "missed";

/** Top bar: a bell with the alarms that came in and the plans that weren't finished */
export default function NotificationBox() {
  const { data, loaded, markRead } = usePlanner();
  const now = useNow();
  const alarms = useAlertLog();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("alarms");
  const [right, setRight] = useState(0);
  const button = useRef<HTMLButtonElement>(null);

  const evening = data.settings.eveningTime;
  const minute = now ? Math.floor(now.getTime() / 60_000) : 0;
  const items = useMemo(
    () => (loaded && minute ? missedPlans(data.tasks, minute * 60_000, evening) : []),
    [data.tasks, loaded, minute, evening],
  );
  const read = useMemo(() => new Set(data.read), [data.read]);
  const unreadAlarms = alarms.filter((e) => !e.read).length;
  const unreadMissed = items.filter((m) => !read.has(m.key)).length;
  const unread = unreadAlarms + unreadMissed;

  const show = useCallback(() => {
    const box = button.current?.getBoundingClientRect();
    // on computers, line the box up with the bell
    if (box) setRight(Math.max(8, document.documentElement.clientWidth - box.right));
    setOpen(true);
  }, []);
  const showMissed = useCallback(() => {
    setTab("missed");
    show();
  }, [show]);
  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);

  useEffect(() => {
    const fromWorker = (e: MessageEvent) => e.data?.type === OPEN_NOTIFICATIONS && showMissed();
    window.addEventListener(OPEN_NOTIFICATIONS, showMissed);
    navigator.serviceWorker?.addEventListener("message", fromWorker);
    // the evening notification was tapped while the app was closed
    if (new URLSearchParams(location.search).has("notifications")) {
      history.replaceState(history.state, "", location.pathname);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      showMissed();
    }
    return () => {
      window.removeEventListener(OPEN_NOTIFICATIONS, showMissed);
      navigator.serviceWorker?.removeEventListener("message", fromWorker);
    };
  }, [showMissed]);

  const ring = () => {
    if (open) return close();
    // start on the list that has something new
    setTab(unreadMissed && !unreadAlarms ? "missed" : "alarms");
    show();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={ring}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        title="Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-white/15"
      >
        <Icon name="bell" className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute top-0 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#dc2626] px-1 text-[10px] leading-none font-bold text-[#fff]">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <Panel
          tab={tab}
          setTab={setTab}
          alarms={alarms}
          now={now?.getTime() ?? 0}
          items={items}
          read={read}
          right={right}
          evening={evening}
          use24h={data.settings.use24h}
          onRead={markRead}
          onClose={close}
        />
      )}
    </>
  );
}

function Panel({
  tab,
  setTab,
  alarms,
  now,
  items,
  read,
  right,
  evening,
  use24h,
  onRead,
  onClose,
}: {
  tab: Tab;
  setTab: (t: Tab) => void;
  alarms: AlertEntry[];
  now: number;
  items: Missed[];
  read: Set<string>;
  right: number;
  evening: string;
  use24h: boolean;
  onRead: (keys: string[]) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const { setTaskDone, setSelectedDate } = usePlanner();
  const [wanted, setPage] = useState(0);
  const panel = useRef<HTMLDivElement>(null);

  const total = tab === "alarms" ? alarms.length : items.length;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(wanted, pages - 1); // ticking plans done can empty the last page
  const onPage = <T,>(list: T[]) => list.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
  const unreadMissed = items.filter((m) => !read.has(m.key));
  const unreadAlarms = alarms.filter((e) => !e.read).length;
  const unread = tab === "alarms" ? unreadAlarms : unreadMissed.length;

  useEffect(() => {
    panel.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const view = (m: Missed) => {
    onRead([m.key]);
    setSelectedDate(m.date);
    router.push("/");
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-label="Notifications"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        style={{ "--box-right": `${right}px` } as CSSProperties}
        className="absolute inset-x-2 top-[calc(3.75rem+env(safe-area-inset-top))] flex max-h-[calc(100dvh-5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col overflow-hidden rounded-2xl bg-surface shadow-2xl ring-1 ring-sky-200 outline-none sm:right-(--box-right) sm:left-auto sm:w-96"
      >
        <div className="flex items-center justify-between gap-2 border-b border-sky-100 px-4 py-3">
          <div>
            <h2 className="font-extrabold text-black">Notifications</h2>
            <p className="text-xs text-black/60">
              {unread ? `${unread} unread` : total ? "All read" : "Nothing new"}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {unread > 0 && (
              <button
                type="button"
                className="btn btn-ghost px-2.5 py-1.5 text-xs"
                onClick={() => (tab === "alarms" ? void readAlerts(() => true) : onRead(unreadMissed.map((m) => m.key)))}
              >
                Mark all as read
              </button>
            )}
            <button type="button" className="btn btn-ghost px-2.5" onClick={onClose} aria-label="Close notifications">
              <Icon name="x" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 border-b border-sky-100 p-1.5" role="tablist" aria-label="Kinds of notification">
          {(
            [
              ["alarms", "Alarms", unreadAlarms],
              ["missed", "Not finished", unreadMissed.length],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => {
                setTab(id);
                setPage(0);
              }}
              className={`rounded-xl px-2 py-1.5 text-sm font-semibold transition ${
                tab === id ? "bg-sky-500 text-white" : "text-black hover:bg-sky-100"
              }`}
            >
              {label}
              {count > 0 && ` (${count})`}
            </button>
          ))}
        </div>

        {tab === "alarms" && alarms.length === 0 && (
          <p className="px-6 py-10 text-center text-sm text-black/60">
            No alarms yet. Every reminder and alarm that reaches this device is listed here with the time it came in.
          </p>
        )}
        {tab === "alarms" && alarms.length > 0 && (
          <ul className="min-h-0 flex-1 divide-y divide-sky-100 overflow-y-auto">
            {onPage(alarms).map((e) => (
              <li key={e.id} className={`flex items-start gap-2.5 px-4 py-3 ${e.read ? "" : "bg-sky-50"}`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${e.read ? "" : "bg-sky-500"}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm break-words text-black ${e.read ? "" : "font-bold"}`}>
                    {e.title}
                    {!e.read && <span className="sr-only"> (unread)</span>}
                  </p>
                  <p className="text-xs break-words text-black/60">{e.body}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-black/70">
                    <Icon name="clock" className="h-3.5 w-3.5 shrink-0" />
                    {arrivalDay(e.at, now)}, {arrivalTime(e.at, e.due, use24h)}
                  </p>
                </div>
                {!e.read && (
                  <button
                    type="button"
                    className="btn btn-ghost shrink-0 px-2 py-1 text-xs"
                    onClick={() => void readAlerts((x) => x.id === e.id)}
                  >
                    Mark as read
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {tab === "missed" && (items.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-black/60">
            No missed plans. Every evening at {fmtTime(evening, use24h)}, plans you didn&apos;t finish show up here.
          </p>
        ) : (
          <ul className="min-h-0 flex-1 divide-y divide-sky-100 overflow-y-auto">
            {onPage(items).map((m) => {
              const isNew = !read.has(m.key);
              return (
                <li key={m.key} className={`px-4 py-3 ${isNew ? "bg-sky-50" : ""}`}>
                  <button
                    type="button"
                    className="flex w-full items-start gap-2.5 text-left"
                    onClick={() => view(m)}
                    title="Open this day"
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${isNew ? "bg-sky-500" : ""}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className={`block text-sm break-words text-black ${isNew ? "font-bold" : ""}`}>
                        {m.task.title}
                        {isNew && <span className="sr-only"> (unread)</span>}
                      </span>
                      <span className="block text-xs text-black/60">
                        Not finished · {dayLabel(m.date)}, {fmtTime(m.task.start, use24h)} – {fmtTime(m.task.end, use24h)}
                      </span>
                      <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-black/70">
                        <Icon name="clock" className="h-3.5 w-3.5 shrink-0" />
                        {arrivalDay(m.noted, now)}, {arrivalTime(m.noted, m.noted, use24h)}
                      </span>
                    </span>
                  </button>
                  <div className="mt-2 flex gap-1.5 pl-4.5">
                    <button
                      type="button"
                      className="btn btn-soft px-2.5 py-1 text-xs"
                      onClick={() => setTaskDone(m.task.id, m.date, true)}
                    >
                      <Icon name="check" className="h-3.5 w-3.5" /> I did this
                    </button>
                    {isNew && (
                      <button type="button" className="btn btn-ghost px-2.5 py-1 text-xs" onClick={() => onRead([m.key])}>
                        Mark as read
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ))}

        {pages > 1 && (
          <nav
            className="flex items-center justify-between gap-2 border-t border-sky-100 px-3 py-2"
            aria-label="Notification pages"
          >
            <button
              type="button"
              className="btn btn-ghost px-2.5 py-1.5 text-xs disabled:opacity-40"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              <Icon name="left" className="h-3.5 w-3.5" /> Newer
            </button>
            <span className="text-xs text-black/60" aria-live="polite">
              Page {page + 1} of {pages}
            </span>
            <button
              type="button"
              className="btn btn-ghost px-2.5 py-1.5 text-xs disabled:opacity-40"
              disabled={page === pages - 1}
              onClick={() => setPage(page + 1)}
            >
              Older <Icon name="right" className="h-3.5 w-3.5" />
            </button>
          </nav>
        )}
      </div>
    </div>,
    document.body,
  );
}
