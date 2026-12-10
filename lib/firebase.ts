"use client";
import type { FirebaseApp } from "firebase/app";
import type { Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";

// NEXT_PUBLIC_ values are written into the browser bundle at build time (see .env.example).
// Firebase web config is not secret: access is protected by the Firestore rules in firestore.rules.
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/** false until the Firebase keys are added (then Google sign-in is hidden) */
export const cloudEnabled = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);

type Services = { app: FirebaseApp; auth: Auth; db: Firestore };
let services: Promise<Services> | null = null;

/** Loads Firebase only when it's needed, so it doesn't slow down the first page load */
export function firebase(): Promise<Services> {
  if (!cloudEnabled) return Promise.reject(new Error("Google sign-in isn't set up yet."));
  services ??= (async () => {
    const [{ initializeApp, getApps }, { getAuth }, { getFirestore }] = await Promise.all([
      import("firebase/app"),
      import("firebase/auth"),
      import("firebase/firestore"),
    ]);
    const app = getApps()[0] ?? initializeApp(config);
    return { app, auth: getAuth(app), db: getFirestore(app) };
  })();
  return services;
}
