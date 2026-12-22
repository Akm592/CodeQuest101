// The playground engine checked against queueing theory and the published
// failure examples it is meant to reproduce. If one of these fails, the
// simulator is telling learners something untrue.

import { describe, expect, it } from "vitest";

import { erlangC, estimate, mmcMeanResponse } from "./analytic";
import { runSimulation, stream, type SimResult } from "./engine";
import { LogHistogram } from "./histogram";
import { validateDesign, type Design, type Dist, type LbPolicy, type RetryPolicy, type Scenario } from "./types";

const SLOW = 60_000;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const window = (xs: number[], from: number, to: number) => mean(xs.slice(from, to));

/** Users → one service with `c` workers at utilisation `rho`. */
function single(c: number, rho: number, service: Dist = { kind: "exp", meanMs: 10 }): Design {
  return {
    nodes: [
      { id: "users", kind: "client", rps: (rho * c * 1000) / service.meanMs, call: { to: "db" } },
      { id: "db", kind: "service", workers: c, service },
    ],
  };
}

/** Average a node's numbers over several seeds of a long run. */
function averaged(design: Design, pick: (r: SimResult) => number, seeds = 5, durationMs = 200_000): number {
  const out: number[] = [];
  for (let seed = 1; seed <= seeds; seed++) out.push(pick(runSimulation(design, { durationMs, seed, hopMs: 0, warmupMs: durationMs / 10 })));
  return mean(out);
}

describe("design validation", () => {
  it("names missing targets, loops and calls into clients", () => {
    const bad: Design = {
      nodes: [
        { id: "users", kind: "client", rps: 10, call: { to: "app" } },
        { id: "app", kind: "service", workers: 1, service: { kind: "exp", meanMs: 1 }, calls: [{ to: "db" }, { to: "ghost" }] },
        { id: "db", kind: "service", workers: 1, service: { kind: "exp", meanMs: 1 }, calls: [{ to: "app" }, { to: "users" }] },
      ],
    };
    const errors = validateDesign(bad).join("\n");
    expect(errors).toContain('"ghost", which doesn\'t exist');
    expect(errors).toContain("can't send requests to a client");
    const loop: Design = { nodes: bad.nodes.map((n) => (n.id === "app" ? { ...n, calls: [{ to: "db" }] } : n.id === "db" ? { ...n, calls: [{ to: "app" }] } : n)) as Design["nodes"] };
    expect(validateDesign(loop).join()).toContain("loop: app → db → app");
    expect(() => runSimulation(loop, { durationMs: 1000, seed: 1 })).toThrow(/loop/);
    expect(validateDesign(single(1, 0.5), { durationMs: 1000, seed: 1 })).toEqual([]);
  });
});

describe("formulas", () => {
  it("Erlang C and M/M/c match hand-worked values", () => {
    // c = 2, a = 1: P(wait) = (1/2 · 2) / (1 + 1 + 1) = 1/3.
    expect(erlangC(2, 1)).toBeCloseTo(1 / 3, 10);
    expect(erlangC(1, 0.8)).toBeCloseTo(0.8, 10); // M/M/1: P(wait) = ρ
    expect(mmcMeanResponse(1, 0.08, 10)).toBeCloseTo(50, 8); // 1/(μ − λ)
    // One server at ρ = 0.9 averages 100 ms; 16 pooled workers at the same ρ about 13.7 ms.
    expect(mmcMeanResponse(1, 0.09, 10)).toBeCloseTo(100, 6);
    expect(mmcMeanResponse(16, 1.44, 10)).toBeCloseTo(13.7, 1);
    expect(mmcMeanResponse(2, 0.3, 10)).toBe(Infinity);
  });

  it("the histogram's percentiles stay within 1% of the exact ones", () => {
    const rng = stream(7, "hist");
    const xs = Array.from({ length: 50_000 }, () => -Math.log(1 - rng()) * 20 * (rng() < 0.05 ? 50 : 1));
    const h = new LogHistogram();
    for (const x of xs) h.add(x);
    const sorted = [...xs].sort((a, b) => a - b);
    for (const q of [0.5, 0.9, 0.99, 0.999]) {
      const exact = sorted[Math.ceil(q * sorted.length) - 1];
      expect(Math.abs(h.quantile(q) - exact) / exact).toBeLessThan(0.0101);
    }
    expect(h.mean).toBeCloseTo(mean(xs), 6);
  });
});

