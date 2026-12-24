// Running and grading a design problem. The learner's canvas design is run
// once per scenario and seed: each scenario changes only the traffic and
// injects failures into the learner's own blocks, chosen by role. A
// scenario passes when its goals hold on the median of the seeds; the
// design is Accepted when every scenario passes, the structure checks pass
// and it fits the machine budget.

import type { SimResult } from "../engine/engine";
import type { Design, DesignNode, Fault, Scenario } from "../engine/types";
import { runInBackground } from "../engine/background";
import type { CanvasLocks } from "../canvas/challenge";
import { withoutScaling, COL_GAP, machineCount, makeNode, SCALING_PRESETS, type CanvasDesign, type Preset } from "../canvas/model";
import { summariseCanvas, type CanvasSummary } from "../canvas/run";
import { RUN_MS, WARMUP_MS } from "../playground/config";
import { ms, pct, type GoalCheck } from "../playground/evaluate";
import type { Goals, OutsideService, Problem, ProblemScenario, ScenarioFault } from "./types";

/** Three seeds, the median decides: traffic is random, so one run can be lucky. */
export const PROBLEM_SEEDS = [1, 2, 3];

type Role = "app" | "db";

// ---------------------------------------------------------------------------
// The design the learner starts from, and what they may not change.

const usersNode = (p: Problem, i: number): DesignNode => {
  const r = p.requests[i];
  return { id: r.id, label: r.label, kind: "client", rps: r.rps, writeShare: r.op === "write" ? 1 : 0, keys: r.keys, call: { to: "", timeoutMs: r.timeoutMs } };
};

const outsideNode = (o: OutsideService): DesignNode => ({ id: o.id, label: o.label, kind: "service", workers: o.workers, service: o.cv ? { kind: "lognormal", meanMs: o.ms, cv: o.cv } : { kind: "exp", meanMs: o.ms }, calls: [] });

const outsideIds = (p: Problem) => new Set((p.outside ?? []).map((o) => o.id));

/** An empty canvas with only the problem's users blocks, one per request type, and the outside services on the right. */
export function problemStart(p: Problem): CanvasDesign {
  const users = p.requests.map((_, i) => usersNode(p, i));
  const outside = (p.outside ?? []).map(outsideNode);
  const positions = Object.fromEntries([...users.map((n, i) => [n.id, { x: 0, y: i * 140 }]), ...outside.map((n, i) => [n.id, { x: COL_GAP * 4, y: i * 140 }])]);
  return { design: { nodes: [...users, ...outside] }, positions, faults: {}, roles: {} };
}

export function problemLocks(p: Problem): CanvasLocks {
  const users = new Set(p.requests.map((r) => r.id));
  return { by: "problem", undeletable: new Set([...users, ...outsideIds(p)]), fixed: outsideIds(p), users, faults: true, serviceMs: true, appWorkers: true, dbWorkers: true, cacheSize: p.machines.cache.capacity, noAdd: new Set<Preset>(["users", ...SCALING_PRESETS]) };
}

/** Machines the learner pays for: outside services are someone else's. */
export const problemMachines = (cd: CanvasDesign, p: Problem): number => {
  const outside = outsideIds(p);
  return machineCount({ nodes: cd.design.nodes.filter((n) => !outside.has(n.id)) });
};

/** A new block with this problem's machine specs; servers get a role from their preset. */
export function makeProblemNode(preset: Preset, cd: CanvasDesign, p: Problem): { node: DesignNode; role?: Role } {
  const node = makeNode(preset, cd.design);
  if (node.kind === "loadBalancer" && p.lbDefault) return { node: { ...node, policy: p.lbDefault } };
  if (node.kind === "cache") return { node: { ...node, capacity: p.machines.cache.capacity } };
  if (node.kind !== "service") return { node };
  const role: Role = preset === "database" ? "db" : "app";
  const spec = role === "db" ? p.machines.database : p.machines.appServer;
  return { node: { ...node, workers: spec.workers, service: { ...node.service, meanMs: spec.ms } }, role };
}

