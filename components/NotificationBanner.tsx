"use client";
import { useEffect, useState } from "react";
import { notificationsSupported, playPattern, requestNotificationPermission } from "@/lib/alerts";
import { Icon } from "./ui";

type Status = NotificationPermission | "unsupported" | "loading";

export function useNotificationStatus(): [Status, () => Promise<void>] {
  const [status, setStatus] = useState<Status>("loading");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus(notificationsSupported() ? Notification.permission : "unsupported");
  }, []);
  const ask = async () => {
    const r = await requestNotificationPermission();
    setStatus(r);
    playPattern("remind");
  };
  return [status, ask];
}

export default function NotificationBanner() {
  const [status, ask] = useNotificationStatus();
  if (status === "loading" || status === "granted") return null;

  return (
    <div className="card mb-4 flex flex-col gap-3 border-sky-300 bg-sky-100 p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white">
          <Icon name="bell" />
        </span>
        <div className="text-sm text-black">
          {status === "denied" ? (
            <>
              <b>Notifications are blocked.</b> Open your browser&apos;s site settings for this page and allow
              notifications so SkyPlan can alert you to start, take breaks and finish. In-app alarms still work while
              the page is open.
            </>
          ) : status === "unsupported" ? (
            <>
              <b>This browser can&apos;t show notifications.</b> In-app alarms will still ring while SkyPlan is open.
              On iPhone, tap Share → Add to Home Screen, then open SkyPlan from there.
            </>
          ) : (
            <>
              <b>Turn on notifications &amp; alarms</b> so SkyPlan can tell you when to start, take a break and
              finish each plan.
            </>
          )}
        </div>
      </div>
      {status === "default" && (
        <button className="btn btn-primary" onClick={ask}>
          Allow notifications
        </button>
      )}
    </div>
  );
}