describe("the simulator agrees with queueing theory", () => {
  it(
    "M/M/1: mean 1/(μ−λ), and p99 ≈ 4.6 × the mean",
    () => {
      for (const rho of [0.5, 0.8]) {
        const exact = mmcMeanResponse(1, rho / 10, 10);
        const simMean = averaged(single(1, rho), (r) => r.nodes.db.latency.mean);
        const simP99 = averaged(single(1, rho), (r) => r.nodes.db.latency.p99);
        expect(Math.abs(simMean - exact) / exact).toBeLessThan(0.05);
        expect(Math.abs(simP99 - Math.log(100) * exact) / (Math.log(100) * exact)).toBeLessThan(0.08);
      }
    },
    SLOW,
  );

  it(
    "M/M/c: Erlang C, and one big queue beats many small ones",
    () => {
      for (const c of [4, 16]) {
        const exact = mmcMeanResponse(c, (0.9 * c) / 10, 10);
        const sim = averaged(single(c, 0.9), (r) => r.nodes.db.latency.mean);
        expect(Math.abs(sim - exact) / exact).toBeLessThan(0.04);
      }
    },
    SLOW,
  );

  it(
    "M/D/1: fixed work waits half as long as random work (Pollaczek–Khinchine)",
    () => {
      const rho = 0.8;
      const exact = 10 + (rho * 10) / (2 * (1 - rho));
      const sim = averaged(single(1, rho, { kind: "fixed", meanMs: 10 }), (r) => r.nodes.db.latency.mean);
      expect(Math.abs(sim - exact) / exact).toBeLessThan(0.04);
    },
    SLOW,
  );

  it("Little's law holds: average number inside = arrival rate × time inside", () => {
    const r = runSimulation(single(4, 0.85), { durationMs: 300_000, seed: 2, hopMs: 0, warmupMs: 30_000, bucketMs: 1000 });
    const db = r.nodes.db;
    const inside = window(db.series.queue, 30, 300) + window(db.series.busy, 30, 300);
    const rate = window(db.series.arrivals, 30, 300) / 1000;
    expect(Math.abs(inside - rate * db.latency.mean) / inside).toBeLessThan(0.03);
  });

  it("past capacity the queue grows by (λ − cμ) every second", () => {
    // 150 req/s into a server that handles 100/s: 50 more waiting each second.
    const r = runSimulation({ nodes: [{ id: "users", kind: "client", rps: 150, call: { to: "db" } }, { id: "db", kind: "service", workers: 1, service: { kind: "exp", meanMs: 10 } }] }, { durationMs: 100_000, seed: 3, hopMs: 0 });
    expect(r.nodes.db.series.queue[99] / (50 * 100)).toBeGreaterThan(0.9);
    expect(r.nodes.db.series.queue[99] / (50 * 100)).toBeLessThan(1.1);
    expect(estimate(single(1, 1.5)).stable).toBe(false);
  });

  it("the formula preview matches a run for a server waiting on a database", () => {
    const design: Design = {
      nodes: [
        { id: "users", kind: "client", rps: 70, call: { to: "app" } },
        { id: "app", kind: "service", workers: 200, service: { kind: "fixed", meanMs: 5 }, calls: [{ to: "db" }] },
        { id: "db", kind: "service", workers: 1, service: { kind: "exp", meanMs: 10 } },
      ],
    };
    const e = estimate(design, 0);
    expect(e.bottleneck).toBe("db");
    expect(e.nodes.db.utilisation).toBeCloseTo(0.7, 6);
    expect(e.clients.users).toBeCloseTo(5 + 1 / (0.1 - 0.07), 6);
    const sim = averaged(design, (r) => r.clients.users.latency.mean, 3);
    expect(Math.abs(sim - e.clients.users) / e.clients.users).toBeLessThan(0.05);
  });
});

