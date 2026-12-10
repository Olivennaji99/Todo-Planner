"use client";
import { useRef } from "react";
import { GoogleLogo, STATUS_TEXT } from "@/components/AccountButton";
import { InstallSteps, useInstall } from "@/components/InstallApp";
import { useNotificationStatus } from "@/components/NotificationBanner";
import { SoundList } from "@/components/SoundPicker";
import { Icon, Loading } from "@/components/ui";
import { showSystemNotification, startAlarm, stopAlarm } from "@/lib/alerts";
import { toKey } from "@/lib/date";
import { download } from "@/lib/ics";
import { useCloud } from "@/lib/cloud";
import { usePlanner } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import type { Data } from "@/lib/types";

// Google sign-in is switched off for now: set this to true to show the "Your account" section again.
const SHOW_GOOGLE_ACCOUNT = false;

export default function SettingsPage() {
  const { data, loaded, updateSettings, replaceAll } = usePlanner();
  const [status, ask] = useNotificationStatus();
  const cloud = useCloud();
  const [theme, setTheme] = useTheme();
  const app = useInstall();
  const fileRef = useRef<HTMLInputElement>(null);
  if (!loaded) return <Loading />;

  const statusText: Record<string, string> = {
    granted: "Allowed ✓",
    denied: "Blocked — allow it in your browser's site settings",
    default: "Not asked yet",
    unsupported: "Not supported in this browser",
    loading: "…",
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-extrabold text-black sm:text-2xl">Settings</h1>

      {SHOW_GOOGLE_ACCOUNT && (
      <section id="account" className="card scroll-mt-20 space-y-3 p-4">
        <h2 className="font-extrabold text-black">Your account</h2>
        {!cloud.enabled ? (
          <p className="rounded-xl bg-sky-50 p-3 text-xs leading-relaxed text-black/70">
            Google sign-in isn&apos;t switched on for this copy of SkyPlan yet. Whoever runs it needs to add the
            Firebase keys (see <b>README → Google sign-in</b>). Until then, plans are saved in this browser only.
          </p>
        ) : cloud.user === undefined ? (
          <p className="text-sm text-black/60">Checking…</p>
        ) : cloud.user ? (
          <>
            <div className="flex items-center gap-3">
              {cloud.user.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cloud.user.photo} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded-full" />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-500 text-white">
                  <Icon name="user" />
                </span>
              )}
              <div className="min-w-0 flex-1 text-sm text-black">
                <p className="truncate font-bold">{cloud.user.name || "Signed in"}</p>
                <p className="truncate text-black/60">{cloud.user.email}</p>
              </div>
              <button className="btn btn-soft" onClick={() => void cloud.signOut()}>
                Sign out
              </button>
            </div>
            <p className="flex items-center gap-2 text-sm text-black">
              <Icon name="cloud" className="h-4 w-4 text-sky-600" />
              {STATUS_TEXT[cloud.status]}
              {cloud.status === "saved" && cloud.lastSaved && (
                <span className="text-black/50">
                  · {new Date(cloud.lastSaved).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                </span>
              )}
            </p>
            <p className="text-xs text-black/60">
              Your goals, targets, plans and settings are saved to your Google account automatically, and show up
              on any phone or computer where you sign in. Songs you add as alarms stay on the device you added them
              on.
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-black">
              Sign in with Google to save your work. Your plans will be backed up and kept in step on your phone and
              computer.
            </p>
            <button className="btn btn-primary" onClick={() => void cloud.signIn()}>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-surface">
                <GoogleLogo />
              </span>
              Sign in with Google
            </button>
          </>
        )}
        {cloud.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{cloud.error}</p>}
      </section>
      )}

      <section id="install" className="card scroll-mt-20 space-y-3 p-4">
        <h2 className="font-extrabold text-black">Install as an app</h2>
        {app.installed ? (
          <p className="flex items-center gap-2 text-sm text-black">
            <Icon name="check" className="h-4 w-4 text-sky-600" /> You&apos;re using the installed SkyPlan app.
          </p>
        ) : (
          <>
            <p className="text-sm text-black/70">
              Works on Android, iPhone, iPad, Windows, Mac, Linux and Chromebook. SkyPlan goes on your home screen,
              dock or taskbar, opens in its own window with one tap, works without internet, and its alarms and
              notifications are more reliable.
            </p>
            {app.canPrompt && (
              <button className="btn btn-primary" onClick={() => void app.install()}>
                <Icon name="download" /> Install SkyPlan
              </button>
            )}
            <div className="rounded-xl bg-sky-50 p-3">
              {app.canPrompt && <p className="mb-2 text-xs font-semibold text-black/60">Or install it by hand:</p>}
              <InstallSteps platform={app.platform} />
            </div>
          </>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-extrabold text-black">Appearance</h2>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-sky-50 p-1">
          {(["light", "dark"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTheme(t)}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${
                theme === t ? "bg-sky-500 text-white" : "text-black hover:bg-sky-100"
              }`}
            >
              <Icon name={t === "light" ? "sun" : "moon"} />
              {t === "light" ? "Light mode" : "Night mode"}
            </button>
          ))}
        </div>
        <p className="text-xs text-black/60">You can also switch with the sun / moon button at the top.</p>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-extrabold text-black">Notifications, reminders &amp; alarms</h2>
        <p className="text-sm text-black">
          Status: <b>{statusText[status]}</b>
        </p>
        <div className="flex flex-wrap gap-2">
          {status === "default" && (
            <button className="btn btn-primary" onClick={ask}>
              <Icon name="bell" /> Allow notifications
            </button>
          )}
          <button
            className="btn btn-soft"
            onClick={() => {
              startAlarm("start", 6, data.settings.alarmSound);
              void showSystemNotification("Test: time to start", "This is how SkyPlan alerts you.", "test");
            }}
          >
            Test start alarm
          </button>
          <button className="btn btn-soft" onClick={() => startAlarm("break", 5, data.settings.alertSound)}>
            Test alert sound
          </button>
          <button className="btn btn-soft" onClick={() => startAlarm("finish", 6, data.settings.alarmSound)}>
            Test finish alarm
          </button>
          <button className="btn btn-ghost" onClick={stopAlarm}>
            Stop
          </button>
        </div>
        <label className="flex items-center gap-2 text-sm text-black">
          <input
            type="checkbox"
            className="h-4 w-4 accent-sky-500"
            checked={data.settings.sound}
            onChange={(e) => updateSettings({ sound: e.target.checked })}
          />
          Play alarm sounds
        </label>
        <div className="rounded-xl bg-sky-50 p-3 text-xs leading-relaxed text-black/70">
          <b className="text-black">Good to know:</b> browsers only run alarms while SkyPlan is open (a tab, or the
          installed app). For best results, install it: on Android/desktop Chrome use “Install app”, on iPhone use
          Share → Add to Home Screen. For alarms that ring even when the app is fully closed, use{" "}
          <b>Week → Calendar (.ics)</b> to add your plans, with alarms, to your phone calendar.
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-extrabold text-black">Alarm sound</h2>
        <p className="text-sm text-black/70">
          Rings at the start, back-to-focus and finish of plans that have <b>Ring until I stop it</b> on. Pick one, or
          add a song or ringtone from your phone. You can also choose a different alarm for a single plan when you
          edit it.
        </p>
        <SoundList value={data.settings.alarmSound} onChange={(id) => updateSettings({ alarmSound: id })} kind="start" />
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-extrabold text-black">Alert sound</h2>
        <p className="text-sm text-black/70">
          A short sound for reminders, breaks and plans without an alarm. Songs play for about 8 seconds.
        </p>
        <SoundList value={data.settings.alertSound} onChange={(id) => updateSettings({ alertSound: id })} kind="remind" />
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-extrabold text-black">Display</h2>
        <label className="flex items-center gap-2 text-sm text-black">
          <input
            type="checkbox"
            className="h-4 w-4 accent-sky-500"
            checked={data.settings.use24h}
            onChange={(e) => updateSettings({ use24h: e.target.checked })}
          />
          Use 24-hour time (14:00 instead of 2:00 PM)
        </label>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-extrabold text-black">Your data</h2>
        <p className="text-sm text-black/70">
          {cloud.user
            ? "Plans are saved in this browser and in your Google account. You can also export a backup file."
            : "Plans are saved in this browser automatically. Export a backup to keep a copy or move them to another device."}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-soft"
            onClick={() => download(`skyplan-backup-${toKey(new Date())}.json`, JSON.stringify(data, null, 2), "application/json")}
          >
            <Icon name="download" /> Export backup
          </button>
          <button className="btn btn-soft" onClick={() => fileRef.current?.click()}>
            Import backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const parsed = JSON.parse(await f.text()) as Data;
                if (!Array.isArray(parsed.tasks)) throw new Error();
                if (confirm("Replace your current plans with this backup?")) replaceAll(parsed);
              } catch {
                alert("That file isn't a SkyPlan backup.");
              }
              e.target.value = "";
            }}
          />
          <button
            className="btn btn-danger"
            onClick={() =>
              confirm("Delete ALL goals, targets and plans? This can't be undone.") &&
              replaceAll({ goals: [], targets: [], tasks: [], settings: data.settings })
            }
          >
            Clear everything
          </button>
        </div>
      </section>
    </div>
  );
}
