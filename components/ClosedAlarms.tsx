"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { pushStatus, sendTestPush, turnOffPush, turnOnPush, uploadSchedule, usePushState, type PushState, type PushStatus } from "@/lib/push";
import { usePlanner } from "@/lib/store";
import { Icon } from "./ui";

const TEXT: Record<PushState, string> = {
  loading: "Checking…",
  on: "On: reminders and alarms reach this device even when SkyPlan is closed.",
  off: "Off on this device.",
  denied: "Notifications are blocked for SkyPlan. Allow them in your browser's site settings, then come back here.",
  unsupported: "This browser can't receive alarms while closed. Try Chrome, Edge, Firefox or Safari, or install the app.",
  "ios-install":
    "On iPhone and iPad this works from the installed app only: tap Share → Add to Home Screen, open SkyPlan from your Home Screen, then turn it on there.",
  "not-ready": "Not switched on for this site yet (the site owner needs to connect Upstash QStash; see README).",
};

const when = (ms: number) =>
  new Date(ms).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });

/** What was sent and when it arrived, so a missing alarm can be explained */
function Status() {
  const [s, setS] = useState<PushStatus | null>(null);
  useEffect(() => {
    const load = () => void pushStatus().then(setS);
    load();
    const id = setInterval(load, 10_000);
    return () => clearInterval(id);
  }, []);
  if (!s) return null;
  const arrived = s.last && s.receivedAt && s.receivedAt >= s.last.sentAt - 5000 ? s.receivedAt : null;
  const late = arrived && s.last ? arrived - s.last.sentAt > 60_000 : false;
  return (
    <dl className="space-y-1 text-xs break-words text-black/70">
      <div>
        <dt className="inline font-bold text-black">Next alarm: </dt>
        <dd className="inline">{s.next ? `${s.next.title}, ${when(s.next.at)}` : "nothing planned in the next 7 days"}</dd>
      </div>
      {s.last && (
        <div>
          <dt className="inline font-bold text-black">Last alarm: </dt>
          <dd className="inline">
            {s.last.title}.{" "}
            {!s.last.ok
              ? `Could not be sent (${when(s.last.sentAt)}).`
              : arrived
                ? `Sent ${when(s.last.sentAt)}, reached this device ${when(arrived)}.`
                : `Sent ${when(s.last.sentAt)}, not received by this device yet.`}
            {late &&
              " It arrived late: your device is holding SkyPlan's notifications back. Set battery use for SkyPlan and your browser to Unrestricted."}
          </dd>
        </div>
      )}
    </dl>
  );
}

/** Settings: alarms and reminders while the app is closed */
export default function ClosedAlarms() {
  const { state, refresh } = usePushState();
  const { data } = usePlanner();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
      refresh();
    }
  };

  return (
    <div className="space-y-2 rounded-xl bg-sky-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-black">
          <Icon name="bell" className="mr-1 inline h-4 w-4 align-[-3px]" />
          Alarms when the app is closed
        </p>
        {(state === "on" || state === "off") && (
          <button
            className={`btn ${state === "on" ? "btn-soft" : "btn-primary"} px-3 py-1.5 text-xs`}
            disabled={busy}
            onClick={() => run(state === "on" ? turnOffPush : turnOnPush)}
          >
            {state === "on" ? "Turn off" : "Turn on"}
          </button>
        )}
      </div>
      <p className="text-sm text-black/70">{TEXT[state]}</p>
      {state === "on" && (
        <>
          <button
            className="btn btn-ghost px-2.5 py-1.5 text-xs"
            disabled={busy}
            onClick={() =>
              run(async () => {
                // make sure the server knows this device before asking it for a test
                const ready = await uploadSchedule(data.tasks, data.settings.eveningTime).catch(() => false);
                const err = ready ? await sendTestPush() : "Couldn't reach the server. Check your internet and try again.";
                if (err) toast.error(err);
                else toast.success("Test alarm on its way in 1 minute. Close SkyPlan now to check that it rings.", { duration: 8000 });
              })
            }
          >
            Send a test alarm in 1 minute
          </button>
          <Status />
          <p className="text-xs leading-relaxed text-black/60">
            When closed, SkyPlan uses your device&apos;s notification sound and vibration, and repeats an alarm twice, a minute
            apart, until you tap it or tap <b>Stop alarm</b>. Your chosen alarm song plays when SkyPlan is open. Turn this on on
            each phone or computer you use. On a computer the browser has to be running (it can stay in the background).
          </p>
        </>
      )}
    </div>
  );
}
