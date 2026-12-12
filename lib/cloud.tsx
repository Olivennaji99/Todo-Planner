"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { normalize, usePlanner } from "./store";
import type { Data } from "./types";

/* Accounts: create an account or log in with email & password, and your planner is saved to it and kept in
   step on every device you log in on. Talks to this site's own server routes in app/api/. */

export type CloudUser = { id: string; name: string; email: string };
export type CloudStatus = "off" | "connecting" | "saving" | "saved" | "offline" | "error";

type Ctx = {
  /** false = the site has no database connected yet (log in shows a message instead) */
  ready: boolean;
  /** undefined = still checking whether you're logged in */
  user: CloudUser | null | undefined;
  status: CloudStatus;
  lastSaved: number | null;
  error: string;
  openSignIn: () => void;
  closeSignIn: () => void;
  signInOpen: boolean;
  /** these throw an Error with a message you can show the person */
  logIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  logOut: () => Promise<void>;
};

const CloudContext = createContext<Ctx | null>(null);

const SYNCED_ID_KEY = "skyplan-synced-account"; // which account this device last synced with
const LOCAL_EDIT_KEY = "skyplan-local-edited"; // when plans were last changed on this device
const SAVE_DELAY = 1200;
const POLL_MS = 20_000; // how often to look for changes made on your other devices

type CloudDoc = { json: string | null; updatedAt: number };

const isEmpty = (d: Data) => !d.goals.length && !d.targets.length && !d.tasks.length && !d.notes.length;
const serialize = (d: Data) => JSON.stringify(normalize(d));

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError("No internet connection. Try again when you're online.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error || "Something went wrong. Please try again.", res.status);
  return data;
}

