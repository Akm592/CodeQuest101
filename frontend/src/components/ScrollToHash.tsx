// Scroll handling for the whole app. React Router (with <Routes>, not a data
// router) neither scrolls to `#hash` targets nor restores scroll positions, so
// this does both:
//
//  - A new navigation (a link or navigate()) starts at the top of the page, or
//    at the `#hash` target when there is one.
//  - Back and forward (and reload) put you back where you were on that page.
//    Before this, every navigation scrolled to the top, so pressing the mouse's
//    back button from a visualizer dropped you at the top of the home page.
//  - A navigation that only changes in-page state (an open category, a search)
//    can pass `state: { keepScroll: true }` to stay put.
//
// Positions are saved per history entry (location.key) in sessionStorage, so
// they survive a reload of the same tab.
//
// It also turns plain <a href="/…"> clicks inside page text (the ML pages'
// cross-links) into router navigations. Without that, each one reloaded the
// whole app, started a fresh history, and the Back button had nothing to go
// back to.

import * as React from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";

const STORE = "cq:scroll";
/** useLayoutEffect in the browser; plain useEffect when prerendering, where layout effects only warn. */
const useClientLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;
/** How long to keep trying to restore while lazy content loads in. */
const RESTORE_FRAMES = 150;

function readAll(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

function save(key: string, y: number) {
  try {
    const all = readAll();
    all[key] = Math.round(y);
    // Keep the store small: only the most recent entries matter for back/forward.
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 50))) delete all[k];
    sessionStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    // Private mode or storage full: restoring is a nicety, never an error.
  }
}

export const ScrollToHash: React.FC = () => {
  const location = useLocation();
  const navType = useNavigationType();
  const { pathname, search, hash } = location;
  // Every freshly loaded document's first entry has the key "default", so
  // store those by URL instead, or they would all share one saved position.
  const key = location.key === "default" ? `default:${pathname}${search}` : location.key;
  const keepScroll = (location.state as { keepScroll?: boolean } | null)?.keepScroll === true;

  // The last scroll position the user had on the current entry. Updated by
  // scroll events rather than read when leaving, because by then the next
  // page's DOM may already have shrunk the document and clamped scrollY.
  const lastY = React.useRef(typeof window === "undefined" ? 0 : window.scrollY);

  const navigate = useNavigate();
  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const raw = a.getAttribute("href");
      if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return;
      const url = new URL(a.href);
      if (url.origin !== window.location.origin) return;
      e.preventDefault();
      navigate(url.pathname + url.search + url.hash);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [navigate]);

  React.useEffect(() => {
    const prev = window.history.scrollRestoration;
    // The browser's own restoration fires before the new route has rendered,
    // then this component would fight it. Take over completely.
    window.history.scrollRestoration = "manual";
    const onScroll = () => {
      lastY.current = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.history.scrollRestoration = prev;
    };
  }, []);

  // Save the position of the entry being left, and on reload or tab close.
  useClientLayoutEffect(() => {
    const onHide = () => save(key, lastY.current);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      save(key, lastY.current);
    };
  }, [key]);

  React.useEffect(() => {
    let raf = 0;
    let frames = 0;
    let cancelled = false;
    const stop = () => {
      cancelled = true;
    };
    // If the user starts scrolling while we are still restoring, let them win.
    const userEvents = ["wheel", "touchstart", "keydown", "mousedown"] as const;
    userEvents.forEach((e) => window.addEventListener(e, stop, { passive: true, once: true }));
    const cleanup = () => {
      cancelAnimationFrame(raf);
      userEvents.forEach((e) => window.removeEventListener(e, stop));
    };

    const saved = navType === "POP" ? readAll()[key] : undefined;

    if (saved !== undefined) {
      // Back/forward/reload: the page may still be loading its sections, so
      // keep scrolling as far as it allows until the saved position fits.
      const restore = () => {
        if (cancelled) return;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        window.scrollTo({ top: Math.min(saved, Math.max(0, max)), behavior: "auto" });
        lastY.current = window.scrollY;
        if (max >= saved || frames++ >= RESTORE_FRAMES) return;
        raf = requestAnimationFrame(restore);
      };
      raf = requestAnimationFrame(restore);
      return cleanup;
    }

    if (keepScroll) return cleanup;

    if (!hash) {
      window.scrollTo({ top: 0, behavior: "auto" });
      lastY.current = 0;
      return cleanup;
    }

    // The target section may not be mounted on the first frame after a route
    // change (HomePage renders its sections through motion wrappers), so retry
    // for a few frames before giving up rather than scrolling to nothing.
    const tryScroll = () => {
      if (cancelled) return;
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (el) {
        // `auto`, not `smooth`: this fires on navigation, and animating a
        // multi-thousand-pixel jump reads as the page falling over.
        el.scrollIntoView({ behavior: "auto", block: "start" });
        lastY.current = window.scrollY;
        return;
      }
      if (frames++ < 30) raf = requestAnimationFrame(tryScroll);
    };
    raf = requestAnimationFrame(tryScroll);
    return cleanup;
    // `key` changes on every navigation, including ones to the same URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search, hash, key, navType]);

  return null;
};

export default ScrollToHash;
