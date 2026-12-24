// The blocks that scale by themselves or turn requests away: how they behave
// in the simulator, what they cost, how they travel in links, and the two
// challenges built on them.

import { describe, expect, it } from "vitest";

import { designCost, FUNCTION_GB, FUNCTION_GB_SECOND, FUNCTION_PER_MILLION } from "../cost";
import { runSimulation } from "../engine/engine";
import type { DesignNode, ServiceNode } from "../engine/types";
import { CHALLENGES } from "../playground/challenges";
import { enforceProblem, problemLocks } from "../problems/grade";
import { PROBLEMS } from "../problems/problems";
import { ALL_CHALLENGES, CANVAS_CHALLENGES } from "./canvasChallenges";
import { canvasLocks, challengeCanvas, CHALLENGE_SEEDS, checkCanvasGoals, diagnoseCanvas, enforceCanvasLocks, makeChallengeNode, missingForChallenge, solutionOf, startOf } from "./challenge";
import { connect, disconnect, JUMP_CAP, jumpSteps, jumpTimes, linksOf, machineCount, makeNode, SCALING_PRESETS, starterCanvas, validateCanvas, withoutScaling, type CanvasDesign } from "./model";
import { canvasReviewPayload } from "./review";
import { runCanvas } from "./run";
import { decodeCanvas, encodeCanvas } from "./share";

const inline = (d: Parameters<typeof runSimulation>[0], s: Parameters<typeof runSimulation>[1]) => Promise.resolve(runSimulation(d, s));
const scenario = { durationMs: 30_000, seed: 1, warmupMs: 3000 };
const client = (rps: number, to: string, extra: object = {}): DesignNode => ({ id: "users", kind: "client", rps, call: { to, timeoutMs: 2000 }, ...extra });
const server = (extra: Partial<ServiceNode> = {}): ServiceNode => ({ id: "app", kind: "service", workers: 4, service: { kind: "exp", meanMs: 20 }, ...extra });
const cd = (nodes: DesignNode[]): CanvasDesign => ({ design: { nodes }, positions: {}, faults: {} });

describe("rate limiter", () => {
  const limited = (rps: number, burst = 0, sent = 400) => runSimulation({ nodes: [client(sent, "lim"), { id: "lim", kind: "rateLimiter", rps, burst, call: { to: "app" } }, server({ workers: 16 })] }, scenario);

  it("lets its rate through and counts the rest as throttled, not failed", () => {
    const r = limited(100, 20);
    const c = r.clients.users;
    expect(r.nodes.app.totals.arrivals / 30).toBeCloseTo(100, -1);
    expect(c.failed).toEqual({ timeout: 0, rejected: 0, error: 0 });
    expect(c.ok + c.throttled!).toBe(c.sent);
    expect(r.nodes.lim.totals.failed + r.nodes.lim.totals.rejected).toBe(0);
  });

  it("does nothing below its limit once it allows a burst", () => {
    const r = limited(400, 200, 200);
    expect(r.clients.users.throttled).toBeUndefined();
    expect(r.clients.users.ok).toBe(r.clients.users.sent);
  });

  it("is throttled all the way back through whatever is in front of it", () => {
    const r = runSimulation({ nodes: [client(300, "lb"), { id: "lb", kind: "loadBalancer", policy: "roundRobin", to: ["front"] }, server({ id: "front", workers: 64, calls: [{ to: "lim" }] }), { id: "lim", kind: "rateLimiter", rps: 100, burst: 0, call: { to: "app" } }, server({ workers: 64 })] }, scenario);
    expect(r.clients.users.failed).toEqual({ timeout: 0, rejected: 0, error: 0 });
    expect(r.clients.users.throttled!).toBeGreaterThan(4000);
    expect(r.nodes.front.throttled).toBe(r.nodes.lb.throttled);
  });
});

