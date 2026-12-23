import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { loginHref, rememberReturn, returnPath, signupHref } from "./returnTo";

beforeEach(() => {
  const store = new Map<string, string>();
  vi.useFakeTimers({ now: 1000 });
  vi.stubGlobal("window", { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("remembers the page for a day, then goes to the default", () => {
  expect(returnPath()).toBe("/chat");
  rememberReturn("/visualize/playground?mode=canvas");
  expect(returnPath()).toBe("/visualize/playground?mode=canvas");
  vi.setSystemTime(1000 + 25 * 60 * 60 * 1000);
  expect(returnPath()).toBe("/chat");
});

it("never returns a stored path off this site", () => {
  rememberReturn("//evil.com");
  expect(returnPath()).toBe("/chat");
});

it("links with the page to come back to, when there is one", () => {
  expect(loginHref("/a?b=c")).toBe("/login?next=%2Fa%3Fb%3Dc");
  expect(signupHref(null)).toBe("/signup");
});
