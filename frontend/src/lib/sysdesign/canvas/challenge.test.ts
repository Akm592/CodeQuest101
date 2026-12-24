import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { runSimulation } from "../engine/engine";
import { validateDesign } from "../engine/types";
import { CHALLENGES } from "../playground/challenges";
import { bottleneckOf, challengeCanvas, CHALLENGE_SEEDS, canvasLocks, checkCanvasGoals, diagnoseCanvas, enforceCanvasLocks, makeChallengeNode, missingForChallenge, solutionOf, startOf } from "./challenge";
import { ALL_CHALLENGES } from "./canvasChallenges";
import { machineCount, removeNode, starterCanvas, type CanvasDesign } from "./model";
import { canvasReviewPayload } from "./review";
import { runCanvas } from "./run";

const inline = (d: Parameters<typeof runSimulation>[0], s: Parameters<typeof runSimulation>[1]) => Promise.resolve(runSimulation(d, s));
const grade = async (cd: CanvasDesign, ch: (typeof CHALLENGES)[number]) => {
  const r = await runCanvas(cd, CHALLENGE_SEEDS, inline);
  return { run: r, verdict: checkCanvasGoals(r.summary, cd, ch.goals) };
};

describe("challenges on the canvas", () => {
  for (const ch of CHALLENGES) {
    it(`${ch.id}: the start fails and the guided builder's solution passes, as in the guided builder`, async () => {
      const start = challengeCanvas(ch.start);
      expect(validateDesign(start.design)).toEqual([]);
      expect((await grade(start, ch)).verdict.passed).toBe(false);
      expect((await grade(challengeCanvas(ch.solution), ch)).verdict.passed).toBe(true);
    }, 30_000);
  }

  it("can grade every start and solution, but not a design that dodges the database", () => {
    for (const ch of ALL_CHALLENGES) {
      expect(missingForChallenge(startOf(ch), ch), ch.id).toEqual([]);
      expect(missingForChallenge(solutionOf(ch), ch), ch.id).toEqual([]);
      const start = startOf(ch);
      const cut = { ...start, design: { nodes: start.design.nodes.map((n) => (n.kind === "service" ? { ...n, calls: [] } : n)) } };
      expect(missingForChallenge(cut, ch).join(" "), ch.id).toContain("every request must reach");
      // Users → queue → the rest: every answer comes back at once, with nothing done.
      const to = start.design.nodes.flatMap((n) => (n.kind === "client" ? [n.call.to] : []))[0];
      const queued = { ...start, design: { nodes: [...start.design.nodes.map((n) => (n.kind === "client" ? { ...n, call: { ...n.call, to: "queue1" } } : n)), { id: "queue1", kind: "queue" as const, capacity: 10_000, consumers: 64, call: { to } }] } };
      expect(missingForChallenge(queued, ch).join(" "), ch.id).toContain("Some reads wait in a queue");
    }
  });

  it("refuses writes spread over two databases", () => {
    const ch = CHALLENGES.find((c) => c.id === "spike")!;
    const start = startOf(ch);
    const db = start.design.nodes.find((n) => n.id === "primary")!;
    const two = { ...start, design: { nodes: [...start.design.nodes.map((n) => (n.kind === "service" && n.id !== "primary" ? { ...n, calls: [{ to: "dblb" }] } : n)), { ...db, id: "database1", label: "Database 2" }, { id: "dblb", kind: "loadBalancer" as const, policy: "leastOutstanding" as const, to: ["primary", "database1"] }] }, roles: { ...start.roles, database1: "db" as const } };
    expect(missingForChallenge(two, ch).join(" ")).toContain("Send every write to one database");
  });

  it("counts machines as the guided builder does", () => {
    for (const ch of CHALLENGES) {
      const c = ch.start;
      expect(machineCount(challengeCanvas(c).design)).toBe(c.app.servers + (c.cache.enabled ? 1 : 0) + 1 + c.db.replicas);
    }
  });

  it("carries the challenge's failures onto the blocks they hit", () => {
    const crash = CHALLENGES.find((c) => c.id === "crash")!;
    const slow = CHALLENGES.find((c) => c.id === "slow-db")!;
    expect(challengeCanvas(crash.start).faults).toEqual({ app1: "crash" });
    expect(challengeCanvas(slow.start).faults).toEqual({ primary: "slow" });
    expect(canvasLocks(crash).undeletable.has("app1")).toBe(true);
  });

  it("holds what describes the problem, and leaves the design free", () => {
    const ch = CHALLENGES[0];
    const start = challengeCanvas(ch.start);
    const tampered: CanvasDesign = {
      ...start,
      faults: { ...start.faults, primary: "crash" },
      design: {
        nodes: start.design.nodes.map((n) =>
          n.kind === "client" ? { ...n, rps: 1, writeShare: 0, call: { ...n.call, timeoutMs: 60_000 } } : n.kind === "service" ? { ...n, workers: 64, service: { ...n.service, meanMs: 1 } } : n,
        ),
      },
    };
    const held = enforceCanvasLocks(tampered, ch);
    const users = held.design.nodes.find((n) => n.id === "users")!;
    expect(users.kind === "client" && [users.rps, users.writeShare, users.call.timeoutMs]).toEqual([ch.start.users.rps, ch.start.users.writePct / 100, ch.start.users.timeoutMs]);
    const app = held.design.nodes.find((n) => n.id === "app1")!;
    // Speed is the problem; workers are the learner's to change in this challenge.
    expect(app.kind === "service" && [app.service.meanMs, app.workers]).toEqual([ch.start.app.ms, 64]);
    expect(held.faults).toEqual({});
  });

  it("locks workers where the guided builder does", () => {
    const ch = CHALLENGES.find((c) => c.id === "read-heavy")!;
    const locks = canvasLocks(ch);
    expect([locks.appWorkers, locks.dbWorkers, locks.noAdd.has("appServer")]).toEqual([true, true, true]);
    const start = challengeCanvas(ch.start);
    const more = { ...start, design: { nodes: start.design.nodes.map((n) => (n.kind === "service" ? { ...n, workers: 99 } : n)) } };
    const held = enforceCanvasLocks(more, ch);
    expect(held.design.nodes.find((n) => n.id === "primary")).toMatchObject({ workers: ch.start.db.workers });
  });

  it("gives new servers the challenge's numbers", () => {
    const ch = CHALLENGES.find((c) => c.id === "read-heavy")!;
    const cd = challengeCanvas(ch.start);
    expect(makeChallengeNode("appServer", cd, ch)).toMatchObject({ role: "app", node: { workers: ch.start.app.workers, service: { meanMs: ch.start.app.ms } } });
    expect(makeChallengeNode("database", cd, ch)).toMatchObject({ role: "db", node: { workers: ch.start.db.workers, service: { meanMs: ch.start.db.ms } } });
  });

  it("keeps roles when a block is removed, and says what a challenge is missing", () => {
    const ch = CHALLENGES.find((c) => c.id === "crash")!;
    const cd = removeNode(challengeCanvas(ch.start), "app1");
    expect(cd.roles?.app2).toBe("app");
    expect(missingForChallenge(cd, ch)).toEqual(["This challenge needs App server 1. Press Reset challenge to bring it back."]);
  });

  it("names the bottleneck and explains a failing run in plain words", async () => {
    const ch = CHALLENGES[0];
    const cd = challengeCanvas(ch.start);
    const { run, verdict } = await grade(cd, ch);
    expect(bottleneckOf(cd, run.summary)).toBe("app1");
    const why = diagnoseCanvas(cd, run.summary);
    expect(why[0]).toMatch(/^\d+\.\d% of requests failed: [\d,]+ timed out \(users gave up after 2\.0 s\)\.$/);
    expect(why[1]).toMatch(/^App server 1 is the bottleneck: 100% busy, with up to [\d,]+ requests waiting\.$/);
    expect(verdict.checks.map((c) => c.ok)).toEqual([false, false, true, true]);
    expect(run.summary.series.failed.length).toBe(30);
  }, 30_000);

  it("says when nothing is near its limit", async () => {
    const ch = CHALLENGES[0];
    const cd = challengeCanvas(ch.solution);
    const { run } = await grade(cd, ch);
    expect(bottleneckOf(cd, run.summary)).toBeNull();
    expect(diagnoseCanvas(cd, run.summary)).toEqual([expect.stringMatching(/^Nothing is near its limit\. The busiest block is App server \d at \d+%\.$/)]);
  }, 30_000);
});

