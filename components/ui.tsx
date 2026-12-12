"use client";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  // Rendered on <body>, so a dialog opened from the top bar isn't trapped under the tab bar
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:pb-5 sm:max-w-lg sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-black">{title}</h2>
          <button className="btn btn-ghost px-2.5" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const PATHS: Record<string, string> = {
  x: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  left: "M15 6l-6 6 6 6",
  down: "M6 9l6 6 6-6",
  collapse: "M7 15l5-5 5 5M7 20l5-5 5 5M7 4h10",
  expand: "M7 4l5 5 5-5M7 9l5 5 5-5M7 20h10",
  right: "M9 6l6 6-6 6",
  check: "M5 12.5l4.5 4.5L19 7",
  repeat: "M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3",
  bell: "M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0",
  target: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01",
  coffee: "M4 8h13v5a6 6 0 01-6 6H10a6 6 0 01-6-6V8zM17 9h1.5a2.5 2.5 0 010 5H17M8 2v3M12 2v3",
  calendar: "M4 6h16v15H4zM4 10h16M9 3v4M15 3v4",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14",
  edit: "M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4",
  download: "M12 3v12M7 10l5 5 5-5M4 21h16",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
  sun: "M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z",
  music: "M9 18V5l12-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM21 16a3 3 0 11-6 0 3 3 0 016 0z",
  play: "M7 4l13 8-13 8V4z",
  stop: "M6 6h12v12H6z",
  upload: "M12 21V9M7 14l5-5 5 5M4 3h16",
  cloud: "M7 18a5 5 0 01-.9-9.9A6 6 0 0117.7 9 4.5 4.5 0 0117.5 18H7z",
  settings:
    "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z",
  note: "M6 3h9l4 4v14H6zM15 3v4h4M9 11h7M9 14h7M9 17h4",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3",
  redo: "M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3",
  alignLeft: "M4 6h16M4 10h10M4 14h16M4 18h10",
  alignCenter: "M4 6h16M7 10h10M4 14h16M7 18h10",
  alignRight: "M4 6h16M10 10h10M4 14h16M10 18h10",
  alignJustify: "M4 6h16M4 10h16M4 14h16M4 18h16",
  bullets: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  checklist: "M3 6l1.5 1.5L7 4.5M3 13l1.5 1.5L7 11.5M11 6h10M11 13h10M11 19h10M4 19h2",
  table: "M3 5h18v14H3zM3 10h18M3 14.5h18M9 5v14M15 5v14",
  link: "M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
};

export function Icon({ name, className = "h-4 w-4" }: { name: keyof typeof PATHS | string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition ${
        checked ? "border-sky-500 bg-sky-500 text-white" : "border-sky-300 bg-surface hover:border-sky-500"
      }`}
    >
      {checked && <Icon name="check" className="h-3.5 w-3.5" />}
    </button>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-sky-100">
      <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

export function Loading() {
  return <div className="p-10 text-center text-sm text-black/50">Loading your planner…</div>;
}

/** Chevron that opens / closes a list. Turns to point down when open. */
export function FoldButton({
  open,
  onToggle,
  label,
  controls,
  className = "",
}: {
  open: boolean;
  onToggle: () => void;
  /** what the list is, e.g. "Week 1 targets" */
  label: string;
  controls?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      aria-expanded={open}
      aria-controls={controls}
      aria-label={`${open ? "Close" : "Open"} ${label}`}
      title={open ? "Close" : "Open"}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-black/60 transition hover:bg-sky-100 hover:text-black ${className}`}
    >
      <Icon name="down" className={`h-4 w-4 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
    </button>
  );
}

/** "Collapse all" / "Expand all" for a group of lists */
export function FoldAllButton({
  anyOpen,
  setAll,
  what,
}: {
  anyOpen: boolean;
  setAll: (open: boolean) => void;
  /** e.g. "goals", "days" */
  what: string;
}) {
  return (
    <button
      type="button"
      className="btn btn-ghost px-2.5 py-1.5 text-xs"
      onClick={() => setAll(!anyOpen)}
      title={anyOpen ? `Close all ${what}` : `Open all ${what}`}
    >
      <Icon name={anyOpen ? "collapse" : "expand"} className="h-3.5 w-3.5" />
      {anyOpen ? "Collapse all" : "Expand all"}
    </button>
  );
}
