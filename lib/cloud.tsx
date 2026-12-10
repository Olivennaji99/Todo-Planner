"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cloudEnabled, firebase } from "./firebase";
import { normalize, usePlanner } from "./store";
import type { Data } from "./types";

export type CloudUser = { uid: string; name: string; email: string; photo: string | null };
export type CloudStatus = "off" | "connecting" | "saving" | "saved" | "offline" | "error";

type Ctx = {
  enabled: boolean;
  /** undefined = still checking whether you're signed in */
  user: CloudUser | null | undefined;
  status: CloudStatus;
  lastSaved: number | null;
  error: string;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

const CloudContext = createContext<Ctx | null>(null);

const SYNCED_UID_KEY = "skyplan-synced-uid"; // which account this device last synced with
const LOCAL_EDIT_KEY = "skyplan-local-edited"; // when plans were last changed on this device
const SAVE_DELAY = 1200;

type CloudDoc = { json: string; updatedAt: number };

const isEmpty = (d: Data) => !d.goals.length && !d.targets.length && !d.tasks.length;
const serialize = (d: Data) => JSON.stringify(normalize(d));

function friendlyError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "";
  if (code === "auth/unauthorized-domain")
    return "This web address isn't allowed to use Google sign-in yet. Add it under Firebase → Authentication → Settings → Authorized domains.";
  if (code === "auth/network-request-failed") return "No internet connection. Try again when you're online.";
  if (code === "permission-denied")
    return "Your account couldn't save. Check that the Firestore rules from firestore.rules are published.";
  return e instanceof Error ? e.message : "Something went wrong with Google sign-in.";
}

