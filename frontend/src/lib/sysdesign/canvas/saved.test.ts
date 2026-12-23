import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../supabaseClient", () => ({ supabase: {} }));

import { forgetLastCanvas, keepLastCanvas, lastCanvas, saveError } from "./saved";

const saved = { id: "d1", name: "Mine", updated_at: "2026-12-23T00:00:00+00:00" };
let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.useFakeTimers({ now: 1000 });
  vi.stubGlobal("window", {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the last canvas", () => {
  it("comes back with the saved design it belongs to", () => {
    keepLastCanvas("u1", "new", { saved, base: "old" });
    expect(lastCanvas("u1")).toEqual({ c: "new", base: "old", saved, at: 1000 });
  });

  it("is kept apart for each account and for guests", () => {
    keepLastCanvas("u1", "a", { saved, base: "a" });
    expect(lastCanvas(null)).toBeNull();
    expect(lastCanvas("u2")).toBeNull();
  });

  it("moves a guest's canvas into the account on sign-in, once", () => {
    keepLastCanvas(null, "guest", { saved: null, base: "" });
    expect(lastCanvas("u1")?.c).toBe("guest");
    expect(lastCanvas("u1")?.c).toBe("guest");
    expect(lastCanvas(null)).toBeNull();
  });

  it("keeps the account's canvas when it is newer than the guest's", () => {
    keepLastCanvas(null, "guest", { saved: null, base: "" });
    vi.setSystemTime(2000);
    keepLastCanvas("u1", "mine", { saved, base: "" });
    expect(lastCanvas("u1")?.c).toBe("mine");
  });

  it("is forgotten on sign-out only when nothing in it is unsaved", () => {
    keepLastCanvas("u1", "changed", { saved, base: "old" });
    forgetLastCanvas("u1");
    expect(lastCanvas("u1")?.c).toBe("changed");
    keepLastCanvas("u1", "same", { saved, base: "same" });
    forgetLastCanvas("u1");
    expect(lastCanvas("u1")).toBeNull();
  });

  it("ignores damaged storage", () => {
    store.set("cq.playgroundCanvas.v1", "{nope");
    expect(lastCanvas(null)).toBeNull();
    store.set("cq.playgroundCanvas.v1", JSON.stringify({ c: "x", saved: { id: 1 } }));
    expect(lastCanvas(null)).toEqual({ c: "x", base: "", saved: null, at: 0 });
  });
});

it("names the row limit when that is why a save failed", () => {
  expect(saveError("row limit reached (50)")).toMatch(/50 saved designs/);
  expect(saveError("timeout")).toMatch(/Try again/);
});
