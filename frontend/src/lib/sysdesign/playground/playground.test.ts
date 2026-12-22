import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { runSimulation } from "../engine/engine";
import { validateDesign } from "../engine/types";
import { CHALLENGE_SEEDS, CHALLENGES, enforceLocks, withPatch } from "./challenges";
import { clampConfig, DEFAULT_CONFIG, LIMITS, serverCount, toDesign, toScenario, type PlaygroundConfig } from "./config";
import { checkGoals, diagnose, medianSummary, summarise } from "./evaluate";
import { reviewPayload } from "./review";
import { decodeConfig, encodeConfig, runPlayground } from "./run";

const inline = (d: ReturnType<typeof toDesign>, s: ReturnType<typeof toScenario>) => Promise.resolve(runSimulation(d, s));
const evaluate = (c: PlaygroundConfig) => medianSummary(CHALLENGE_SEEDS.map((seed) => summarise(runSimulation(toDesign(c), toScenario(c, seed)), c)));

describe("playground config", () => {
  it("builds a valid design for every shape of the builder", () => {
    for (const cache of [false, true])
      for (const replicas of [0, 2])
        for (const servers of [1, 5]) {
          const c = withPatch(DEFAULT_CONFIG, { cache: { enabled: cache }, db: { replicas }, app: { servers }, faults: { crashApp: true, slowDb: true, spike: true } });
          expect(validateDesign(toDesign(c))).toEqual([]);
          expect(serverCount(c)).toBe(servers + (cache ? 1 : 0) + 1 + replicas);
        }
  });

  it("clamps out-of-range and missing values", () => {
    const c = clampConfig({ users: { rps: 1e9, writePct: -5 }, app: { servers: 0.4 }, lb: { policy: "nope" } } as unknown as PlaygroundConfig);
    expect(c.users.rps).toBe(LIMITS.rps[1]);
    expect(c.users.writePct).toBe(0);
    expect(c.app.servers).toBe(1);
    expect(c.lb.policy).toBe(DEFAULT_CONFIG.lb.policy);
    expect(c.db).toEqual(DEFAULT_CONFIG.db);
  });

  it("round-trips share links and rejects junk", () => {
    const c = withPatch(DEFAULT_CONFIG, { app: { servers: 7 }, cache: { enabled: true, size: 2500, policy: "lfu" } });
    expect(decodeConfig(encodeConfig(c, "spike"))).toEqual({ config: c, challenge: "spike" });
    expect(decodeConfig("not base64 at all!")).toBeNull();
    expect(decodeConfig(btoa(JSON.stringify({ v: 9, c })))).toBeNull();
  });

  it("keeps a challenge's locked knobs", () => {
    const ch = CHALLENGES.find((x) => x.id === "read-heavy")!;
    const tried = enforceLocks(withPatch(ch.start, { users: { rps: 50 }, app: { servers: 12 }, cache: { enabled: true } }), ch);
    expect(tried.users.rps).toBe(ch.start.users.rps);
    expect(tried.app.servers).toBe(ch.start.app.servers);
    expect(tried.cache.enabled).toBe(true);
  });
});

describe("challenges", () => {
  for (const ch of CHALLENGES) {
    it(`${ch.id}: the start fails, the solution passes within the limits`, () => {
      const start = checkGoals(evaluate(ch.start), ch.start, ch.goals);
      expect(start.passed).toBe(false);
      expect(enforceLocks(ch.solution, ch)).toEqual(ch.solution);
      const sol = checkGoals(evaluate(ch.solution), ch.solution, ch.goals);
      expect(sol.checks.filter((k) => !k.ok)).toEqual([]);
    });
  }
});

describe("diagnosis", () => {
  it("names the overloaded tier and the failures", () => {
    const c = withPatch(DEFAULT_CONFIG, { users: { rps: 300 } });
    const d = diagnose(evaluate(c), c).join(" ");
    expect(d).toMatch(/failed/);
    expect(d).toMatch(/App servers are the bottleneck/);
  });

  it("says when nothing is near its limit", () => {
    const c = withPatch(DEFAULT_CONFIG, { users: { rps: 100 }, app: { servers: 3 } });
    expect(diagnose(evaluate(c), c)[0]).toMatch(/Nothing is near its limit/);
  });

  it("blames retries and the waiting app servers in a retry storm", () => {
    const ch = CHALLENGES.find((x) => x.id === "slow-db")!;
    const d = diagnose(evaluate(ch.start), ch.start).join(" ");
    expect(d).toMatch(/Retries added/);
    expect(d).toMatch(/holds its worker/);
  });
});

describe("runPlayground", () => {
  it("medians the seeds and returns one timeline", async () => {
    const c = withPatch(DEFAULT_CONFIG, { app: { servers: 2 } });
    const r = await runPlayground(c, [1, 2, 3], inline);
    expect(r.runs).toHaveLength(3);
    expect(r.timeline.t).toHaveLength(30);
    const p99s = r.runs.map((x) => x.p99).sort((a, b) => a - b);
    expect(r.summary.p99).toBe(p99s[1]);
  });
});

describe("review payload", () => {
  // The backend validates the same file (backend/tests/test_playground_review.py),
  // so the two sides can't drift apart silently.
  const keyShape = (v: unknown): unknown =>
    Array.isArray(v) ? (v.length ? [keyShape(v[0])] : []) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, keyShape((v as Record<string, unknown>)[k])])) : typeof v;

  it("matches the shared fixture's shape and carries the page's verdict", () => {
    const ch = CHALLENGES[0];
    const p = reviewPayload(ch.start, evaluate(ch.start), ch, 1, "  Why does it fail?  ");
    const fixture = JSON.parse(readFileSync(new URL("./fixtures/reviewRequest.json", import.meta.url), "utf8"));
    const shape = (x: unknown) => JSON.stringify(keyShape(x)).replace(/"object"/g, '"number"'); // hit_rate may be null
    expect(shape(p)).toBe(shape(fixture));
    expect(p.challenge!.passed).toBe(false);
    expect(p.challenge!.hints_seen).toBe(1);
    expect(p.question).toBe("Why does it fail?");
    expect(p.diagnosis.join(" ")).toMatch(/bottleneck/);
  });

  it("leaves out the challenge in the sandbox and a blank question", () => {
    const p = reviewPayload(DEFAULT_CONFIG, evaluate(DEFAULT_CONFIG), undefined, 0, "   ");
    expect(p.challenge).toBeUndefined();
    expect(p.question).toBeUndefined();
  });
});

describe("the median of the seeds", () => {
  it("ranks a run where nothing succeeded as the slowest, not the fastest", () => {
    const base = summarise(runSimulation(toDesign(DEFAULT_CONFIG), toScenario(DEFAULT_CONFIG, 1)), DEFAULT_CONFIG);
    const runs = [
      { ...base, p50: 0, p99: 0 }, // nothing succeeded
      { ...base, p50: 10, p99: 40 },
      { ...base, p50: 20, p99: 90 },
    ];
    expect([medianSummary(runs).p50, medianSummary(runs).p99]).toEqual([20, 90]);
    expect(medianSummary([runs[0], runs[0], runs[1]]).p99).toBe(0);
  });
});