describe("auto-scaling group", () => {
  const jump = { steps: jumpSteps(200, 4) };
  const run = (scale: ServiceNode["scale"], c = client(200, "app", jump)) => runSimulation({ nodes: [c, server({ scale })] }, scenario);

  it("adds servers in a jump, no sooner than they can start, and lets them go afterwards", () => {
    const s = run({ min: 2, max: 8, targetUtil: 0.7, startMs: 4000 }).nodes.app.servers!;
    expect(Math.max(...s.series.slice(4, 14))).toBeLessThanOrEqual(3);
    expect(s.max).toBe(8);
    expect(s.series[29]).toBeLessThan(5);
    expect(Math.min(...s.series)).toBeGreaterThanOrEqual(2);
  });

  it("settles near the busy share it aims for", () => {
    const r = run({ min: 1, max: 20, targetUtil: 0.5, startMs: 1000 }, client(1000, "app")).nodes.app;
    const steady = r.series.busy.slice(10).reduce((a, b) => a + b, 0) / (4 * r.servers!.series.slice(10).reduce((a, b) => a + b, 0));
    expect(steady).toBeGreaterThan(0.38);
    expect(steady).toBeLessThan(0.56);
  });

  it("with no room to scale, behaves exactly like one server with all the workers", () => {
    const group = run({ min: 3, max: 3, targetUtil: 0.7, startMs: 4000 });
    const plain = runSimulation({ nodes: [client(200, "app", jump), server({ workers: 12 })] }, scenario);
    expect(group.clients).toEqual(plain.clients);
    expect(group.nodes.app.utilisation).toBeCloseTo(plain.nodes.app.utilisation, 10);
    expect(group.nodes.app.servers).toEqual({ series: new Array(30).fill(3), max: 3, paid: 3 });
  });

  it("pays for the servers that ran, and at least the fewest", async () => {
    const d = cd([client(200, "app", jump), server({ scale: { min: 2, max: 8, targetUtil: 0.7, startMs: 4000 } })]);
    const each = 0.0816 * 730;
    const before = designCost(d.design, undefined);
    expect(before.items[0]).toMatchObject({ from: true });
    expect(before.fixed).toBeCloseTo(2 * each, 6);
    const { summary } = await runCanvas(d, [1], inline);
    const after = designCost(d.design, undefined, summary.blocks);
    expect(after.total).toBeCloseTo(summary.blocks.app.servers!.paid * each, 6);
    expect(after.total).toBeGreaterThan(before.total);
    expect(after.total).toBeLessThan(8 * each);
  });
});

describe("serverless function", () => {
  const run = (workers: number, coldMs: number) => runSimulation({ nodes: [client(200, "app"), server({ workers, service: { kind: "fixed", meanMs: 100 }, serverless: { coldMs } })] }, scenario);

  it("makes only the calls that start a new copy wait", () => {
    const r = run(100, 400);
    expect(r.nodes.app.coldStarts!).toBeGreaterThan(15);
    expect(r.nodes.app.coldStarts!).toBeLessThanOrEqual(100);
    // The first calls of all are slow; after the warm-up nearly all are not.
    expect(r.clients.users.latency.p50).toBeLessThan(110);
    expect(r.clients.users.ok).toBe(r.clients.users.sent);
  });

  it("turns calls away beyond its limit, and keeps none waiting", () => {
    const r = run(10, 0);
    expect(r.clients.users.failed.rejected).toBeGreaterThan(1000);
    expect(r.nodes.app.maxQueue).toBe(0);
  });

  it("costs per call and per second it runs, and nothing before a run", async () => {
    const d = cd([client(200, "app"), server({ workers: 100, serverless: { coldMs: 400 } })]);
    const before = designCost(d.design, undefined);
    expect([before.total, before.items[0].monthly, before.items[0].perUse]).toEqual([0, null, "Pay per use"]);
    const { summary } = await runCanvas(d, [1], inline);
    const { rps, busy } = summary.blocks.app;
    const month = 730 * 3600;
    expect(designCost(d.design, undefined, summary.blocks).total).toBeCloseTo((rps * month * FUNCTION_PER_MILLION) / 1e6 + busy * month * FUNCTION_GB * FUNCTION_GB_SECOND, 6);
  });
});