describe("the AI tutor's review of a canvas run", () => {
  // The backend validates the same file (backend/tests/test_playground_review.py),
  // so the two sides can't drift apart silently.
  const fixture = JSON.parse(readFileSync(new URL("../playground/fixtures/canvasReviewRequest.json", import.meta.url), "utf8"));
  const keysOf = (xs: object[]) => [...new Set(xs.flatMap((x) => Object.keys(x)))].sort();

  it("sends every block in the shared fixture's shape, with the page's verdict", async () => {
    const ch = CHALLENGES.find((c) => c.id === "crash")!;
    const cd = challengeCanvas(ch.start);
    const { run } = await grade(cd, ch);
    const p = canvasReviewPayload(cd, run.summary, ch, 2, "  Why does least busy make the crash worse?  ");
    expect(Object.keys(p).sort()).toEqual(Object.keys(fixture).sort());
    expect(Object.keys(p.results).sort()).toEqual(Object.keys(fixture.results).sort());
    expect(keysOf(p.canvas.blocks)).toEqual(keysOf(fixture.canvas.blocks));
    expect(p.canvas.blocks.find((b) => b.id === "lb")?.sends_to).toEqual(["app1", "app2", "app3", "app4", "app5"]);
    expect(p.canvas.blocks.find((b) => b.id === "app1")).toMatchObject({ role: "app", fault: "crash", workers: 4, ms: 20 });
    expect(p.challenge).toMatchObject({ id: "crash", passed: false, hints_seen: 2, hints_total: 3 });
    expect(p.question).toBe("Why does least busy make the crash worse?");
    expect(p.diagnosis.join(" ")).toMatch(/App server 1 crashed/);
  }, 30_000);

  it("leaves out the challenge in the sandbox, and settings a block doesn't have", async () => {
    const cd = starterCanvas();
    const r = await runCanvas(cd, [1], inline);
    const p = canvasReviewPayload(cd, r.summary, undefined, 0, "  ");
    expect(p.challenge).toBeUndefined();
    expect(p.question).toBeUndefined();
    const lb = p.canvas.blocks.find((b) => b.kind === "loadBalancer")!;
    expect(Object.keys(lb).sort()).toEqual(["id", "kind", "label", "lb_policy", "sends_to"]);
  });
});