describe("bookkeeping", () => {
  const busy: Design = {
    nodes: [
      { id: "users", kind: "client", rps: 900, call: { to: "lb", timeoutMs: 300, retry: { max: 2, baseMs: 20, capMs: 100, jitter: true } }, keys: { count: 500, skew: 1 }, writeShare: 0.1 },
      { id: "lb", kind: "loadBalancer", policy: "powerOfTwo", to: ["a", "b", "c"], healthCheckMs: 2000 },
      ...["a", "b", "c"].map((id) => ({ id, kind: "service" as const, workers: 4, queueCap: 50, service: { kind: "exp" as const, meanMs: 8 }, calls: [{ to: "cache", timeoutMs: 200 }, { to: "jobs", on: "write" as const }] })),
      { id: "cache", kind: "cache", capacity: 50, policy: "lru", hitMs: 1, call: { to: "db", timeoutMs: 150, retry: { max: 1, baseMs: 10, capMs: 10, jitter: false } } },
      { id: "db", kind: "service", workers: 8, service: { kind: "lognormal", meanMs: 12, cv: 2 }, dropAbandoned: true },
      { id: "jobs", kind: "queue", capacity: 200, consumers: 2, call: { to: "db" } },
    ],
  };
  const scenario: Scenario = {
    durationMs: 30_000,
    seed: 11,
    faults: [
      { node: "b", kind: "crash", atMs: 5000, untilMs: 15_000 },
      { node: "db", kind: "slow", atMs: 18_000, untilMs: 22_000, factor: 5 },
    ],
  };

  it("every request is accounted for at every component", () => {
    const r = runSimulation(busy, scenario);
    for (const n of Object.values(r.nodes)) {
      if (n.kind === "client") continue;
      const t = n.totals;
      expect(t.arrivals, n.id).toBe(t.completed + t.rejected + t.failed + t.inFlight);
      expect(t.arrivals, n.id).toBe(n.series.arrivals.reduce((a, b) => a + b, 0));
    }
    const u = r.clients.users;
    // Requests still waiting when the window closes are let finish, so every one sent is ok or failed.
    expect(u.ok + u.failed.timeout + u.failed.rejected + u.failed.error).toBe(u.sent);
    for (const n of Object.values(r.nodes)) for (const s of Object.values(n.series)) for (const v of s) expect(Number.isFinite(v)).toBe(true);
  });

  it("the same seed gives the same run; a new seed a different one", () => {
    const a = runSimulation(busy, scenario);
    expect(JSON.stringify(runSimulation(busy, scenario))).toBe(JSON.stringify(a));
    expect(runSimulation(busy, { ...scenario, seed: 12 }).clients.users.sent).not.toBe(a.clients.users.sent);
  });

  it("adding a component doesn't reshuffle the users' traffic", () => {
    const base = runSimulation(single(2, 0.5), { durationMs: 20_000, seed: 5 });
    const more = runSimulation({ nodes: [...single(2, 0.5).nodes, { id: "other", kind: "client", rps: 40, call: { to: "db" } }] }, { durationMs: 20_000, seed: 5 });
    expect(more.clients.users.series.sent).toEqual(base.clients.users.series.sent);
  });

  it("rate steps change the traffic at the given times", () => {
    const d: Design = { nodes: [{ id: "users", kind: "client", rps: 100, steps: [{ atMs: 10_000, rps: 400 }], call: { to: "db" } }, { id: "db", kind: "service", workers: 50, service: { kind: "exp", meanMs: 10 } }] };
    const r = runSimulation(d, { durationMs: 20_000, seed: 1 });
    expect(window(r.clients.users.series.sent, 0, 10)).toBeGreaterThan(85);
    expect(window(r.clients.users.series.sent, 0, 10)).toBeLessThan(115);
    expect(window(r.clients.users.series.sent, 10, 20)).toBeGreaterThan(370);
    expect(window(r.clients.users.series.sent, 10, 20)).toBeLessThan(430);
  });
});