describe("on the canvas", () => {
  const all = (): CanvasDesign => {
    let d = starterCanvas();
    for (const p of SCALING_PRESETS) d = { ...d, design: { nodes: [...d.design.nodes, makeNode(p, d.design)] } };
    return d;
  };
  const idOf = (d: CanvasDesign, f: (n: DesignNode) => boolean) => d.design.nodes.find(f)!.id;

  it("connects, disconnects and checks a rate limiter like other blocks with one way out", () => {
    let d = all();
    const lim = idOf(d, (n) => n.kind === "rateLimiter");
    d = { ...d, design: connect(d.design, "users", lim) };
    expect(validateCanvas(d).some((i) => i.node === lim && /let/.test(i.message))).toBe(true);
    d = { ...d, design: connect(d.design, lim, "lb") };
    expect(linksOf(d.design).filter((l) => l.source === lim).map((l) => l.target)).toEqual(["lb"]);
    d = { ...d, design: disconnect(d.design, linksOf(d.design).find((l) => l.source === lim)!) };
    expect(linksOf(d.design).some((l) => l.source === lim)).toBe(false);
  });

  it("counts a group's fewest servers, and neither functions nor limiters, as machines", () => {
    expect(machineCount(all().design)).toBe(machineCount(starterCanvas().design) + 2);
  });

  it("carries every setting in a link, and holds a tampered one to its limits", () => {
    const d = all();
    d.design.nodes = d.design.nodes.map((n) => (n.kind === "client" ? { ...n, steps: jumpSteps(n.rps, 4) } : n));
    // Loading gives a server with no calls an empty list of them, as it always has.
    expect(decodeCanvas(encodeCanvas(d))!.design.nodes).toEqual(d.design.nodes.map((n) => (n.kind === "service" ? { ...n, calls: n.calls ?? [] } : n)));
    const wild = { ...d, design: { nodes: d.design.nodes.map((n): DesignNode => (n.kind === "rateLimiter" ? { ...n, rps: -5, burst: 1e9 } : n.kind === "client" ? { ...n, steps: [{ atMs: 1, rps: 1e9 }] } : n.kind === "service" && n.scale ? { ...n, scale: { min: 50, max: 1, targetUtil: 9, startMs: 0 } } : n)) } };
    const nodes = decodeCanvas(encodeCanvas(wild))!.design.nodes;
    expect(nodes.find((n) => n.kind === "rateLimiter")).toMatchObject({ rps: 10, burst: 1000 });
    expect(nodes.find((n) => n.kind === "client")).not.toHaveProperty("steps");
    expect(nodes.find((n) => n.kind === "service" && n.scale)).toMatchObject({ scale: { min: 20, max: 20, targetUtil: 0.9, startMs: 1000 } });
  });

  it("reads a traffic jump back from its steps, even at the cap", () => {
    for (const rps of [10, 200, 1500, 4000]) for (const t of [1, 2]) expect(jumpTimes(rps, jumpSteps(rps, t))).toBe(t);
    expect(jumpTimes(200, jumpSteps(200, 4))).toBe(4);
    expect(jumpSteps(4000, 4)![0].rps).toBe(JUMP_CAP);
  });

  it("explains scaling and throttling in plain words, and tells the tutor", async () => {
    const d = solutionOf(CANVAS_CHALLENGES[0]);
    const { summary } = await runCanvas(d, [1], inline);
    expect(diagnoseCanvas(d, summary).join(" ")).toMatch(/App server group grew from 3 to 8 servers and ran \d\.\d on average/);
    expect(canvasReviewPayload(d, summary, CANVAS_CHALLENGES[0], 0).canvas.blocks.find((b) => b.id === "group")).toMatchObject({ kind: "service", variant: "autoScaling", min_servers: 3, max_servers: 8 });
    const w = solutionOf(CANVAS_CHALLENGES[1]);
    const weak = await runCanvas(w, [1], inline);
    expect(diagnoseCanvas(w, weak.summary).join(" ")).toMatch(/Rate limiter turned away \d+% of what reached it/);
    const p = canvasReviewPayload(w, weak.summary, CANVAS_CHALLENGES[1], 0);
    // A backend that doesn't know rate limiters must still accept it.
    expect(p.canvas.blocks.find((b) => b.id === "limiter")).toMatchObject({ kind: "loadBalancer", variant: "rateLimiter", limit_rps: 150 });
    expect(p.results.throttled_rate).toBeGreaterThan(0.5);
    for (const c of p.challenge!.checks) expect(c.actual.length <= 40 && c.target.length <= 40 && c.label.length <= 60).toBe(true);
  }, 20_000);
});

