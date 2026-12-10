import { describe, expect, it } from "vitest";

import { Cache } from "./cache";
import {
  averageLatency,
  buildWalkSteps,
  DB_CAPACITY,
  hitRate,
  policyCurves,
  runTraffic,
  runWrites,
  WALK_CAPACITY,
  WALK_SEQUENCE,
  workloadKeys,
} from "./caching";
import { exponential, percentile, seededRng, Server, Sim, Zipf } from "./sim";

describe("the event loop", () => {
  it("runs events in time order, same-time events in schedule order", () => {
    const sim = new Sim();
    const seen: string[] = [];
    sim.schedule(5, () => seen.push("b"));
    sim.schedule(1, () => seen.push("a"));
    sim.schedule(5, () => seen.push("c"));
    sim.schedule(0, () => sim.schedule(2, () => seen.push("nested")));
    sim.run();
    expect(seen).toEqual(["a", "nested", "b", "c"]);
    expect(sim.now).toBe(5);
  });

  it("stops at the given time and resumes", () => {
    const sim = new Sim();
    const seen: number[] = [];
    for (const t of [1, 2, 3, 4]) sim.schedule(t, () => seen.push(t));
    sim.run(2.5);
    expect(seen).toEqual([1, 2]);
    sim.run();
    expect(seen).toEqual([1, 2, 3, 4]);
  });
});

describe("a server with workers and a queue", () => {
  it("runs at most `workers` jobs at once and queues the rest first in, first out", () => {
    const sim = new Sim();
    const server = new Server(sim, 2, () => 10);
    const finished: [number, number][] = [];
    for (let i = 0; i < 5; i++) server.submit(() => finished.push([i, sim.now]));
    expect(server.busy).toBe(2);
    expect(server.queued).toBe(3);
    sim.run();
    expect(finished).toEqual([
      [0, 10],
      [1, 10],
      [2, 20],
      [3, 20],
      [4, 30],
    ]);
    expect(server.busyMs).toBe(50);
  });
});

describe("random helpers", () => {
  it("exponential samples have the right mean", () => {
    const rng = seededRng(1);
    const n = 20000;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += exponential(rng, 20);
    expect(sum / n).toBeGreaterThan(19.3);
    expect(sum / n).toBeLessThan(20.7);
  });

  it("Zipf probabilities add up to 1 and sampling follows them", () => {
    const z = new Zipf(50, 1.1);
    expect(Array.from({ length: 50 }, (_, k) => z.p(k)).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(z.topShare(50)).toBe(1);
    const rng = seededRng(2);
    const counts = new Array(50).fill(0);
    for (let i = 0; i < 50000; i++) counts[z.sample(rng)]++;
    expect(Math.abs(counts[0] / 50000 - z.p(0))).toBeLessThan(0.01);
    expect(Math.abs(counts[9] / 50000 - z.p(9))).toBeLessThan(0.01);
  });

  it("uniform Zipf (s = 0) gives every key the same share", () => {
    const z = new Zipf(10, 0);
    for (let k = 0; k < 10; k++) expect(z.p(k)).toBeCloseTo(0.1, 12);
  });

  it("percentile picks the right element", () => {
    const xs = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(xs, 0.5)).toBe(50);
    expect(percentile(xs, 0.99)).toBe(99);
    expect(percentile([], 0.5)).toBe(0);
  });
});

describe("the cache", () => {
  it("LRU evicts the least recently used", () => {
    const c = new Cache<string>(2, "lru");
    c.set("a", true);
    c.set("b", true);
    c.get("a");
    expect(c.set("c", true)).toBe("b");
    expect(c.has("a")).toBe(true);
  });

  it("FIFO evicts the oldest, whatever was read", () => {
    const c = new Cache<string>(2, "fifo");
    c.set("a", true);
    c.set("b", true);
    c.get("a");
    expect(c.set("c", true)).toBe("a");
  });

  it("LFU evicts the least read, oldest use first on a tie", () => {
    const c = new Cache<string>(2, "lfu");
    c.set("a", true, 0);
    c.set("b", true, 1);
    c.get("a", 2);
    c.get("a", 3);
    c.get("b", 4);
    expect(c.set("c", true, 5)).toBe("b");
  });

  it("entries expire after the TTL", () => {
    const c = new Cache<string, number>(5, "lru", 100);
    c.set("a", 1, 0);
    expect(c.get("a", 99).hit).toBe(true);
    expect(c.get("a", 100)).toEqual({ hit: false, expired: true });
    expect(c.size).toBe(0);
  });

  it("a cache of size 0 never stores anything", () => {
    const c = new Cache<string>(0, "lru");
    expect(c.set("a", true)).toBeUndefined();
    expect(c.get("a").hit).toBe(false);
  });
});

