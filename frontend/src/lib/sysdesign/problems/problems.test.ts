import { describe, expect, it } from "vitest";

import { runSimulation } from "../engine/engine";
import type { Design, Scenario } from "../engine/types";
import { validateCanvas } from "../canvas/model";
import { enforceProblem, gradeDesign, makeProblemNode, missingForProblem, problemLocks, problemStart, PROBLEM_SEEDS, runScenario, scenarioFor, structureProblems } from "./grade";
import { layered, PROBLEMS, problemById } from "./problems";

const run = (d: Design, s: Scenario) => Promise.resolve(runSimulation(d, s));

describe("every problem keeps its promises", () => {
  for (const p of PROBLEMS) {
    describe(p.title, () => {
      it("starts with only its users blocks, which can't run yet", () => {
        const start = problemStart(p);
        expect(start.design.nodes.map((n) => n.id)).toEqual(p.requests.map((r) => r.id));
        expect(validateCanvas(start).length).toBeGreaterThan(0);
      });

      it("has the reference pass every scenario on every seed, within budget", async () => {
        const ref = p.reference();
        expect(validateCanvas(ref)).toEqual([]);
        expect(structureProblems(ref, p)).toEqual([]);
        for (const seed of PROBLEM_SEEDS) {
          const r = await gradeDesign(ref, p, "submit", run, undefined, [seed]);
          expect({ seed, failing: r.scenarios.filter((s) => !s.passed).map((s) => s.scenario.id) }).toEqual({ seed, failing: [] });
          expect(r.accepted).toBe(true);
        }
      }, 60_000);

      it("fails a visible sample without a cache, so Run samples shows the problem", async () => {
        const naive = layered(p, { apps: 4, cache: false, dbs: 1 });
        const r = await gradeDesign(naive, p, "samples", run);
        expect(r.scenarios.some((s) => !s.passed)).toBe(true);
        expect(r.accepted).toBe(false);
      }, 30_000);

      it("has samples and hidden scenarios, and ids that are unique", () => {
        expect(p.scenarios.some((s) => !s.hidden)).toBe(true);
        expect(p.scenarios.some((s) => s.hidden)).toBe(true);
        expect(new Set(p.scenarios.map((s) => s.id)).size).toBe(p.scenarios.length);
        expect(new Set(p.requests.map((r) => r.id)).size).toBe(p.requests.length);
        expect(problemById(p.id)).toBe(p);
      });
    });
  }
});

