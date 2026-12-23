import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The account's rows, as the mocked Supabase holds them, and every upsert sent.
const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], upserts: [] as Record<string, unknown>[][], fail: false }));

vi.mock("../../supabaseClient", () => ({
  supabase: {
    from: () => ({
      select: async () => (db.fail ? { data: null, error: new Error("down") } : { data: db.rows, error: null }),
      upsert: async (rows: Record<string, unknown>[]) => {
        if (db.fail) return { data: null, error: new Error("down") };
        db.upserts.push(rows);
        return { data: null, error: null };
      },
    }),
  },
}));

import { setAccountId } from "../../progress/account";
import { safeReturnPath } from "../../returnTo";
import { starterCanvas } from "../canvas/model";
import { encodeCanvas } from "../canvas/share";
import { forgetAccountCopy, loadDraft, mergeProgress, pushDirty, recordSubmit, saveDraft, statusOf, syncProblems, type ProblemRow } from "./progress";

const GUEST = "cq.designProblems.v1";
const MINE = "cq.designProblems.v1.u.u1";

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
  db.rows = [];
  db.upserts = [];
  db.fail = false;
  setAccountId(null);
});
afterEach(() => {
  setAccountId(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const get = (k: string) => JSON.parse(store.get(k) ?? "null");
const draft = (c: string) => ({ c, roles: {} });

describe("mergeProgress", () => {
  it("keeps accepted from any source and the newest draft", () => {
    const rows: ProblemRow[] = [{ problem_id: "url", status: "tried", draft: draft("old"), updated_at: new Date(1000).toISOString() }];
    const out = mergeProgress(rows, { url: { status: "accepted", draft: draft("new"), at: 5000 } }, {});
    expect(out.url).toEqual({ status: "accepted", draft: draft("new"), at: 5000, dirty: true });
  });

  it("leaves an entry clean when it matches the account", () => {
    const rows: ProblemRow[] = [{ problem_id: "url", status: "accepted", draft: draft("a"), updated_at: new Date(9000).toISOString() }];
    const out = mergeProgress(rows, { url: { status: "tried", draft: draft("a"), at: 1000 } }, {});
    expect(out.url.dirty).toBeUndefined();
    expect(out.url.status).toBe("accepted");
  });

  it("brings guest progress in, and a newer account draft beats an old guest one", () => {
    const rows: ProblemRow[] = [{ problem_id: "cat", status: null, draft: draft("acct"), updated_at: new Date(9000).toISOString() }];
    const out = mergeProgress(rows, {}, { cat: { draft: draft("guest") }, url: { status: "tried" } });
    expect(out.cat.draft).toEqual(draft("acct"));
    expect(out.url).toEqual({ status: "tried", dirty: true });
  });

  it("ignores key order in roles, which the database does not keep", () => {
    const rows: ProblemRow[] = [{ problem_id: "url", status: "tried", draft: { c: "x", roles: { b: "db", a: "app" } }, updated_at: new Date(9000).toISOString() }];
    const out = mergeProgress(rows, { url: { status: "tried", draft: { c: "x", roles: { a: "app", b: "db" } }, at: 1000 } }, {});
    expect(out.url.dirty).toBeUndefined();
  });

  it("drops ids the database would refuse", () => {
    expect(mergeProgress([], { "Bad Id!": { status: "tried" } }, {})).toEqual({});
  });
});

describe("signed out", () => {
  it("keeps progress under the guest key and never calls the account", async () => {
    recordSubmit("url", true);
    recordSubmit("url", false);
    expect(statusOf("url")).toBe("accepted");
    expect(get(GUEST).url.dirty).toBeUndefined();
    await pushDirty();
    expect(db.upserts).toEqual([]);
  });
});

describe("signed in", () => {
  it("moves guest progress into the account on sign-in, then clears the guest copy", async () => {
    recordSubmit("url", true);
    setAccountId("u1");
    await syncProblems();
    expect(store.has(GUEST)).toBe(false);
    expect(db.upserts).toEqual([[{ problem_id: "url", status: "accepted", draft: null }]]);
    expect(get(MINE).url).toEqual({ status: "accepted" });
    expect(statusOf("url")).toBe("accepted");
  });

  it("pushes a change a moment later and clears its dirty flag", async () => {
    vi.useFakeTimers();
    setAccountId("u1");
    recordSubmit("cat", false);
    expect(get(MINE).cat.dirty).toBe(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(db.upserts).toEqual([[{ problem_id: "cat", status: "tried", draft: null }]]);
    expect(get(MINE).cat.dirty).toBeUndefined();
  });

  it("keeps a change dirty while the account cannot be reached, and sends it once it can", async () => {
    setAccountId("u1");
    db.fail = true;
    recordSubmit("cat", true);
    await pushDirty();
    expect(get(MINE).cat.dirty).toBe(true);
    db.fail = false;
    await pushDirty();
    expect(db.upserts).toEqual([[{ problem_id: "cat", status: "accepted", draft: null }]]);
    expect(get(MINE).cat.dirty).toBeUndefined();
  });

  it("leaves guest progress alone while the account cannot be reached, and merges it once it can", async () => {
    recordSubmit("url", false);
    db.rows = [{ problem_id: "url", status: null, draft: draft("acct"), updated_at: new Date().toISOString() }];
    setAccountId("u1");
    db.fail = true;
    expect(await syncProblems()).toBe(false);
    expect(store.has(MINE)).toBe(false);
    expect(get(GUEST).url).toEqual({ status: "tried" });
    db.fail = false;
    expect(await syncProblems()).toBe(true);
    expect(store.has(GUEST)).toBe(false);
    // The account's draft survives; only the status was new.
    expect(db.upserts).toEqual([[{ problem_id: "url", status: "tried", draft: draft("acct") }]]);
  });

  it("does not count reopening a problem as a newer draft", async () => {
    const cd = starterCanvas();
    db.rows = [{ problem_id: "url", status: null, draft: { c: encodeCanvas(cd), roles: {} }, updated_at: new Date().toISOString() }];
    setAccountId("u1");
    await syncProblems();
    const loaded = loadDraft("url");
    expect(loaded).not.toBeNull();
    saveDraft("url", loaded!);
    expect(get(MINE).url.dirty).toBeUndefined();
  });

  it("forgets the account's copy on sign-out unless some of it is unsaved", async () => {
    setAccountId("u1");
    db.fail = true;
    recordSubmit("url", true);
    await pushDirty();
    forgetAccountCopy("u1");
    expect(store.has(MINE)).toBe(true);
    db.fail = false;
    await pushDirty();
    forgetAccountCopy("u1");
    expect(store.has(MINE)).toBe(false);
  });
});

describe("safeReturnPath", () => {
  it("accepts paths on this site only", () => {
    expect(safeReturnPath("/visualize/system-design?p=url")).toBe("/visualize/system-design?p=url");
    for (const bad of ["/\t/evil.com", "/\n/evil.com", "/a b", "//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "", null]) expect(safeReturnPath(bad)).toBeNull();
  });
});
