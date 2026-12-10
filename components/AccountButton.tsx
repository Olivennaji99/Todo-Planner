"use client";
import Link from "next/link";
import { useState } from "react";
import { useCloud, type CloudStatus } from "@/lib/cloud";
import { usePlanner } from "@/lib/store";
import { Icon } from "./ui";

export function GoogleLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export const STATUS_TEXT: Record<CloudStatus, string> = {
  off: "Not signed in",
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

/** Nav: "Sign in" or your Google picture with a save-status dot */
export default function AccountButton() {
  const { enabled, user, status, signIn } = useCloud();
  if (!enabled || user === undefined) return null;

  if (!user) {
    return (
      <button
        type="button"
        onClick={signIn}
        className="flex h-9 items-center gap-1.5 rounded-xl bg-surface px-2.5 text-sm font-semibold text-black shadow-sm hover:bg-sky-50"
        title="Sign in with Google to save your plans"
      >
        <GoogleLogo />
        <span className="hidden sm:inline">Sign in</span>
      </button>
    );
  }

  return (
    <Link
      href="/settings#account"
      className="relative flex h-9 w-9 items-center justify-center rounded-xl hover:bg-sky-400"
      title={`${user.email} · ${STATUS_TEXT[status]}`}
      aria-label={`Account: ${user.email}. ${STATUS_TEXT[status]}`}
    >
      {user.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={user.photo} alt="" referrerPolicy="no-referrer" className="h-7 w-7 rounded-full" />
      ) : (
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-sm font-bold text-sky-600">
          {(user.name || user.email || "?")[0].toUpperCase()}
        </span>
      )}
      <span className={`absolute right-0.5 bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-sky-500 ${DOT[status]}`} />
    </Link>
  );
}

const DISMISS_KEY = "skyplan-save-banner-dismissed";

/** Asks you to sign in once you've planned something, so your work is saved to your Google account */
export function SaveBanner() {
  const { enabled, user, signIn, error } = useCloud();
  const { data, loaded } = usePlanner();
  const [hidden, setHidden] = useState(() => {
    if (typeof window === "undefined") return true;
    const until = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return until > Date.now();
  });

  const hasWork = data.goals.length + data.targets.length + data.tasks.length > 0;
  if (!enabled || !loaded || user !== null || hidden || !hasWork) return null;

  return (
    <div className="card mb-4 flex flex-col gap-3 border-sky-300 p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white">
          <Icon name="cloud" />
        </span>
        <div className="text-sm text-black">
          <b>Save your work.</b> Your plans are only on this device right now. Sign in with Google to keep them safe
          and see them on your phone and computer.
          {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
        </div>
      </div>
      <div className="flex gap-2">
        <button
          className="btn btn-ghost"
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, String(Date.now() + 3 * 24 * 3600_000));
            setHidden(true);
          }}
        >
          Later
        </button>
        <button className="btn btn-primary" onClick={signIn}>
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-surface">
            <GoogleLogo />
          </span>
          Sign in with Google
        </button>
      </div>
    </div>
  );
}