describe("what a problem fixes", () => {
  const p = PROBLEMS[0];

  it("hides failures in hidden scenarios that a cache alone doesn't survive", async () => {
    const noRetries = layered(p, { apps: 4, cache: true, dbs: 1 });
    const r = await gradeDesign(noRetries, p, "submit", run);
    expect(r.scenarios.filter((s) => s.scenario.hidden && !s.passed).map((s) => s.scenario.id)).toEqual(["crash"]);
    expect(r.accepted).toBe(false);
  }, 30_000);

  it("never accepts a samples run, even when every sample passes", async () => {
    const r = await gradeDesign(p.reference(), p, "samples", run);
    expect(r.scenarios.every((s) => s.passed && !s.scenario.hidden)).toBe(true);
    expect(r.accepted).toBe(false);
  }, 30_000);

  it("locks the users blocks and gives new machines the problem's specs and a role", () => {
    const locks = problemLocks(p);
    expect([...locks.users]).toEqual(["redirects", "newLinks"]);
    expect(locks.noAdd.has("users")).toBe(true);
    const cd = problemStart(p);
    expect(makeProblemNode("database", cd, p)).toMatchObject({ role: "db", node: { workers: p.machines.database.workers, service: { meanMs: p.machines.database.ms } } });
    expect(makeProblemNode("appServer", cd, p)).toMatchObject({ role: "app", node: { workers: p.machines.appServer.workers } });
    expect(makeProblemNode("cache", cd, p).node).toMatchObject({ capacity: p.machines.cache.capacity });
  });

  it("holds traffic and machine specs, but keeps the learner's retries", () => {
    const ref = p.reference();
    const tampered = {
      ...ref,
      design: {
        nodes: ref.design.nodes.map((n) =>
          n.kind === "client" ? { ...n, rps: 1, call: { ...n.call, timeoutMs: 60_000 } } : n.kind === "service" ? { ...n, workers: 64, service: { ...n.service, meanMs: 1 } } : n.kind === "cache" ? { ...n, capacity: 10_000 } : n,
        ),
      },
      faults: { db1: "crash" as const },
    };
    const held = enforceProblem(tampered, p);
    const users = held.design.nodes.find((n) => n.id === "redirects")!;
    expect(users.kind === "client" && [users.rps, users.call.timeoutMs, users.call.retry?.max]).toEqual([2000, 1000, 1]);
    expect(held.design.nodes.find((n) => n.id === "db1")).toMatchObject({ workers: 8, service: { meanMs: 6 } });
    expect(held.design.nodes.find((n) => n.id === "cache1")).toMatchObject({ capacity: 2000 });
    expect(held.faults).toEqual({});
  });

  it("says when a users block is gone", () => {
    const ref = p.reference();
    const without = { ...ref, design: { nodes: ref.design.nodes.filter((n) => n.id !== "newLinks") } };
    expect(missingForProblem(without, p)).toEqual(["This problem needs the New links block. Press Start over to bring it back."]);
  });

  it("flags a path that ends anywhere but a database", () => {
    const ref = p.reference();
    // App server 1 stops sending writes anywhere: new links that reach it are stored nowhere.
    const lossy = { ...ref, design: { nodes: ref.design.nodes.map((n) => (n.id === "app1" && n.kind === "service" ? { ...n, calls: (n.calls ?? []).filter((c) => c.on !== "write") } : n)) } };
    expect(structureProblems(lossy, p)).toEqual(["Some new links end at App server 1, not at a database: every path must reach one."]);
  });

  it("aims a scenario's failures at the learner's blocks by role, and changes only its traffic", () => {
    const ref = p.reference();
    const crash = scenarioFor(ref, p.scenarios.find((s) => s.id === "crash")!, 1);
    expect(crash.scenario.faults).toEqual([{ node: "app1", kind: "crash", atMs: 10_000, untilMs: 20_000 }]);
    const spike = scenarioFor(ref, p.scenarios.find((s) => s.id === "spike")!, 1);
    expect(spike.design.nodes.find((n) => n.id === "redirects")).toMatchObject({ rps: 2000, steps: [{ atMs: 10_000, rps: 3000 }, { atMs: 15_000, rps: 2000 }] });
    expect(spike.design.nodes.find((n) => n.id === "newLinks")).toMatchObject({ rps: 20 });
  });
});

describe("product catalogue: price changes clear the cache", () => {
  const p = problemById("product-catalogue")!;
  const hitRate = (sc: string) => {
    const { design, scenario } = scenarioFor(p.reference(), p.scenarios.find((s) => s.id === sc)!, 1);
    const t = runSimulation(design, scenario).nodes.cache1.totals;
    return t.hits / (t.hits + t.misses);
  };

  it("flags price changes that skip a cache serving views", () => {
    const bypass = layered(p, { apps: 4, cache: true, dbs: 2 });
    expect(structureProblems(bypass, p)).toEqual(["Price changes don't pass through Cache, so it keeps serving old copies: send them through every cache that serves reads."]);
    expect(structureProblems(p.reference(), p)).toEqual([]);
  });

  it("lowers the hit rate when prices change everywhere, as the lesson says", () => {
    expect(hitRate("reprice")).toBeLessThan(hitRate("sale") - 0.02);
  }, 30_000);
});

describe("the median of the seeds", () => {
  it("ranks a seed where nothing succeeded as the slowest, not the fastest", async () => {
    const p = PROBLEMS[0];
    const sc = p.scenarios[0];
    const real = await Promise.all(PROBLEM_SEEDS.map((seed) => { const { design, scenario } = scenarioFor(enforceProblem(p.reference(), p), sc, seed); return runSimulation(design, scenario); }));
    // Seed 1 loses every redirect; seeds 2 and 3 succeed with p99s of 40 and 90 ms.
    const runs = real.map((x) => structuredClone(x));
    runs[0].clients.redirects.ok = 0;
    runs[1].clients.redirects.latency.p99 = 40;
    runs[2].clients.redirects.latency.p99 = 90;
    let i = 0;
    const r = await runScenario(enforceProblem(p.reference(), p), p, sc, () => Promise.resolve(runs[i++]));
    // Ranked slowest-first: 90 ms is the middle, not 40 ms.
    expect(r.byRequest.redirects.p99).toBe(90);
  }, 30_000);
});
