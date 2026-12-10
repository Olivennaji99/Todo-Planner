"use client";
import { useState } from "react";
import { useCloud } from "@/lib/cloud";
import { Modal } from "./ui";

type Mode = "login" | "signup";

/** Log in or create an account with email & password. Opened from anywhere with openSignIn(). */
export default function SignInDialog() {
  const { user, signInOpen, closeSignIn } = useCloud();
  if (!signInOpen || user) return null;
  return <SignInForm onClose={closeSignIn} />;
}

function SignInForm({ onClose }: { onClose: () => void }) {
  const { ready, logIn, signUp } = useCloud();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [forgot, setForgot] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      if (mode === "signup") await signUp(name, email, password);
      else await logIn(email, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={mode === "signup" ? "Create your account" : "Log in"}>
      <p className="mb-4 text-sm text-black/70">
        {mode === "signup"
          ? "Make a free account to keep your plans safe and see the same planner on your phone, laptop or any other device."
          : "Log in to see your plans and progress on this device."}
      </p>

      {!ready && (
        <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          Accounts aren&apos;t switched on for this site yet. The site owner needs to connect a database (README →
          Accounts).
        </p>
      )}

      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-sky-50 p-1">
        {(["login", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError("");
            }}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${
              mode === m ? "bg-sky-500 text-white" : "text-black hover:bg-sky-100"
            }`}
          >
            {m === "login" ? "Log in" : "Create account"}
          </button>
        ))}
      </div>

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {mode === "signup" && (
          <div>
            <label className="label" htmlFor="si-name">Your name</label>
            <input
              id="si-name"
              className="input"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ada"
            />
          </div>
        )}
        <div>
          <label className="label" htmlFor="si-email">Email</label>
          <input
            id="si-email"
            className="input"
            type="email"
            inputMode="email"
            autoComplete={mode === "signup" ? "email" : "username"}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <label className="label" htmlFor="si-password">Password</label>
            {mode === "login" && (
              <button
                type="button"
                className="text-xs font-semibold text-sky-600 hover:underline"
                onClick={() => setForgot((v) => !v)}
              >
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative">
            <input
              id="si-password"
              className="input pr-16"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={mode === "signup" ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "signup" ? "At least 8 characters" : ""}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-2 my-auto h-7 rounded-lg px-2 text-xs font-semibold text-sky-600 hover:bg-sky-50"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          {forgot && mode === "login" && (
            <p className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-xs text-black/70">
              Your plans are still saved on any device you&apos;re logged in on: open Settings → Your account there
              and use <b>Change password</b>. If you&apos;re not logged in anywhere, create a new account. Your
              plans on this device will be saved to it.
            </p>
          )}
        </div>

        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <button className="btn btn-primary w-full py-2.5" disabled={busy}>
          {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Log in"}
        </button>
      </form>

      <p className="mt-4 text-center text-xs text-black/50">
        {mode === "login" ? (
          <>
            New here?{" "}
            <button type="button" className="font-semibold text-sky-600 hover:underline" onClick={() => setMode("signup")}>
              Create an account
            </button>
            . You can also keep using SkyPlan without one.
          </>
        ) : (
          "You can keep using SkyPlan without an account. Your plans stay saved on this device."
        )}
      </p>
    </Modal>
  );
}