export function CloudProvider({ children }: { children: ReactNode }) {
  const { data, loaded, replaceAll } = usePlanner();
  const [user, setUser] = useState<CloudUser | null | undefined>(cloudEnabled ? undefined : null);
  const [status, setStatus] = useState<CloudStatus>(cloudEnabled ? "connecting" : "off");
  const [lastSaved, setLastSaved] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false); // first cloud ↔ device merge done for this user
  const readyRef = useRef(false);
  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  const lastJson = useRef<string>(""); // what the cloud copy holds, as far as we know
  const dataRef = useRef(data);
  const applyingRemote = useRef(false);
  const seenFirstLoad = useRef(false);
  const [retry, setRetry] = useState(0);

  const replaceAllRef = useRef(replaceAll);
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

  const applyRemote = useCallback(
    (doc: CloudDoc) => {
      lastJson.current = doc.json;
      if (serialize(dataRef.current) === doc.json) return;
      applyingRemote.current = true;
      replaceAllRef.current(JSON.parse(doc.json) as Data);
    },
    [],
  );

  // 1. Watch sign-in state
  useEffect(() => {
    if (!cloudEnabled) return;
    let unsub = () => {};
    let alive = true;
    firebase()
      .then(async ({ auth }) => {
        const { onAuthStateChanged, getRedirectResult } = await import("firebase/auth");
        getRedirectResult(auth).catch((e) => alive && setError(friendlyError(e)));
        unsub = onAuthStateChanged(auth, (u) => {
          if (!alive) return;
          setReady(false);
          lastJson.current = "";
          setUser(
            u ? { uid: u.uid, name: u.displayName ?? "", email: u.email ?? "", photo: u.photoURL ?? null } : null,
          );
          if (!u) setStatus("off");
        });
      })
      .catch((e) => {
        if (!alive) return;
        setError(friendlyError(e));
        setUser(null);
        setStatus("error");
      });
    return () => {
      alive = false;
      unsub();
    };
  }, []);

  // 2. When signed in: merge once, then keep in step with your other devices
  useEffect(() => {
    if (!user || !loaded) return;
    let alive = true;
    let unsub = () => {};
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus("connecting");

    (async () => {
      const { db } = await firebase();
      const { doc, getDoc, setDoc, onSnapshot } = await import("firebase/firestore");
      const ref = doc(db, "planners", user.uid);
      const snap = await getDoc(ref);
      if (!alive) return;

      const local = dataRef.current;
      const localJson = serialize(local);
      const cloud = snap.exists() ? (snap.data() as CloudDoc) : null;
      const sameAccount = localStorage.getItem(SYNCED_UID_KEY) === user.uid;

      if (!cloud) {
        // First sign-in with this account: save this device's plans to it
        await setDoc(ref, { json: localJson, updatedAt: Date.now() } satisfies CloudDoc);
        lastJson.current = localJson;
      } else if (cloud.json === localJson) {
        lastJson.current = cloud.json;
      } else if (isEmpty(local)) {
        applyRemote(cloud);
      } else if (sameAccount) {
        // Same account as before: whichever changed last wins (e.g. edits made while offline)
        const localEdited = Number(localStorage.getItem(LOCAL_EDIT_KEY) || 0);
        if (localEdited > cloud.updatedAt) {
          await setDoc(ref, { json: localJson, updatedAt: Date.now() } satisfies CloudDoc);
          lastJson.current = localJson;
        } else applyRemote(cloud);
      } else {
        const useCloud = confirm(
          "Your Google account already has saved plans.\n\n" +
            "OK — load the plans saved in your account (this device's plans are replaced).\n" +
            "Cancel — keep this device's plans and save them to your account instead.",
        );
        if (useCloud) applyRemote(cloud);
        else {
          await setDoc(ref, { json: localJson, updatedAt: Date.now() } satisfies CloudDoc);
          lastJson.current = localJson;
        }
      }
      if (!alive) return;
      localStorage.setItem(SYNCED_UID_KEY, user.uid);
      setLastSaved(Date.now());
      setStatus("saved");
      setReady(true);

      // Live updates from your other devices
      unsub = onSnapshot(ref, (s) => {
        if (!s.exists() || s.metadata.hasPendingWrites) return;
        const remote = s.data() as CloudDoc;
        if (remote.json !== lastJson.current) applyRemote(remote);
      });
    })().catch((e) => {
      if (!alive) return;
      setError(friendlyError(e));
      setStatus(navigator.onLine ? "error" : "offline");
    });

    return () => {
      alive = false;
      unsub();
    };
  }, [user, loaded, applyRemote, retry]);

  // 3. Save changes automatically (a moment after you stop typing)
  useEffect(() => {
    if (!user || !ready) return;
    const json = serialize(data);
    if (json === lastJson.current) return;
     
    setStatus(navigator.onLine ? "saving" : "offline");
    const t = setTimeout(async () => {
      try {
        const { db } = await firebase();
        const { doc, setDoc } = await import("firebase/firestore");
        lastJson.current = json;
        await setDoc(doc(db, "planners", user.uid), { json, updatedAt: Date.now() } satisfies CloudDoc);
        setLastSaved(Date.now());
        setStatus("saved");
        setError("");
      } catch (e) {
        lastJson.current = "";
        setError(friendlyError(e));
        setStatus("error");
      }
    }, SAVE_DELAY);
    return () => clearTimeout(t);
  }, [data, user, ready]);

  // Online / offline indicator
  useEffect(() => {
    const on = () => {
      setStatus((s) => (s === "offline" ? "saving" : s));
      if (!readyRef.current) setRetry((r) => r + 1); // finish the first sync if it failed while offline
    };
    const off = () => setStatus((s) => (s === "off" ? s : "offline"));
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const signIn = useCallback(async () => {
    setError("");
    try {
      const { auth } = await firebase();
      const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } = await import("firebase/auth");
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      // The installed app (home-screen) can't open popups reliably: use a full-page redirect there
      const standalone = matchMedia("(display-mode: standalone)").matches;
      if (standalone) return signInWithRedirect(auth, provider);
      try {
        await signInWithPopup(auth, provider);
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
          await signInWithRedirect(auth, provider);
        } else throw e;
      }
    } catch (e) {
      setError(friendlyError(e));
    }
  }, []);

  const signOut = useCallback(async () => {
    const { auth } = await firebase();
    const { signOut: out } = await import("firebase/auth");
    await out(auth);
    // Your plans stay on this device too; they'll merge back when you sign in again.
  }, []);

  const value = useMemo<Ctx>(
    () => ({ enabled: cloudEnabled, user, status, lastSaved, error, signIn, signOut }),
    [user, status, lastSaved, error, signIn, signOut],
  );

  return <CloudContext.Provider value={value}>{children}</CloudContext.Provider>;
}

export function useCloud(): Ctx {
  const ctx = useContext(CloudContext);
  if (!ctx) throw new Error("useCloud must be used inside CloudProvider");
  return ctx;
}