export function CloudProvider({ children }: { children: ReactNode }) {
  const { data, loaded, replaceAll } = usePlanner();
  const [ready, setReady] = useState(true);
  const [user, setUser] = useState<CloudUser | null | undefined>(undefined);
  const [status, setStatus] = useState<CloudStatus>("connecting");
  const [lastSaved, setLastSaved] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [signInOpen, setSignInOpen] = useState(false);
  const [synced, setSynced] = useState(false); // first account ↔ device merge done
  const [retry, setRetry] = useState(0);

  const lastJson = useRef(""); // what the account holds, as far as we know
  const remoteAt = useRef(0);
  const dataRef = useRef(data);
  const replaceAllRef = useRef(replaceAll);
  const applyingRemote = useRef(false);
  const seenFirstLoad = useRef(false);
  const saving = useRef(false);

  useEffect(() => {
    dataRef.current = data;
    replaceAllRef.current = replaceAll;
  }, [data, replaceAll]);

  // Remember when plans were last changed on this device (used to settle offline edits)
  useEffect(() => {
    if (!loaded) return;
    if (!seenFirstLoad.current) {
      seenFirstLoad.current = true; // loading from this browser's storage isn't an edit
      return;
    }
    if (applyingRemote.current) {
      applyingRemote.current = false;
      return;
    }
    localStorage.setItem(LOCAL_EDIT_KEY, String(Date.now()));
  }, [data, loaded]);

  const applyRemote = useCallback((doc: CloudDoc) => {
    if (!doc.json) return;
    lastJson.current = doc.json;
    remoteAt.current = doc.updatedAt;
    if (serialize(dataRef.current) === doc.json) return;
    applyingRemote.current = true;
    replaceAllRef.current(JSON.parse(doc.json) as Data);
  }, []);

  const loggedOutElsewhere = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) {
      setUser(null);
      setStatus("off");
      setSynced(false);
      return true;
    }
    return false;
  }, []);

  // 1. Who's logged in on this device?
  useEffect(() => {
    api<{ ready: boolean; user: CloudUser | null }>("/api/auth/me")
      .then((r) => {
        setReady(r.ready);
        setUser(r.user);
        if (!r.user) setStatus("off");
      })
      .catch(() => {
        setUser(null);
        setStatus(navigator.onLine ? "off" : "offline");
      });
  }, []);

  const upload = useCallback(async (json: string) => {
    const r = await api<{ updatedAt: number }>("/api/planner", "PUT", { json });
    lastJson.current = json;
    remoteAt.current = r.updatedAt;
    setLastSaved(Date.now());
  }, []);

  // 2. After logging in: merge this device with the account once
  useEffect(() => {
    if (!user || !loaded || synced) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus("connecting");
    (async () => {
      const cloud = await api<CloudDoc>("/api/planner");
      if (!alive) return;
      const local = dataRef.current;
      const localJson = serialize(local);
      const sameAccount = localStorage.getItem(SYNCED_ID_KEY) === user.id;

      if (!cloud.json) {
        await upload(localJson); // new account: save this device's plans to it
      } else if (cloud.json === localJson) {
        lastJson.current = cloud.json;
        remoteAt.current = cloud.updatedAt;
      } else if (isEmpty(local)) {
        applyRemote(cloud);
      } else if (sameAccount) {
        // Same account as before: whichever changed last wins (e.g. edits made while offline)
        const localEdited = Number(localStorage.getItem(LOCAL_EDIT_KEY) || 0);
        if (localEdited > cloud.updatedAt) await upload(localJson);
        else applyRemote(cloud);
      } else {
        const useCloud = confirm(
          "Your account already has saved plans.\n\n" +
            "OK — show the plans saved in your account (this device's plans are replaced).\n" +
            "Cancel — keep this device's plans and save them to your account instead.",
        );
        if (useCloud) applyRemote(cloud);
        else await upload(localJson);
      }
      if (!alive) return;
      localStorage.setItem(SYNCED_ID_KEY, user.id);
      setLastSaved(Date.now());
      setStatus("saved");
      setError("");
      setSynced(true);
    })().catch((e) => {
      if (!alive || loggedOutElsewhere(e)) return;
      setError(e instanceof Error ? e.message : "Couldn't load your plans.");
      setStatus(navigator.onLine ? "error" : "offline");
    });
    return () => {
      alive = false;
    };
  }, [user, loaded, synced, retry, applyRemote, upload, loggedOutElsewhere]);

  // 3. Save changes automatically (a moment after you stop typing)
  useEffect(() => {
    if (!user || !synced) return;
    const json = serialize(data);
    if (json === lastJson.current) return;
     
    setStatus(navigator.onLine ? "saving" : "offline");
    const t = setTimeout(async () => {
      saving.current = true;
      try {
        await upload(json);
        setStatus("saved");
        setError("");
      } catch (e) {
        if (loggedOutElsewhere(e)) return;
        setError(e instanceof Error ? e.message : "Couldn't save.");
        setStatus(navigator.onLine ? "error" : "offline");
      } finally {
        saving.current = false;
      }
    }, SAVE_DELAY);
    return () => clearTimeout(t);
  }, [data, user, synced, retry, upload, loggedOutElsewhere]);

  // 4. Pick up changes from your other devices: every 20 s while open, and when you come back to the app
  useEffect(() => {
    if (!user || !synced) return;
    const check = async () => {
      if (document.visibilityState !== "visible" || saving.current) return;
      // don't overwrite edits that haven't been saved yet
      if (serialize(dataRef.current) !== lastJson.current) return;
      try {
        const cloud = await api<CloudDoc>("/api/planner");
        if (cloud.json && cloud.updatedAt > remoteAt.current && cloud.json !== lastJson.current) applyRemote(cloud);
      } catch (e) {
        loggedOutElsewhere(e);
      }
    };
    const id = setInterval(check, POLL_MS);
    const onShow = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
    };
  }, [user, synced, applyRemote, loggedOutElsewhere]);

  // Offline indicator; when the connection comes back, retry whatever failed
  useEffect(() => {
    const on = () => {
      setStatus((s) => (s === "offline" ? "connecting" : s));
      setRetry((r) => r + 1);
    };
    const off = () => setStatus((s) => (s === "off" ? s : "offline"));
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const loggedIn = useCallback((u: CloudUser) => {
    setError("");
    setSynced(false);
    lastJson.current = "";
    remoteAt.current = 0;
    setUser(u);
    setSignInOpen(false);
  }, []);

  const logIn = useCallback(
    async (email: string, password: string) => {
      const r = await api<{ user: CloudUser }>("/api/auth/login", "POST", { email, password });
      loggedIn(r.user);
    },
    [loggedIn],
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      const r = await api<{ user: CloudUser }>("/api/auth/signup", "POST", { name, email, password });
      loggedIn(r.user);
    },
    [loggedIn],
  );

  const changePassword = useCallback(async (current: string, next: string) => {
    await api("/api/auth/account", "PATCH", { current, next });
  }, []);

  const logOut = useCallback(async () => {
    await api("/api/auth/logout", "POST").catch(() => {});
    // Your plans stay on this device; they merge back when you log in again.
    setUser(null);
    setSynced(false);
    setStatus("off");
    lastJson.current = "";
  }, []);

  const deleteAccount = useCallback(
    async (password: string) => {
      await api("/api/auth/account", "DELETE", { password });
      localStorage.removeItem(SYNCED_ID_KEY);
      await logOut();
    },
    [logOut],
  );

  const openSignIn = useCallback(() => setSignInOpen(true), []);
  const closeSignIn = useCallback(() => setSignInOpen(false), []);

  const value = useMemo<Ctx>(
    () => ({
      ready,
      user,
      status,
      lastSaved,
      error,
      openSignIn,
      closeSignIn,
      signInOpen,
      logIn,
      signUp,
      changePassword,
      deleteAccount,
      logOut,
    }),
    [ready, user, status, lastSaved, error, openSignIn, closeSignIn, signInOpen, logIn, signUp, changePassword, deleteAccount, logOut],
  );

  return <CloudContext.Provider value={value}>{children}</CloudContext.Provider>;
}

export function useCloud(): Ctx {
  const ctx = useContext(CloudContext);
  if (!ctx) throw new Error("useCloud must be used inside CloudProvider");
  return ctx;
}
