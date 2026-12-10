"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCloud, type CloudStatus } from "@/lib/cloud";
import { usePlanner } from "@/lib/store";
import { Icon } from "./ui";

export const STATUS_TEXT: Record<CloudStatus, string> = {
  off: "Not logged in",
  connecting: "Connecting…",
  saving: "Saving…",
  saved: "All changes saved",
  offline: "Offline — will save when you're back online",
  error: "Couldn't save",
};

const DOT: Record<CloudStatus, string> = {
  off: "bg-white/60",
  connecting: "bg-amber-400",
  saving: "bg-amber-400",
  saved: "bg-emerald-400",
  offline: "bg-amber-400",
  error: "bg-red-500",
};

export const initialOf = (u: { name: string; email: string }) => (u.name || u.email || "?").trim()[0].toUpperCase();

/** Top bar: "Log in", or your initial with a save-status dot */
export default function AccountButton() {
  const { user, status, openSignIn } = useCloud();
  if (user === undefined) return <span className="h-9 w-9" aria-hidden="true" />;

  if (!user) {
    return (
      <button
        type="button"
        onClick={openSignIn}
        className="flex h-9 items-center gap-1.5 rounded-xl bg-surface px-2.5 text-sm font-semibold text-black shadow-sm hover:bg-sky-50"
        title="Log in or create an account to see your plans on all your devices"
      >
        <Icon name="user" className="h-4 w-4" />
        <span>Log in</span>
      </button>
    );
  }

  return (
    <Link
      href="/settings#account"
      className="relative flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/15"
      title={`${user.email} · ${STATUS_TEXT[status]}`}
      aria-label={`Account: ${user.email}. ${STATUS_TEXT[status]}`}
    >
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-sm font-bold text-sky-600">
        {initialOf(user)}
      </span>
      <span className={`absolute right-0.5 bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-sky-500 ${DOT[status]}`} />
    </Link>
  );
}

const DISMISS_KEY = "skyplan-save-banner-dismissed";

/** Once you've planned something, asks you to log in so your work is saved to your account */
export function SaveBanner() {
  const { ready, user, openSignIn } = useCloud();
  const { data, loaded } = usePlanner();
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHidden(Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now());
  }, []);

  const hasWork = data.goals.length + data.targets.length + data.tasks.length > 0;
  if (!ready || !loaded || user !== null || hidden || !hasWork) return null;

  return (
    <div className="card mb-4 flex flex-col gap-3 border-sky-300 p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white">
          <Icon name="cloud" />
        </span>
        <p className="text-sm text-black">
          <b>Save your work.</b> Your plans are only on this device right now. Create a free account or log in to
          keep them safe and see them on your phone and laptop.
        </p>
      </div>
      <div className="flex gap-2">
        <button
          className="btn btn-ghost flex-1 sm:flex-none"
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, String(Date.now() + 3 * 24 * 3600_000));
            setHidden(true);
          }}
        >
          Later
        </button>
        <button className="btn btn-primary flex-1 sm:flex-none" onClick={openSignIn}>
          <Icon name="user" /> Log in
        </button>
      </div>
    </div>
  );
}