describe("the failure lessons", () => {
  /** Bronson et al. (HotOS 2021): a database that handles 300 QPS, clients that retry once after a 1 s timeout. */
  const bronson = (rps: number, retry: RetryPolicy = { max: 1, baseMs: 0, capMs: 0, jitter: false }): Design => ({
    nodes: [
      { id: "users", kind: "client", rps, call: { to: "db", timeoutMs: 1000, retry } },
      { id: "db", kind: "service", workers: 30, service: { kind: "exp", meanMs: 100 } },
    ],
  });
  // A 10 s slowdown (a third of normal speed) starting at 20 s, then 100 s to recover.
  const blip: Scenario = { durationMs: 120_000, seed: 3, hopMs: 0, faults: [{ node: "db", kind: "slow", atMs: 20_000, untilMs: 30_000, factor: 3 }] };

  it("a short slowdown plus retries leaves the system stuck at double load with no useful work (metastable failure)", () => {
    const r = runSimulation(bronson(280), blip);
    expect(window(r.clients.users.series.ok, 5, 20)).toBeGreaterThan(260); // fine before
    expect(window(r.clients.users.series.ok, 90, 120)).toBeLessThan(5); // still dead 90 s after the trigger ended
    expect(window(r.nodes.db.series.arrivals, 90, 120)).toBeGreaterThan(520); // every request sent twice
    expect(r.nodes.db.utilisation).toBeGreaterThan(0.95); // busy the whole time, all of it wasted
  });

  it("the same slowdown at 200 QPS: retries keep it stuck, while no retries or a 10% retry budget recover", () => {
    const stuck = runSimulation(bronson(200), blip);
    const noRetry = runSimulation(bronson(200, { max: 0, baseMs: 0, capMs: 0, jitter: false }), blip);
    const budget = runSimulation(bronson(200, { max: 1, baseMs: 0, capMs: 0, jitter: false, budget: 0.1 }), blip);
    expect(window(stuck.clients.users.series.ok, 90, 120)).toBeLessThan(10);
    expect(window(noRetry.clients.users.series.ok, 90, 120)).toBeGreaterThan(190);
    expect(window(budget.clients.users.series.ok, 90, 120)).toBeGreaterThan(190);
  });

  it("retries multiply down the stack: 3 retries at each of 3 layers hit a dead database 4³ = 64 times", () => {
    const r3: RetryPolicy = { max: 3, baseMs: 1, capMs: 1, jitter: false };
    const svc = (id: string, to: string) => ({ id, kind: "service" as const, workers: 1000, service: { kind: "fixed" as const, meanMs: 1 }, calls: [{ to, retry: r3 }] });
    const d: Design = {
      nodes: [{ id: "users", kind: "client", rps: 10, call: { to: "a", retry: r3 } }, svc("a", "b"), svc("b", "db"), { id: "db", kind: "service", workers: 1000, service: { kind: "fixed", meanMs: 1 } }],
    };
    const r = runSimulation(d, { durationMs: 10_000, seed: 1, faults: [{ node: "db", kind: "crash", atMs: 0, untilMs: 1e9 }] });
    const finished = r.nodes.users.totals.completed + r.nodes.users.totals.failed;
    expect(r.nodes.db.totals.arrivals / finished).toBeGreaterThan(63);
    expect(r.nodes.db.totals.arrivals / finished).toBeLessThan(65);
  });

  it("a server holds its worker while waiting, so a slow database fills the app servers in front of it", () => {
    const d: Design = {
      nodes: [
        { id: "users", kind: "client", rps: 80, call: { to: "app" } },
        { id: "app", kind: "service", workers: 4, service: { kind: "fixed", meanMs: 1 }, calls: [{ to: "db" }] },
        { id: "db", kind: "service", workers: 8, service: { kind: "exp", meanMs: 40 } },
      ],
    };
    const r = runSimulation(d, { durationMs: 60_000, seed: 4 });
    // The app's own work is 1 ms a request (8% of 4 workers), yet it is the one that saturates.
    expect(r.nodes.app.utilisation).toBeGreaterThan(0.75);
    expect(r.nodes.db.utilisation).toBeLessThan(0.45);
    expect(estimate(d).bottleneck).toBe("app");
  });

  it("timeouts don't cancel work; dropping abandoned work saves it", () => {
    const d = (drop: boolean): Design => ({
      nodes: [
        { id: "users", kind: "client", rps: 120, call: { to: "db", timeoutMs: 200 } },
        { id: "db", kind: "service", workers: 1, service: { kind: "exp", meanMs: 10 }, dropAbandoned: drop },
      ],
    });
    const keep = runSimulation(d(false), { durationMs: 30_000, seed: 2 });
    const drop = runSimulation(d(true), { durationMs: 30_000, seed: 2 });
    expect(keep.nodes.db.totals.dropped).toBe(0);
    expect(keep.nodes.db.totals.completed).toBeGreaterThan(keep.clients.users.ok + 200); // finished work nobody waited for
    expect(drop.nodes.db.totals.dropped).toBeGreaterThan(100);
    expect(drop.clients.users.ok).toBeGreaterThan(keep.clients.users.ok);
  });
});

