"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, Modal } from "./ui";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
declare global {
  interface Window {
    __skyplanInstall?: InstallEvent | null;
  }
}

export type Platform =
  | "ios-safari"
  | "ios-other"
  | "android-chrome"
  | "android-samsung"
  | "android-firefox"
  | "mac-safari"
  | "desktop-chromium"
  | "desktop-firefox"
  | "other";

export type InstallState = {
  /** false until checked in the browser */
  ready: boolean;
  /** already running as the installed app */
  installed: boolean;
  /** the browser offers one-tap install (Chrome, Edge, Samsung Internet, Opera, Brave…) */
  canPrompt: boolean;
  platform: Platform;
  install: () => Promise<boolean>;
};

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? "ios-other" : "ios-safari";
  if (/android/i.test(ua)) {
    if (/SamsungBrowser/.test(ua)) return "android-samsung";
    if (/Firefox/.test(ua)) return "android-firefox";
    return "android-chrome"; // Chrome, Edge, Opera, Brave… all share the ⋮ menu install
  }
  if (/Firefox\//.test(ua)) return "desktop-firefox";
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return "mac-safari";
  if (/Chrome|Chromium|Edg\//.test(ua)) return "desktop-chromium";
  return "other";
}

function isStandalone() {
  return (
    ["standalone", "minimal-ui", "window-controls-overlay", "fullscreen"].some(
      (m) => matchMedia(`(display-mode: ${m})`).matches,
    ) || (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function useInstall(): InstallState {
  const [state, setState] = useState<Omit<InstallState, "install">>({
    ready: false,
    installed: false,
    canPrompt: false,
    platform: "other",
  });

  useEffect(() => {
    const read = () =>
      setState({
        ready: true,
        installed: isStandalone(),
        canPrompt: Boolean(window.__skyplanInstall),
        platform: detectPlatform(),
      });
    read();
    window.addEventListener("skyplan-installable", read);
    const mq = matchMedia("(display-mode: standalone)");
    mq.addEventListener("change", read);
    return () => {
      window.removeEventListener("skyplan-installable", read);
      mq.removeEventListener("change", read);
    };
  }, []);

  const install = async () => {
    const ev = window.__skyplanInstall;
    if (!ev) return false;
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    window.__skyplanInstall = null; // each offer can be used once
    window.dispatchEvent(new Event("skyplan-installable"));
    return outcome === "accepted";
  };

  return { ...state, install };
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="inline h-4 w-4 align-[-2px]" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M12 3v12M8 7l4-4 4 4M5 11v9h14v-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const GUIDES: { id: Platform; device: string; steps: ReactNode[] }[] = [
  {
    id: "android-chrome",
    device: "Android — Chrome, Edge, Opera or Brave",
    steps: [
      <>Tap the <b>⋮</b> menu (top right, or bottom in Edge).</>,
      <>Tap <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.</>,
      <>SkyPlan appears on your home screen and in your app drawer.</>,
    ],
  },
  {
    id: "android-samsung",
    device: "Android — Samsung Internet",
    steps: [
      <>Tap the <b>≡</b> menu at the bottom.</>,
      <>Tap <b>Add page to</b> → <b>Home screen</b> (or the install icon in the address bar).</>,
    ],
  },
  {
    id: "android-firefox",
    device: "Android — Firefox",
    steps: [
      <>Tap the <b>⋮</b> menu.</>,
      <>Tap <b>Install</b> (or <b>Add to Home screen</b>), then <b>Add</b>.</>,
    ],
  },
  {
    id: "ios-safari",
    device: "iPhone / iPad — Safari",
    steps: [
      <>Tap the <b>Share</b> button <ShareIcon /> (bottom of the screen, or top on iPad).</>,
      <>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</>,
      <>Open SkyPlan from your home screen and allow notifications when asked.</>,
    ],
  },
  {
    id: "ios-other",
    device: "iPhone / iPad — Chrome, Edge or Firefox",
    steps: [
      <>Tap the <b>Share</b> button <ShareIcon /> in the address bar (or the menu → <b>Share</b>).</>,
      <>Tap <b>Add to Home Screen</b>, then <b>Add</b>. (Needs iOS 16.4 or newer; on older iPhones use Safari.)</>,
    ],
  },
  {
    id: "desktop-chromium",
    device: "Windows, Mac, Linux, Chromebook — Chrome, Edge, Opera or Brave",
    steps: [
      <>Click the <b>install icon</b> at the right end of the address bar (a screen with a ↓ arrow).</>,
      <>
        Or open the menu: Chrome → <b>Cast, save and share</b> → <b>Install SkyPlan</b>; Edge → <b>Apps</b> →{" "}
        <b>Install SkyPlan</b>.
      </>,
      <>SkyPlan opens in its own window and can be pinned to your taskbar, dock or Start menu.</>,
    ],
  },
  {
    id: "mac-safari",
    device: "Mac — Safari",
    steps: [
      <>In the menu bar choose <b>File</b> → <b>Add to Dock</b> (or the Share button → <b>Add to Dock</b>).</>,
      <>Click <b>Add</b>. SkyPlan opens from your Dock in its own window. (Needs macOS Sonoma or newer.)</>,
    ],
  },
  {
    id: "desktop-firefox",
    device: "Computer — Firefox",
    steps: [
      <>Firefox on computers can&apos;t install web apps yet.</>,
      <>Open SkyPlan in <b>Chrome</b> or <b>Edge</b> (already on most Windows PCs) and install it from there. Your plans come with you when you sign in with Google.</>,
      <>Or right-click this tab → <b>Pin Tab</b> to keep SkyPlan open.</>,
    ],
  },
];

/** Steps for this device first; the other devices are one tap away */
export function InstallSteps({ platform }: { platform: Platform }) {
  const [showAll, setShowAll] = useState(false);
  const mine = GUIDES.find((g) => g.id === platform);
  const others = GUIDES.filter((g) => g.id !== platform);

  const guide = (g: (typeof GUIDES)[number]) => (
    <div key={g.id}>
      <p className="mb-1 text-sm font-bold text-black">{g.device}</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-black/80">
        {g.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </div>
  );

  return (
    <div className="space-y-3">
      {mine ? (
        <>
          <p className="text-xs font-semibold tracking-wide text-sky-600 uppercase">On this device</p>
          {guide(mine)}
        </>
      ) : (
        <p className="text-sm text-black/70">
          Look in your browser&apos;s menu for <b>Install app</b>, <b>Add to Home screen</b> or <b>Add to Dock</b>.
        </p>
      )}
      <button
        type="button"
        className="text-sm font-semibold text-sky-600 hover:underline"
        onClick={() => setShowAll((v) => !v)}
        aria-expanded={showAll}
      >
        {showAll ? "Hide other devices" : "Installing on another phone or computer?"}
      </button>
      {showAll && <div className="space-y-3 border-t border-sky-100 pt-3">{others.map(guide)}</div>}
    </div>
  );
}

function InstallHelp({ open, onClose, platform }: { open: boolean; onClose: () => void; platform: Platform }) {
  return (
    <Modal open={open} onClose={onClose} title="Install SkyPlan">
      <p className="mb-4 text-sm text-black/70">
        Install SkyPlan to open it straight from your home screen, dock or taskbar, in its own full window, even
        without internet.
      </p>
      <InstallSteps platform={platform} />
      <button className="btn btn-primary mt-5 w-full" onClick={onClose}>
        Got it
      </button>
    </Modal>
  );
}

/** Top-bar button on every device until the app is installed */
export default function InstallButton() {
  const { ready, installed, canPrompt, platform, install } = useInstall();
  const [help, setHelp] = useState(false);
  if (!ready || installed) return null;

  return (
    <>
      <button
        type="button"
        onClick={async () => {
          if (!canPrompt || !(await install())) setHelp(true);
        }}
        className="flex h-9 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition hover:bg-white/15"
        title="Install SkyPlan as an app"
        aria-label="Install SkyPlan as an app"
      >
        <Icon name="download" className="h-5 w-5" />
        <span className="hidden lg:inline">Install app</span>
      </button>
      <InstallHelp open={help} onClose={() => setHelp(false)} platform={platform} />
    </>
  );
}

const DISMISS_KEY = "skyplan-install-banner-dismissed";

/** Banner offering to install the app, on every device that hasn't installed it */
export function InstallBanner() {
  const { ready, installed, canPrompt, platform, install } = useInstall();
  const [hidden, setHidden] = useState(true);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const until = Number(localStorage.getItem(DISMISS_KEY) || 0);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHidden(until > Date.now());
  }, []);

  if (!ready || hidden || installed) return null;
  const later = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now() + 14 * 24 * 3600_000));
    setHidden(true);
  };
  const where = platform.startsWith("ios") || platform.startsWith("android") ? "home screen" : "computer";

  return (
    <div className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" className="h-10 w-10 shrink-0 rounded-xl" />
        <p className="text-sm text-black">
          <b>Install SkyPlan</b> on your {where} to open it straight from your {where === "computer" ? "taskbar or dock" : "home screen"}, in its own window, even offline. Alarms are
          more reliable in the installed app.
        </p>
      </div>
      <div className="flex gap-2">
        <button className="btn btn-ghost flex-1 sm:flex-none" onClick={later}>
          Not now
        </button>
        <button
          className="btn btn-primary flex-1 sm:flex-none"
          onClick={async () => {
            if (canPrompt && (await install())) return setHidden(true);
            setHelp(true);
          }}
        >
          <Icon name="download" /> Install app
        </button>
      </div>
      <InstallHelp open={help} onClose={() => setHelp(false)} platform={platform} />
    </div>
  );
}