describe("the canvas's own challenges", () => {
  for (const ch of CANVAS_CHALLENGES)
    it(`${ch.id}: the start fails and the solution passes`, async () => {
      const grade = async (d: CanvasDesign) => {
        expect(validateCanvas(d)).toEqual([]);
        expect(missingForChallenge(d, ch)).toEqual([]);
        expect(enforceCanvasLocks(d, ch).design).toEqual(d.design);
        const r = await runCanvas(d, CHALLENGE_SEEDS, inline);
        return checkCanvasGoals(r.summary, d, ch.goals).passed;
      };
      expect(await grade(startOf(ch))).toBe(false);
      expect(await grade(solutionOf(ch))).toBe(true);
    }, 30_000);

  it("pay-for-use can't be passed with a fixed number of servers", async () => {
    const ch = CANVAS_CHALLENGES[0];
    for (const count of [5, 6, 7]) {
      const d = solutionOf(ch);
      const fixed = { ...d, design: { nodes: d.design.nodes.map((n): DesignNode => (n.kind === "service" && n.scale ? { ...n, scale: { ...n.scale, min: count, max: count } } : n)) } };
      const r = await runCanvas(fixed, CHALLENGE_SEEDS, inline);
      expect(checkCanvasGoals(r.summary, fixed, ch.goals).passed).toBe(false);
    }
  }, 60_000);

  it("hold the traffic, the start-up time and the database, and won't let requests skip it", () => {
    const [pay, weak] = CANVAS_CHALLENGES;
    const sol = solutionOf(pay);
    const held = enforceCanvasLocks({ ...sol, design: { nodes: sol.design.nodes.map((n): DesignNode => (n.kind === "client" ? { ...n, rps: 1, steps: undefined } : n.kind === "service" ? { ...n, service: { ...n.service, meanMs: 1 }, scale: { min: 1, max: 20, targetUtil: 0.5, startMs: 1 } } : n)) } }, pay);
    expect(held.design.nodes.find((n) => n.kind === "client")).toMatchObject({ rps: 300, steps: jumpSteps(300, 4) });
    expect(held.design.nodes.find((n) => n.id === "group")).toMatchObject({ service: { meanMs: 20 }, scale: { max: 20, startMs: 2000 } });
    expect(held.design.nodes.find((n) => n.id === "primary")).not.toHaveProperty("scale");
    expect(makeChallengeNode("autoScaling", sol, pay).node).toMatchObject({ workers: 4, scale: { startMs: 2000 } });
    expect([...canvasLocks(weak).users]).toEqual(["users", "greedy"]);
    const start = startOf(weak);
    const cut = { ...start, design: { nodes: start.design.nodes.map((n): DesignNode => (n.id === "app1" && n.kind === "service" ? { ...n, calls: [] } : n)) } };
    expect(missingForChallenge(cut, weak)).toEqual(["In this challenge every request must reach Database. Connect App server 1 to it."]);
  });
});

describe("where the new blocks don't belong", () => {
  it("the older challenges and every design problem leave them out, whatever a link says", () => {
    const plain = (d: CanvasDesign) => d.design.nodes.every((n) => n.kind !== "rateLimiter" && !(n.kind === "service" && (n.scale || n.serverless)));
    const add = (d: CanvasDesign): CanvasDesign => ({ ...d, design: { nodes: [...d.design.nodes, ...SCALING_PRESETS.map((p) => makeNode(p, d.design))] } });
    for (const ch of CHALLENGES) {
      expect(SCALING_PRESETS.every((p) => canvasLocks(ch).noAdd.has(p))).toBe(true);
      expect(plain(enforceCanvasLocks(add(challengeCanvas(ch.start)), ch))).toBe(true);
    }
    for (const p of PROBLEMS) {
      expect(SCALING_PRESETS.every((x) => problemLocks(p).noAdd.has(x))).toBe(true);
      expect(plain(enforceProblem(add(starterCanvas()), p))).toBe(true);
    }
    const d = starterCanvas();
    expect(withoutScaling(d)).toBe(d);
  });

  it("numbers the canvas's own challenges after the guided builder's", () => {
    expect(ALL_CHALLENGES.map((c) => c.id)).toEqual([...CHALLENGES.map((c) => c.id), "pay-for-use", "weak-database"]);
  });
});