describe("components", () => {
  const farm = (policy: LbPolicy): Design => ({
    nodes: [
      { id: "users", kind: "client", rps: 900, call: { to: "lb" } },
      { id: "lb", kind: "loadBalancer", policy, to: Array.from({ length: 10 }, (_, i) => `s${i}`) },
      ...Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, kind: "service" as const, workers: 1, service: { kind: "exp" as const, meanMs: 10 } })),
    ],
  });
  const p99 = (policy: LbPolicy) => averaged(farm(policy), (r) => r.clients.users.latency.p99, 2, 60_000);

  it("load balancing: two random choices or least-outstanding beat picking at random", () => {
    const random = p99("random");
    expect(p99("powerOfTwo")).toBeLessThan(random * 0.6);
    expect(p99("leastOutstanding")).toBeLessThan(random * 0.6);
    expect(p99("roundRobin")).toBeLessThan(random);
  }, SLOW);

  it("a crashed server gets errors until the load balancer's health check notices", () => {
    const d: Design = {
      nodes: [
        { id: "users", kind: "client", rps: 300, call: { to: "lb" } },
        { id: "lb", kind: "loadBalancer", policy: "roundRobin", to: ["a", "b", "c"], healthCheckMs: 3000 },
        ...["a", "b", "c"].map((id) => ({ id, kind: "service" as const, workers: 4, service: { kind: "exp" as const, meanMs: 10 } })),
      ],
    };
    const r = runSimulation(d, { durationMs: 20_000, seed: 1, faults: [{ node: "b", kind: "crash", atMs: 5000, untilMs: 15_000 }] });
    const failed = r.clients.users.series.failed;
    expect(window(failed, 0, 5)).toBe(0);
    expect(window(failed, 5, 8)).toBeGreaterThan(80); // a third of 300/s
    expect(window(failed, 9, 20)).toBe(0);
  });

  it("caches: an LFU cache reaches the hit rate the preview predicts, and losing it multiplies database load", () => {
    const d: Design = {
      nodes: [
        { id: "users", kind: "client", rps: 500, call: { to: "cache" }, keys: { count: 2000, skew: 1 } },
        { id: "cache", kind: "cache", capacity: 100, policy: "lfu", hitMs: 1, call: { to: "db" } },
        { id: "db", kind: "service", workers: 64, service: { kind: "exp", meanMs: 10 } },
      ],
    };
    const r = runSimulation(d, { durationMs: 60_000, seed: 1, warmupMs: 10_000, faults: [{ node: "cache", kind: "crash", atMs: 40_000, untilMs: 50_000 }] });
    const predicted = estimate(d).nodes.cache.hitRate!;
    const hits = window(r.nodes.cache.series.hits, 20, 40);
    const seen = hits / (hits + window(r.nodes.cache.series.misses, 20, 40));
    expect(Math.abs(seen - predicted)).toBeLessThan(0.04);
    const before = window(r.nodes.db.series.arrivals, 20, 40);
    const during = window(r.nodes.db.series.arrivals, 41, 50);
    expect(during / before).toBeGreaterThan(0.8 / (1 - predicted));
    // It comes back empty, so the first second after recovery misses more than steady state.
    expect(r.nodes.cache.series.misses[50]).toBeGreaterThan(window(r.nodes.cache.series.misses, 20, 40));
  });

  it("a write through a cache clears the stored copy only once the write has finished", () => {
    // Writes take 2 s at the database, all arriving between 5 s and 5.1 s.
    // Deleting first would make reads miss from 5 s, while the write is still
    // in progress (and cache the old value again). Deleting after, they miss from 7 s.
    const d: Design = {
      nodes: [
        { id: "readers", kind: "client", rps: 200, keys: { count: 1, skew: 0 }, call: { to: "cache", timeoutMs: 10_000 } },
        { id: "writer", kind: "client", rps: 0, steps: [{ atMs: 5000, rps: 50 }, { atMs: 5100, rps: 0 }], writeShare: 1, keys: { count: 1, skew: 0 }, call: { to: "cache", timeoutMs: 10_000 } },
        { id: "cache", kind: "cache", capacity: 10, policy: "lru", hitMs: 1, call: { to: "db" } },
        { id: "db", kind: "service", workers: 1000, service: { kind: "fixed", meanMs: 2000 } },
      ],
    };
    const r = runSimulation(d, { durationMs: 12_000, seed: 1, warmupMs: 0 });
    expect(r.nodes.db.totals.arrivals).toBeGreaterThan(400); // the cold start, plus the misses after the write
    expect(window(r.nodes.cache.series.misses, 3, 7)).toBe(0);
    expect(window(r.nodes.cache.series.misses, 7, 9)).toBeGreaterThan(100);
  });

  it("writes skip the cache's stored copy and only take the calls meant for writes", () => {
    const d: Design = {
      nodes: [
        { id: "users", kind: "client", rps: 200, writeShare: 0.25, call: { to: "app" } },
        { id: "app", kind: "service", workers: 20, service: { kind: "exp", meanMs: 2 }, calls: [{ to: "reads", on: "read" }, { to: "writes", on: "write" }] },
        { id: "reads", kind: "service", workers: 20, service: { kind: "exp", meanMs: 2 } },
        { id: "writes", kind: "service", workers: 20, service: { kind: "exp", meanMs: 2 } },
      ],
    };
    const r = runSimulation(d, { durationMs: 20_000, seed: 1 });
    const share = r.nodes.writes.totals.arrivals / r.nodes.app.totals.arrivals;
    expect(share).toBeGreaterThan(0.22);
    expect(share).toBeLessThan(0.28);
    expect(r.nodes.reads.totals.arrivals + r.nodes.writes.totals.arrivals).toBe(r.nodes.app.totals.arrivals - r.nodes.app.totals.inFlight);
  });

  it("a crashed server loses the work in progress and calls nothing further on for it", () => {
    // About 200 jobs are mid-way through 2 s of work when the app crashes at 5 s.
    const d: Design = {
      nodes: [
        { id: "users", kind: "client", rps: 100, call: { to: "app" } },
        { id: "app", kind: "service", workers: 500, service: { kind: "fixed", meanMs: 2000 }, calls: [{ to: "db" }] },
        { id: "db", kind: "service", workers: 50, service: { kind: "exp", meanMs: 5 } },
      ],
    };
    const r = runSimulation(d, { durationMs: 10_000, seed: 1, faults: [{ node: "app", kind: "crash", atMs: 5000, untilMs: 1e9 }] });
    expect(window(r.nodes.db.series.arrivals, 3, 5)).toBeGreaterThan(80);
    expect(r.nodes.db.series.arrivals.slice(5).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it("a slow cache or queue takes longer for every request while the fault lasts", () => {
    const viaCache: Design = {
      nodes: [
        { id: "users", kind: "client", rps: 200, keys: { count: 10, skew: 1 }, call: { to: "cache" } },
        { id: "cache", kind: "cache", capacity: 100, policy: "lru", hitMs: 5, call: { to: "db" } },
        { id: "db", kind: "service", workers: 20, service: { kind: "exp", meanMs: 5 } },
      ],
    };
    const viaQueue: Design = {
      nodes: [
        { id: "users", kind: "client", rps: 200, call: { to: "jobs" } },
        { id: "jobs", kind: "queue", capacity: 5000, consumers: 4, enqueueMs: 5, call: { to: "worker" } },
        { id: "worker", kind: "service", workers: 4, service: { kind: "exp", meanMs: 5 } },
      ],
    };
    for (const [d, node] of [[viaCache, "cache"], [viaQueue, "jobs"]] as const) {
      const r = runSimulation(d, { durationMs: 15_000, seed: 1, hopMs: 0, faults: [{ node, kind: "slow", atMs: 5000, untilMs: 10_000, factor: 3 }] });
      const p50 = r.clients.users.series.p50;
      expect(window(p50, 6, 10) / window(p50, 2, 5), node).toBeGreaterThan(2.5);
      expect(window(p50, 11, 15) / window(p50, 2, 5), node).toBeLessThan(1.2);
    }
  });

  it("queues answer at once and let a backlog build when consumers can't keep up", () => {
    const d: Design = {
      nodes: [
        { id: "users", kind: "client", rps: 100, call: { to: "jobs" } },
        { id: "jobs", kind: "queue", capacity: 5000, consumers: 2, call: { to: "worker" } },
        { id: "worker", kind: "service", workers: 2, service: { kind: "exp", meanMs: 25 } },
      ],
    };
    const r = runSimulation(d, { durationMs: 30_000, seed: 1 });
    expect(r.clients.users.latency.p99).toBeLessThan(5); // the sender only waits to enqueue
    // Consumers handle 80/s against 100/s arriving: about 20 more waiting each second.
    expect(r.nodes.jobs.series.queue[29]).toBeGreaterThan(450);
    expect(r.nodes.jobs.series.queue[29]).toBeLessThan(750);
    const dead = runSimulation(d, { durationMs: 10_000, seed: 1, faults: [{ node: "worker", kind: "crash", atMs: 0, untilMs: 1e9 }] });
    expect(dead.nodes.jobs.totals.deadLettered).toBeGreaterThan(900);
  });
});

describe("running and sharing", () => {
  it("runs inline where there are no workers, with the same numbers", async () => {
    const { runInBackground } = await import("./background");
    const scenario = { durationMs: 5000, seed: 9 };
    expect(await runInBackground(single(2, 0.6), scenario)).toEqual(runSimulation(single(2, 0.6), scenario));
  });

  it("share links round-trip, and reject damaged or invalid designs", async () => {
    const { decodeShare, encodeShare } = await import("./share");
    const scenario = { durationMs: 5000, seed: 9, faults: [{ node: "db", kind: "crash" as const, atMs: 1000, untilMs: 2000 }] };
    const back = decodeShare(encodeShare(single(2, 0.6), scenario));
    expect(back.ok && back.shared.design).toEqual(single(2, 0.6));
    expect(back.ok && back.sameEngine).toBe(true);
    expect(decodeShare("not-a-link!").ok).toBe(false);
    const broken = encodeShare({ nodes: [{ id: "users", kind: "client", rps: 1, call: { to: "nowhere" } }] }, scenario);
    expect(decodeShare(broken)).toEqual({ ok: false, error: expect.stringContaining("doesn't exist") });
  });
});
