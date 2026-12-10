"use client";
import { useState } from "react";
import { useCloud } from "@/lib/cloud";
import { initialOf, STATUS_TEXT } from "./AccountButton";
import { Icon } from "./ui";

/** Settings → Your account */
export default function AccountSection() {
  const cloud = useCloud();
  const [panel, setPanel] = useState<"none" | "password" | "delete">("none");

  return (
    <section id="account" className="card scroll-mt-20 space-y-3 p-4">
      <h2 className="font-extrabold text-black">Your account</h2>

      {cloud.user === undefined ? (
        <p className="text-sm text-black/60">Checking…</p>
      ) : cloud.user ? (
        <>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-500 text-lg font-bold text-white">
              {initialOf(cloud.user)}
            </span>
            <div className="min-w-0 flex-1 text-sm text-black">
              <p className="truncate font-bold">{cloud.user.name || cloud.user.email.split("@")[0]}</p>
              <p className="truncate text-black/60">{cloud.user.email}</p>
            </div>
            <button className="btn btn-soft" onClick={() => void cloud.logOut()}>
              Log out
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
            Your goals, targets, plans, progress and settings save to your account automatically and show up on any
            phone or laptop where you log in. Songs you add as alarms stay on the device you added them on.
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost px-2.5 text-xs" onClick={() => setPanel(panel === "password" ? "none" : "password")}>
              Change password
            </button>
            <button
              className="btn btn-ghost px-2.5 text-xs text-red-600"
              onClick={() => setPanel(panel === "delete" ? "none" : "delete")}
            >
              Delete account
            </button>
          </div>
          {panel === "password" && <ChangePassword onDone={() => setPanel("none")} />}
          {panel === "delete" && <DeleteAccount />}
        </>
      ) : (
        <>
          <p className="text-sm text-black">
            Create a free account or log in to save your work. Your plans and progress are backed up and kept in step
            on your phone, laptop and any other device you log in on. You can also keep using SkyPlan without an
            account.
          </p>
          <button className="btn btn-primary" onClick={cloud.openSignIn}>
            <Icon name="user" /> Log in or create account
          </button>
          {!cloud.ready && (
            <p className="rounded-xl bg-sky-50 p-3 text-xs text-black/70">
              Accounts aren&apos;t switched on for this site yet: the site owner needs to connect a database (see{" "}
              <b>README → Accounts</b>).
            </p>
          )}
        </>
      )}
      {cloud.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{cloud.error}</p>}
    </section>
  );
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const { changePassword } = useCloud();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-2 rounded-xl bg-sky-50 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          await changePassword(current, next);
          setMsg({ ok: true, text: "Password changed." });
          setCurrent("");
          setNext("");
          setTimeout(onDone, 1500);
        } catch (err) {
          setMsg({ ok: false, text: err instanceof Error ? err.message : "Couldn't change it." });
        } finally {
          setBusy(false);
        }
      }}
    >
      <input
        className="input"
        type="password"
        autoComplete="current-password"
        placeholder="Current password"
        required
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
      />
      <input
        className="input"
        type="password"
        autoComplete="new-password"
        placeholder="New password (at least 8 characters)"
        required
        minLength={8}
        value={next}
        onChange={(e) => setNext(e.target.value)}
      />
      {msg && <p className={`text-xs ${msg.ok ? "text-sky-600" : "text-red-700"}`}>{msg.text}</p>}
      <button className="btn btn-primary" disabled={busy}>
        {busy ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

function DeleteAccount() {
  const { deleteAccount } = useCloud();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-2 rounded-xl bg-red-50 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!confirm("Delete your account and the plans saved in it? Plans on this device are kept.")) return;
        setBusy(true);
        setError("");
        try {
          await deleteAccount(password);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Couldn't delete it.");
          setBusy(false);
        }
      }}
    >
      <p className="text-xs text-red-700">
        This removes your account and everything saved in it from our server. The plans on this device stay here.
      </p>
      <input
        className="input"
        type="password"
        autoComplete="current-password"
        placeholder="Your password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error && <p className="text-xs text-red-700">{error}</p>}
      <button className="btn btn-danger" disabled={busy}>
        {busy ? "Deleting…" : "Delete my account"}
      </button>
    </form>
  );
}
