import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The account's rows as a small fake of Supabase; `gate` holds back the next select.
const db = vi.hoisted(() => ({ rows: new Map<string, string>(), fail: false, gate: null as Promise<void> | null }));
vi.mock("../supabaseClient", () => {
  const res = (data: unknown) => (db.fail ? { data: null, error: new Error("down") } : { data, error: null });
  return {
    supabase: {
      from: () => ({
        select: async () => {
          const rows = [...db.rows].map(([topic_id, done_at]) => ({ topic_id, done_at }));
          await db.gate;
          return res(rows);
        },
        upsert: async (rows: { topic_id: string; done_at: string }[]) => {
          if (!db.fail) for (const r of rows) db.rows.set(r.topic_id, r.done_at);
          return res(null);
        },
        delete: () => ({
          in: async (_: string, ids: string[]) => {
            if (!db.fail) for (const id of ids) db.rows.delete(id);
            return res(null);
          },
        }),
      }),
    },
  };
});

import { allVisualizations } from "../../components/homepage/catalog";
import { setAccountId } from "./account";
import { forgetStudyCopy, mergeStudy, pushStudy, setDone, syncStudy } from "./study";
import { continueWith, TOPIC_SECTIONS, topicPlace } from "./topics";

let store: Map<string, string>;
const mine = () => JSON.parse(store.get("cq.study.v1.u.u1") ?? "{}");
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
  db.rows = new Map();
  db.fail = false;
  db.gate = null;
  setAccountId("u1");
});
afterEach(() => {
  setAccountId(null);
  vi.unstubAllGlobals();
});

describe("study progress", () => {
  it("keeps nothing for a guest", () => {
    setAccountId(null);
    setDone("trie", true);
    expect(store.size).toBe(0);
  });

  it("saves a marked topic and deletes an unmarked one", async () => {
    setDone("trie", true);
    await pushStudy();
    expect([...db.rows.keys()]).toEqual(["trie"]);
    expect(mine().trie.dirty).toBeUndefined();
    setDone("trie", false);
    await pushStudy();
    expect(db.rows.size).toBe(0);
    expect(mine()).toEqual({});
  });

  it("keeps changes made while the account can't be reached, and saves them later", async () => {
    db.rows.set("heap", new Date(5).toISOString());
    await syncStudy();
    db.fail = true;
    setDone("trie", true);
    setDone("heap", false);
    await pushStudy();
    expect(mine().trie.dirty).toBe(true);
    db.fail = false;
    await syncStudy();
    expect([...db.rows.keys()]).toEqual(["trie"]);
    expect(Object.keys(mine())).toEqual(["trie"]);
  });

  it("follows changes made on another device", () => {
    const merged = mergeStudy([{ topic_id: "heap", done_at: new Date(7).toISOString() }], { trie: { done: true, at: 1 } });
    expect(merged).toEqual({ heap: { done: true, at: 7 } });
  });

  it("doesn't lose a topic marked while a sync is waiting for the account", async () => {
    let open = () => {};
    db.gate = new Promise((r) => (open = r));
    const sync = syncStudy();
    await Promise.resolve();
    setDone("trie", true);
    const push = pushStudy();
    open();
    await Promise.all([sync, push]);
    expect(mine().trie.done).toBe(true);
    expect(db.rows.has("trie")).toBe(true);
  });

  it("forgets the copy on sign-out only when everything is saved", async () => {
    setDone("trie", true);
    forgetStudyCopy("u1");
    expect(mine().trie).toBeDefined();
    await pushStudy();
    forgetStudyCopy("u1");
    expect(mine()).toEqual({});
  });
});

describe("tracked topics", () => {
  it("counts every catalogue page once, except the two practice tools", () => {
    const keys = TOPIC_SECTIONS.flatMap((s) => s.topics.map((t) => t.key));
    const expected = allVisualizations.map((v) => v.key).filter((k) => k !== "playground" && k !== "designProblems");
    expect([...keys].sort()).toEqual([...expected].sort());
    // The database only accepts ids of this shape.
    for (const k of keys) expect(k).toMatch(/^[A-Za-z0-9/_.-]{1,120}$/);
    expect(topicPlace("playground")).toBeNull();
  });

  it("continues after the last topic marked, wraps in the section, then moves on", () => {
    const at = (...keys: string[]) => continueWith(new Map(keys.map((k, i) => [k, i + 1])))?.topic.key;
    expect(at()).toBe("arraysHashing");
    expect(at("arraysHashing", "treesPattern")).toBe("triesPattern");
    expect(at("bitsPattern")).toBe("arraysHashing");
    expect(at(...TOPIC_SECTIONS[1].topics.map((t) => t.key))).toBe("arraysHashing");
    expect(at(...TOPIC_SECTIONS.flatMap((s) => s.topics.map((t) => t.key)))).toBeUndefined();
  });
});