describe("live traffic", () => {
  it("is the same run every time", () => {
    const p = { cacheSize: 100, policy: "lru" as const, skew: "strong" as const, rate: 300, shift: false };
    expect(runTraffic(p).total).toEqual(runTraffic(p).total);
  });

  it("without a cache, traffic above the database's capacity piles up", () => {
    expect(DB_CAPACITY).toBe(200);
    const slow = runTraffic({ cacheSize: 0, policy: "lru", skew: "strong", rate: 300, shift: false });
    expect(slow.total.hitRate).toBe(0);
    expect(slow.total.maxQueue).toBeGreaterThan(1000);
    expect(slow.total.p99).toBeGreaterThan(5000);
  });

  it("a cache of the hot keys takes the database back under its limit", () => {
    const fast = runTraffic({ cacheSize: 100, policy: "lru", skew: "strong", rate: 300, shift: false });
    expect(fast.total.hitRate).toBeGreaterThan(0.6);
    expect(fast.total.p99).toBeLessThan(150);
    expect(fast.total.maxQueue).toBeLessThan(20);
  });

  it("a cache barely helps when every key is equally popular", () => {
    const flat = runTraffic({ cacheSize: 100, policy: "lru", skew: "uniform", rate: 300, shift: false });
    expect(flat.total.hitRate).toBeLessThan(0.15);
  });

  it("when favourites change, LRU recovers and LFU stays stuck", () => {
    const lru = runTraffic({ cacheSize: 100, policy: "lru", skew: "strong", rate: 300, shift: true });
    const lfu = runTraffic({ cacheSize: 100, policy: "lfu", skew: "strong", rate: 300, shift: true });
    const late = (r: typeof lru) => r.frames.slice(30).reduce((s, f) => s + f.hitRate, 0) / 10;
    expect(late(lru)).toBeGreaterThan(late(lfu) + 0.1);
  });

  it("has 40 frames, each explained, the last one done", () => {
    const r = runTraffic({ cacheSize: 50, policy: "fifo", skew: "mild", rate: 150, shift: false });
    expect(r.frames).toHaveLength(40);
    expect(r.frames.every((f) => f.explanation.length > 0)).toBe(true);
    expect(r.frames.at(-1)!.done).toBe(true);
    expect(r.frames.reduce((s, f) => s + f.requests, 0)).toBe(r.total.requests);
  });
});

describe("the walkthrough", () => {
  it("tells the page's story: LFU 5 hits, LRU 3, FIFO 2", () => {
    expect(WALK_SEQUENCE.join("")).toBe("ABCABDAEFGAB");
    expect(buildWalkSteps("lfu").at(-1)!.hits).toBe(5);
    expect(buildWalkSteps("lru").at(-1)!.hits).toBe(3);
    expect(buildWalkSteps("fifo").at(-1)!.hits).toBe(2);
  });

  it("never holds more than the capacity and counts every request once", () => {
    for (const p of ["lru", "lfu", "fifo"] as const) {
      const steps = buildWalkSteps(p);
      for (const s of steps) expect(s.slots.length).toBeLessThanOrEqual(WALK_CAPACITY);
      const end = steps.at(-1)!;
      expect(end.hits + end.misses).toBe(WALK_SEQUENCE.length);
      expect(steps.filter((s) => s.phase === "evict").every((s) => s.evicted && !s.slots.some((x) => x.key === s.evicted))).toBe(true);
    }
  });
});

describe("policy curves", () => {
  it("hit rate grows with cache size and a cache of 0 never hits", () => {
    for (const w of ["zipf", "scan", "shift"] as const) {
      const curves = policyCurves(w);
      for (const pts of Object.values(curves)) {
        expect(pts[0].hitRate).toBe(0);
        for (let i = 1; i < pts.length; i++) expect(pts[i].hitRate).toBeGreaterThanOrEqual(pts[i - 1].hitRate - 0.01);
      }
    }
  });

  it("LFU beats LRU when favourites never change, LRU beats LFU when they do", () => {
    const steady = policyCurves("zipf");
    const shift = policyCurves("shift");
    const at = (pts: { size: number; hitRate: number }[]) => pts.find((p) => p.size === 100)!.hitRate;
    expect(at(steady.lfu)).toBeGreaterThan(at(steady.lru));
    expect(at(shift.lru)).toBeGreaterThan(at(shift.lfu));
    expect(at(steady.lru)).toBeGreaterThan(at(steady.fifo));
  });

  it("a scan adds requests no cache can serve", () => {
    const keys = workloadKeys("scan");
    expect(hitRate(keys, 100, "lru")).toBeLessThan(hitRate(workloadKeys("zipf"), 100, "lru"));
  });
});

describe("writes", () => {
  it("TTL-only serves many stale reads; deleting or updating on write nearly none", () => {
    const ttl = runWrites("ttlOnly", 30, 0.1);
    const del = runWrites("invalidate", 30, 0.1);
    const wt = runWrites("writeThrough", 30, 0.1);
    expect(ttl.staleRate).toBeGreaterThan(0.3);
    expect(del.staleRate).toBeLessThan(0.03);
    expect(wt.staleRate).toBeLessThan(0.01);
    // Deleting forces the next read to the database; write-through doesn't.
    expect(wt.hitRate).toBeGreaterThan(del.hitRate);
  });

  it("a shorter TTL means fewer stale reads but more database reads", () => {
    const short = runWrites("ttlOnly", 5, 0.1);
    const long = runWrites("ttlOnly", 30, 0.1);
    expect(short.staleRate).toBeLessThan(long.staleRate);
    expect(short.dbReads).toBeGreaterThan(long.dbReads);
  });
});

describe("the maths", () => {
  it("average latency = cache time + miss rate × database time", () => {
    expect(averageLatency(0)).toBe(21);
    expect(averageLatency(0.9)).toBeCloseTo(3, 12);
    expect(averageLatency(0.99)).toBeCloseTo(1.2, 12);
  });
});
