"use client";
import { useCallback, useLayoutEffect, useState } from "react";
import { THEME_KEY } from "./theme-script";

export type Theme = "light" | "dark";

function stored(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === "dark" || t === "light") return t;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

function apply(t: Theme) {
  document.documentElement.classList.toggle("dark", t === "dark");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#0b1220" : "#0ea5e9");
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>("light");

  // Re-apply after hydration (React's dev remount clears the class the head script set)
  useLayoutEffect(() => {
    const t = stored();
    apply(t);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setThemeState(t);
  }, []);

  const setTheme = useCallback((t: Theme) => {
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      /* private mode */
    }
    apply(t);
    setThemeState(t);
    window.dispatchEvent(new CustomEvent("skyplan-theme", { detail: t }));
  }, []);

  // Keep several toggles (nav + settings) in step
  useLayoutEffect(() => {
    const on = (e: Event) => setThemeState((e as CustomEvent<Theme>).detail);
    window.addEventListener("skyplan-theme", on);
    return () => window.removeEventListener("skyplan-theme", on);
  }, []);

  return [theme, setTheme];
}