/** Hold what the problem fixes (traffic, patience, machine specs, outside services), whatever the canvas or a share link says. */
export function enforceProblem(design: CanvasDesign, p: Problem): CanvasDesign {
  const cd = withoutScaling(design);
  const roles = { ...(cd.roles ?? {}) };
  const outside = new Map((p.outside ?? []).map((o) => [o.id, o]));
  for (const id of outside.keys()) delete roles[id];
  const nodes = cd.design.nodes.map((n): DesignNode => {
    const o = outside.get(n.id);
    if (o) return outsideNode(o);
    const i = p.requests.findIndex((r) => r.id === n.id);
    if (n.kind === "client" && i >= 0) {
      const fixed = usersNode(p, i);
      return fixed.kind === "client" ? { ...fixed, call: { ...n.call, timeoutMs: fixed.call.timeoutMs } } : n;
    }
    if (n.kind === "service") {
      const spec = roles[n.id] === "db" ? p.machines.database : p.machines.appServer;
      return { ...n, workers: spec.workers, service: { ...n.service, meanMs: spec.ms } };
    }
    if (n.kind === "cache") return { ...n, capacity: p.machines.cache.capacity };
    return n;
  });
  return { ...cd, design: { nodes }, faults: {}, roles };
}

export function missingForProblem(cd: CanvasDesign, p: Problem): string[] {
  const ids = new Set(cd.design.nodes.map((n) => n.id));
  const needed = [...p.requests, ...(p.outside ?? [])];
  return needed.filter((r) => !ids.has(r.id)).map((r) => `This problem needs the ${r.label} block. Press Start over to bring it back.`);
}

// ---------------------------------------------------------------------------
// Structure: checks on the drawing itself, before any traffic.

/**
 * Every path a request type can take must end at a database (or an outside
 * service): an app server or a cache with nowhere to send a write has
 * "stored" it nowhere. Writes must all reach one database, the primary:
 * spreading them over several would need sharding or replication, which the
 * simulator doesn't model. Request types the problem says must reach an
 * outside service must always get there. Returns one plain sentence per
 * problem found.
 */
