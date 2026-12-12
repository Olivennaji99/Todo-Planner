"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AccountButton from "./AccountButton";
import InstallButton from "./InstallApp";
import NotificationBox from "./NotificationBox";
import ThemeToggle from "./ThemeToggle";
import { Icon } from "./ui";

const LINKS = [
  { href: "/", label: "Day", icon: "clock" },
  { href: "/week", label: "Week", icon: "calendar" },
  { href: "/month", label: "Month", icon: "target" },
  { href: "/notes", label: "Notes", icon: "note" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export default function Nav() {
  const path = usePathname();
  return (
    <>
      <header className="app-header sticky top-0 z-40 bg-sky-500 pt-[env(safe-area-inset-top)] text-white shadow">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
          <Link href="/" className="flex shrink-0 items-center gap-2 text-lg font-extrabold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-sky-500">✓</span>
            {/* phones: the name sits here because the tabs are at the bottom */}
            <span className="hidden min-[360px]:inline sm:hidden md:inline">SkyPlan</span>
          </Link>

          {/* Tablet & computer: tabs in the top bar */}
          <nav className="hidden gap-1 rounded-2xl bg-slate-950/15 p-1 sm:flex" aria-label="Main">
            {LINKS.map((l) => {
              const active = isActive(path, l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-xl px-2.5 py-1.5 text-sm md:px-3 font-semibold transition ${
                    active ? "bg-surface text-black shadow-sm" : "text-white hover:bg-white/15"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1">
            <InstallButton />
            <NotificationBox />
            <ThemeToggle />
            <AccountButton />
          </div>
        </div>
      </header>

      {/* Phones: app-style tab bar at the bottom, in easy reach of your thumb */}
      <nav
        className="app-tabs fixed inset-x-0 bottom-0 z-40 border-t border-sky-100 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
        aria-label="Main"
      >
        <div className="grid grid-cols-5">
          {LINKS.map((l) => {
            const active = isActive(path, l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition ${
                  active ? "text-sky-600" : "text-black/55"
                }`}
              >
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                    active ? "bg-sky-100" : ""
                  }`}
                >
                  <Icon name={l.icon} className="h-5 w-5" />
                </span>
                {l.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
