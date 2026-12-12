"use client";
import { useRef } from "react";
import AccountSection from "@/components/AccountSection";
import { InstallSteps, useInstall } from "@/components/InstallApp";
import { toast } from "sonner";
import ClosedAlarms from "@/components/ClosedAlarms";
import { showAlert } from "@/components/Toasts";
import { useNotificationStatus } from "@/components/NotificationBanner";
import { SoundList } from "@/components/SoundPicker";
import { Icon, Loading } from "@/components/ui";
import { clearAlerts } from "@/lib/alert-log";
import { startAlarm, stopAlarm } from "@/lib/alerts";
import { toKey } from "@/lib/date";
import { download } from "@/lib/ics";
import { useCloud } from "@/lib/cloud";
import { usePlanner } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import type { Data } from "@/lib/types";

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

      <AccountSection />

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
              showAlert({
                key: `try|${Date.now()}`,
                kind: "start",
                title: "Test: time to start",
                body: "This is how SkyPlan alerts you.",
                due: Date.now(),
                use24h: data.settings.use24h,
              });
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
        <div>
          <label className="label" htmlFor="s-evening">Evening check-in</label>
          <input
            id="s-evening"
            type="time"
            className="input max-w-40"
            value={data.settings.eveningTime}
            onChange={(e) => e.target.value && updateSettings({ eveningTime: e.target.value })}
          />
          <p className="mt-1 text-xs text-black/60">
            At this time every day you&apos;re told which plans weren&apos;t finished. They&apos;re listed under the bell at the top.
          </p>
        </div>
        <ClosedAlarms />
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
            ? "Plans and notes are saved in this browser and in your account. You can also export a backup file."
            : "Plans and notes are saved in this browser automatically. Log in to see them on your other devices, or export a backup."}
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
                if (confirm("Replace your current plans and notes with this backup?")) replaceAll(parsed);
              } catch {
                toast.error("That file isn't a SkyPlan backup.");
              }
              e.target.value = "";
            }}
          />
          <button
            className="btn btn-danger"
            onClick={() =>
              {
                if (!confirm("Delete ALL goals, targets, plans, notepad pages and alarm history? This can't be undone.")) return;
                replaceAll({ goals: [], targets: [], tasks: [], settings: data.settings, read: [], notes: [] });
                void clearAlerts();
              }
            }
          >
            Clear everything
          </button>
        </div>
      </section>
    </div>
  );
}