export function structureProblems(cd: CanvasDesign, p: Problem): string[] {
  const byId = new Map(cd.design.nodes.map((n) => [n.id, n]));
  const roles = cd.roles ?? {};
  const outside = outsideIds(p);
  const name = (id: string) => byId.get(id)?.label ?? id;
  const isDb = (id: string) => byId.get(id)?.kind === "service" && roles[id] === "db" && !outside.has(id);
  const nextOf = (id: string, op: "read" | "write"): string[] => {
    const n = byId.get(id);
    if (!n) return [];
    const next = n.kind === "client" || n.kind === "cache" || n.kind === "queue" || n.kind === "rateLimiter" ? (n.call.to ? [n.call.to] : []) : n.kind === "loadBalancer" ? n.to : (n.calls ?? []).filter((c) => !c.on || c.on === "all" || c.on === op).map((c) => c.to);
    return next.filter((t) => byId.has(t));
  };
  const out: string[] = [];
  const passed = new Map<string, Set<string>>();
  const writeDbs = new Set<string>();
  for (const r of p.requests) {
    const ends = new Set<string>();
    const seen = new Set<string>();
    passed.set(r.id, seen);
    const walk = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const next = nextOf(id, r.op);
      if (!next.length) ends.add(id);
      next.forEach(walk);
    };
    walk(r.id);
    const bad = [...ends].filter((id) => !isDb(id) && !outside.has(id));
    const what = r.label.toLowerCase();
    if (bad.length) out.push(`Some ${what} end at ${bad.map(name).join(" and ")}, not at a database: every path must reach one.`);
    if (r.op === "write") [...ends].filter(isDb).forEach((id) => writeDbs.add(id));
  }
  if (writeDbs.size > 1)
    out.push(`Writes reach ${[...writeDbs].map(name).join(" and ")}. Send every write to one database, the primary: spreading writes over several needs sharding, which this simulator doesn't model. Extra databases can serve reads.`);
  for (const id of p.freshOnly ?? []) {
    const caches = cd.design.nodes.filter((n) => n.kind === "cache" && n.call.to === id);
    if (caches.length) out.push(`${caches.map((c) => name(c.id)).join(" and ")} sits in front of ${name(id)}, whose answers change by the second: shoppers would see stale ones. Read it fresh.`);
  }
  for (const id of p.waitFor ?? []) {
    const queues = cd.design.nodes.filter((n) => n.kind === "queue" && n.call.to === id);
    if (queues.length) out.push(`${queues.map((q) => name(q.id)).join(" and ")} sits in front of ${name(id)}, but users must hear its answer before they're told anything. Call it directly.`);
  }
  for (const [rid, targets] of Object.entries(p.mustReach ?? {})) {
    const r = p.requests.find((x) => x.id === rid);
    if (!r) continue;
    for (const t of targets) {
      // Always reaches t: a load balancer must reach it through every target; a server through any one call, since it makes them all.
      const memo = new Map<string, boolean>();
      const always = (id: string): boolean => {
        if (id === t) return true;
        if (memo.has(id)) return memo.get(id)!;
        memo.set(id, false);
        const n = byId.get(id);
        const next = nextOf(id, r.op);
        const v = !!n && next.length > 0 && (n.kind === "loadBalancer" ? next.every(always) : next.some(always));
        memo.set(id, v);
        return v;
      };
      if (!always(r.id)) out.push(`Some ${r.label.toLowerCase()} never reach ${name(t)}, but every one must.`);
    }
  }
  if (p.writesClearCache) {
    // A cache that serves reads keeps its old copy unless writes pass through it.
    const readCaches = new Set(p.requests.filter((r) => r.op === "read").flatMap((r) => [...passed.get(r.id)!].filter((id) => byId.get(id)?.kind === "cache")));
    for (const r of p.requests.filter((x) => x.op === "write")) {
      const missed = [...readCaches].filter((id) => !passed.get(r.id)!.has(id));
      if (missed.length) out.push(`${r.label} don't pass through ${missed.map(name).join(" and ")}, so it keeps serving old copies: send them through every cache that serves reads.`);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// One scenario on the learner's design.

/** The learner's blocks with this role, in name order: "one" picks the first. */
function targets(cd: CanvasDesign, f: ScenarioFault): string[] {
  if (f.target === "outside") return f.node && cd.design.nodes.some((n) => n.id === f.node) ? [f.node] : [];
  const roles = cd.roles ?? {};
  const ids = cd.design.nodes
    .filter((n) => (f.target === "cache" ? n.kind === "cache" : n.kind === "service" && (roles[n.id] ?? "app") === f.target))
    .sort((a, b) => (a.label ?? a.id).localeCompare(b.label ?? b.id, undefined, { numeric: true }))
    .map((n) => n.id);
  return f.which === "one" ? ids.slice(0, 1) : ids;
}

export function scenarioFor(cd: CanvasDesign, sc: ProblemScenario, seed: number): { design: Design; scenario: Scenario } {
  const nodes = cd.design.nodes.map((n): DesignNode => {
    const t = n.kind === "client" ? sc.traffic?.[n.id] : undefined;
    return t && n.kind === "client" ? { ...n, ...(t.rps !== undefined ? { rps: t.rps } : {}), ...(t.steps ? { steps: t.steps } : {}) } : n;
  });
  const faults: Fault[] = (sc.faults ?? []).flatMap((f) => targets(cd, f).map((node) => ({ node, kind: f.kind, atMs: f.atMs, untilMs: f.untilMs, ...(f.factor ? { factor: f.factor } : {}) })));
  return { design: { nodes }, scenario: { durationMs: RUN_MS, seed, warmupMs: WARMUP_MS, bucketMs: 1000, faults } };
}

export interface RequestStats {
  sent: number;
  /** Share that failed. */
  failed: number;
  p99: number;
}

export interface ScenarioResult {
  scenario: ProblemScenario;
  passed: boolean;
  checks: GoalCheck[];
  /** Medians over the seeds. */
  failed: number;
  byRequest: Record<string, RequestStats>;
  /** Medians over the seeds, summed over the design's queues: messages given up on, and messages still waiting in the last second. */
  queue: { lost: number; waitingAtEnd: number };
  /** The first seed in full, for the canvas's block stats and the bottleneck. */
  summary: CanvasSummary;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

function requestStats(r: SimResult, id: string): RequestStats {
  const c = r.clients[id];
  if (!c) return { sent: 0, failed: 0, p99: 0 };
  const failed = c.failed.timeout + c.failed.error + c.failed.rejected;
  return { sent: c.sent, failed: c.sent ? failed / c.sent : 0, p99: c.ok ? c.latency.p99 : 0 };
}

export function checkScenario(p: Problem, sc: ProblemScenario, failed: number, byRequest: Record<string, RequestStats>, queue = { lost: 0, waitingAtEnd: 0 }): GoalCheck[] {
  const g: Goals = { ...p.goals, ...sc.goals, p99Ms: { ...p.goals.p99Ms, ...sc.goals?.p99Ms }, ...(p.goals.queue ? { queue: { ...p.goals.queue, ...sc.goals?.queue } } : {}) };
  const checks: GoalCheck[] = p.requests
    .filter((r) => g.p99Ms[r.id] !== undefined)
    .map((r) => {
      const s = byRequest[r.id];
      const limit = g.p99Ms[r.id];
      return { label: `${r.label} p99`, ok: s.p99 > 0 && s.p99 < limit, actual: s.p99 > 0 ? ms(s.p99) : "nothing succeeded", target: `under ${ms(limit)}` };
    });
  checks.push({ label: "Failed requests", ok: failed <= g.maxFailed, actual: pct(failed), target: `at most ${pct(g.maxFailed, g.maxFailed < 0.01 ? 1 : 0)}` });
  if (g.queue) {
    const q = g.queue;
    checks.push({ label: `${q.what} lost`, ok: queue.lost <= q.maxLost, actual: Math.round(queue.lost).toLocaleString(), target: q.maxLost ? `at most ${q.maxLost.toLocaleString()}` : "none" });
    checks.push({ label: `${q.what} waiting at the end`, ok: queue.waitingAtEnd <= q.maxWaitingAtEnd, actual: Math.round(queue.waitingAtEnd).toLocaleString(), target: `at most ${q.maxWaitingAtEnd.toLocaleString()}` });
  }
  return checks;
}

export async function runScenario(
  cd: CanvasDesign,
  p: Problem,
  sc: ProblemScenario,
  run: (d: Design, s: Scenario) => Promise<SimResult> = runInBackground,
  seeds = PROBLEM_SEEDS,
): Promise<ScenarioResult> {
  const results: SimResult[] = [];
  for (const seed of seeds) {
    const { design, scenario } = scenarioFor(cd, sc, seed);
    results.push(await run(design, scenario));
  }
  const failedOf = (r: SimResult) => {
    const cs = Object.values(r.clients);
    const sent = cs.reduce((a, c) => a + c.sent, 0);
    return sent ? cs.reduce((a, c) => a + c.failed.timeout + c.failed.error + c.failed.rejected, 0) / sent : 0;
  };
  const failed = median(results.map(failedOf));
  const byRequest: Record<string, RequestStats> = {};
  for (const r of p.requests) {
    const per = results.map((x) => requestStats(x, r.id));
    // A seed where nothing succeeded has no p99: rank it as the slowest, not the fastest.
    const p99 = median(per.map((x) => (x.p99 > 0 ? x.p99 : Infinity)));
    byRequest[r.id] = { sent: median(per.map((x) => x.sent)), failed: median(per.map((x) => x.failed)), p99: Number.isFinite(p99) ? p99 : 0 };
  }
  const queues = (r: SimResult) => Object.values(r.nodes).filter((n) => n.kind === "queue");
  const queue = {
    lost: median(results.map((r) => queues(r).reduce((a, n) => a + n.totals.deadLettered, 0))),
    waitingAtEnd: median(results.map((r) => queues(r).reduce((a, n) => a + (n.series.queue[n.series.queue.length - 1] ?? 0), 0))),
  };
  const checks = checkScenario(p, sc, failed, byRequest, queue);
  const summary = summariseCanvas(results[0]);
  return { scenario: sc, passed: checks.every((c) => c.ok), checks, failed, byRequest, queue, summary: { ...summary, errorRate: failed } };
}

export interface Submission {
  /** "samples" runs only the visible scenarios and is never Accepted. */
  kind: "samples" | "submit";
  scenarios: ScenarioResult[];
  structure: string[];
  machines: number;
  withinBudget: boolean;
  accepted: boolean;
}

export async function gradeDesign(
  cd: CanvasDesign,
  p: Problem,
  kind: Submission["kind"],
  run: (d: Design, s: Scenario) => Promise<SimResult> = runInBackground,
  onProgress?: (done: number, of: number) => void,
  seeds = PROBLEM_SEEDS,
): Promise<Submission> {
  const fixed = enforceProblem(cd, p);
  const chosen = p.scenarios.filter((s) => kind === "submit" || !s.hidden);
  const scenarios: ScenarioResult[] = [];
  for (const sc of chosen) {
    onProgress?.(scenarios.length, chosen.length);
    scenarios.push(await runScenario(fixed, p, sc, run, seeds));
  }
  onProgress?.(chosen.length, chosen.length);
  const structure = structureProblems(fixed, p);
  const machines = problemMachines(fixed, p);
  const withinBudget = machines <= p.budget.machines;
  const accepted = kind === "submit" && !structure.length && withinBudget && scenarios.every((s) => s.passed);
  return { kind, scenarios, structure, machines, withinBudget, accepted };
}
