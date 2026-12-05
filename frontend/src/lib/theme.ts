// Light / dark theme.
//
// The `dark` class on <html> is the single source of truth. index.html sets it
// before first paint (saved choice, else the device setting); this module keeps
// it in sync afterwards and lets React components read and change it.

import * as React from "react";

export type Theme = "light" | "dark";

const KEY = "theme";
const media = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null);

/** The theme the user picked, or null when they haven't and the device decides. */
export function savedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

export const systemTheme = (): Theme => (media()?.matches ? "dark" : "light");

export const currentTheme = (): Theme =>
  typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light";

function apply(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#030712" : "#f5f7fa");
}

/** Pick a theme and remember it, so it wins over the device setting from now on. */
export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  apply(theme);
}

export const toggleTheme = () => setTheme(currentTheme() === "dark" ? "light" : "dark");

/** Follow the device setting live while the user hasn't picked a theme. Call once at startup. */
export function followSystemTheme(): () => void {
  const mq = media();
  if (!mq) return () => {};
  const onChange = () => {
    if (savedTheme() === null) apply(systemTheme());
  };
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/**
 * The theme on screen right now. Components that paint colours themselves
 * (canvas, data-URL images) put this in their effect deps so they repaint
 * when the theme changes.
 */
export function useTheme(): Theme {
  return React.useSyncExternalStore(subscribe, currentTheme, () => "dark");
}
