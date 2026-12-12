"use client";
import { useState } from "react";
import { sendTestPush, turnOffPush, turnOnPush, usePushState, type PushState } from "@/lib/push";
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

/** Settings: alarms and reminders while the app is closed */
export default function ClosedAlarms() {
  const { state, refresh } = usePushState();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setNote("");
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
                const err = await sendTestPush();
                setNote(err ?? "Test alarm on its way in 1 minute. Close SkyPlan now to check that it rings.");
              })
            }
          >
            Send a test alarm in 1 minute
          </button>
          {note && <p className="text-xs font-semibold text-sky-600">{note}</p>}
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
