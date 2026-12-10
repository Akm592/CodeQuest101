// The Load Balancing page's claims, checked against its own simulations.

import { describe, expect, it } from "vitest";

import { runSimulation } from "./engine/engine";
import {
  buildLbWalk,
  capacity,
  CRASH_AT,
  CRASH_UNTIL,
  curveJobs,
  FRAME_MS,
  PER_SERVER,
  POLICY_ORDER,
  runLb,
  RUN_MS,
  WALK_DURATIONS,
  type LbOptions,
} from "./loadBalancing";

const base: LbOptions = { servers: 4, rate: 300, policy: "roundRobin", slow: false, crash: false, healthCheckMs: 3000 };
const failedBetween = (r: ReturnType<typeof runLb>, fromMs: number, toMs: number) =>
  r.frames.filter((f) => f.t >= fromMs && f.t < toMs).reduce((a, f) => a + f.failed, 0) * (FRAME_MS / 1000);

describe("walkthrough", () => {
  it("round robin makes requests wait behind the slow one; least busy never does", () => {
    expect(buildLbWalk("roundRobin").at(-1)).toMatchObject({ totalWait: 7, maxWait: 3 });
    expect(buildLbWalk("leastOutstanding").at(-1)).toMatchObject({ totalWait: 0, maxWait: 0 });
    const p2 = buildLbWalk("powerOfTwo").at(-1)!.totalWait;
    expect(p2).toBeLessThan(7);
    expect(buildLbWalk("random").at(-1)!.totalWait).toBeGreaterThan(p2);
  });

  it("has one step per request plus start and done, and best of two compares two different servers", () => {
    for (const p of POLICY_ORDER) {
      const steps = buildLbWalk(p);
      expect(steps).toHaveLength(WALK_DURATIONS.length + 2);
      expect(steps[0].phase).toBe("start");
      expect(steps.at(-1)!.phase).toBe("done");
      for (const s of steps.slice(1, -1)) expect(s.phase).toBe(s.wait ? "wait" : "serve");
    }
    for (const s of buildLbWalk("powerOfTwo").slice(1, -1)) {
      expect(s.compared![0]).not.toBe(s.compared![1]);
      expect(s.compared).toContain(s.chosen);
    }
  });
});

describe("live traffic", () => {
  it("runs 20 s in half-second frames with totals that add up", () => {
    const r = runLb(base);
    expect(r.frames).toHaveLength(RUN_MS / FRAME_MS);
    expect(r.total.share.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    expect(r.total.ok + r.total.failed).toBeLessThanOrEqual(r.total.sent);
    expect(capacity(4, false)).toBe(4 * PER_SERVER);
    expect(capacity(4, true)).toBe(3 * PER_SERVER + PER_SERVER / 4);
  });

  it("least busy has a lower p99 than round robin even with identical servers", () => {
    expect(runLb({ ...base, policy: "leastOutstanding" }).total.p99).toBeLessThan(runLb(base).total.p99 * 0.8);
  });

  it("a slow server: round robin keeps feeding it until requests time out; least busy and best of two steer away", () => {
    const rr = runLb({ ...base, slow: true });
    expect(rr.total.share[0]).toBeGreaterThan(0.23);
    expect(rr.total.failed).toBeGreaterThan(500);
    for (const policy of ["leastOutstanding", "powerOfTwo"] as const) {
      const smart = runLb({ ...base, slow: true, policy });
      expect(smart.total.share[0]).toBeLessThan(0.12);
      expect(smart.total.failed).toBe(0);
    }
  });

  it("a crash fails requests until the health check notices, and a fast-failing server attracts least-busy traffic", () => {
    const rr = runLb({ ...base, crash: true });
    const lo = runLb({ ...base, crash: true, policy: "leastOutstanding" });
    expect(failedBetween(rr, 0, CRASH_AT)).toBe(0);
    expect(failedBetween(rr, CRASH_AT, CRASH_AT + 3000)).toBeGreaterThan(150); // about a quarter of 300/s for 3 s
    expect(failedBetween(rr, CRASH_AT + 3500, CRASH_UNTIL)).toBe(0);
    expect(failedBetween(lo, CRASH_AT, CRASH_AT + 3000)).toBeGreaterThan(failedBetween(rr, CRASH_AT, CRASH_AT + 3000) * 1.5);
    const quick = runLb({ ...base, crash: true, healthCheckMs: 1000 });
    expect(quick.total.failed).toBeLessThan(rr.total.failed / 2);
  });

  it("above total capacity every policy's queues grow", () => {
    for (const policy of POLICY_ORDER) expect(runLb({ ...base, rate: 500, policy }).total.maxQueue).toBeGreaterThan(200);
  });

  it("frames explain the crash and the slow server", () => {
    const crash = runLb({ ...base, crash: true, policy: "leastOutstanding" });
    expect(crash.frames.find((f) => f.t === CRASH_AT)!.explanation).toContain("hasn't noticed yet");
    expect(crash.frames.find((f) => f.t === CRASH_AT)!.explanation).toContain("attracts even more traffic");
    expect(crash.frames.find((f) => f.t === CRASH_AT + 4000)!.explanation).toContain("health check has noticed");
    expect(crash.frames.find((f) => f.t === CRASH_UNTIL + 1000)!.explanation).toContain("back up");
    expect(runLb({ ...base, slow: true }).frames[30].explanation).toMatch(/slow server/);
  });
});

describe("policy curves", () => {
  it("with a slow server, blind policies are already in trouble at half load", () => {
    const p99 = (slow: boolean, policy: string, load: number) => {
      const job = curveJobs(slow).find((j) => j.policy === policy && j.load === load)!;
      return runSimulation(job.design, job.scenario).clients.users.latency.p99;
    };
    expect(p99(true, "roundRobin", 0.5)).toBeGreaterThan(10 * p99(true, "leastOutstanding", 0.5));
    expect(p99(false, "powerOfTwo", 0.9)).toBeLessThan(p99(false, "random", 0.9) / 2);
    expect(curveJobs(false)).toHaveLength(24);
  });
});
