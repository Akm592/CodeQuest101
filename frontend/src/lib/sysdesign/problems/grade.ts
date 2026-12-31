// Running and grading a design problem. The learner's canvas design is run
// once per scenario and seed: each scenario changes only the traffic and
// injects failures into the learner's own blocks, chosen by role. A
// scenario passes when its goals hold on the median of the seeds; the
// design is Accepted when every scenario passes, the structure checks pass
// and it fits the monthly budget.

import type { SimResult } from "../engine/engine";
import { targetsOf, type Design, type DesignNode, type Fault, type Scenario } from "../engine/types";
import { runInBackground } from "../engine/background";
import type { CanvasLocks } from "../canvas/challenge";
import { AI_PRESETS, alwaysReaches, COL_GAP, databaseCalls, DELIVERY_PRESETS, keepLabel, makeNode, nextFor, pathOf, SCALING_PRESETS, skipsApp, withoutAi, withoutDelivery, withoutScaling, type CanvasDesign, type Op, type Preset } from "../canvas/model";
import { summariseCanvas, type CanvasSummary } from "../canvas/run";
import { RUN_MS, WARMUP_MS } from "../playground/config";
import { designCost, usd, type DesignCost, type Usage } from "../cost";
import { ms, pct, type GoalCheck } from "../playground/evaluate";
import type { Goals, OutsideService, Problem, ProblemScenario, RequestType, ScenarioFault } from "./types";

/** Three seeds, the median decides: traffic is random, so one run can be lucky. */
export const PROBLEM_SEEDS = [1, 2, 3];

type Role = "app" | "db";

// ---------------------------------------------------------------------------
// The design the learner starts from, and what they may not change.

const usersNode = (p: Problem, i: number): DesignNode => {
  const r = p.requests[i];
  return { id: r.id, label: r.label, kind: "client", rps: r.rps, writeShare: r.op === "write" ? 1 : 0, keys: r.keys, ...(r.files ? { files: true } : {}), call: { to: "", timeoutMs: r.timeoutMs } };
};

const outsideNode = (o: OutsideService): DesignNode => ({ id: o.id, label: o.label, kind: "service", workers: o.workers, service: o.cv ? { kind: "lognormal", meanMs: o.ms, cv: o.cv } : { kind: "exp", meanMs: o.ms }, calls: [] });

/** What this request type asks for. */
const opOf = (r: RequestType): Op => (r.files ? "file" : r.op);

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
  return { by: "problem", undeletable: new Set([...users, ...outsideIds(p)]), fixed: outsideIds(p), users, faults: true, serviceMs: true, appWorkers: true, dbWorkers: true, cacheSize: p.machines.cache.capacity, noAdd: new Set<Preset>(["users", ...SCALING_PRESETS, ...(p.ai ? [] : AI_PRESETS), ...(p.files ? [] : DELIVERY_PRESETS)]), ...(p.ai ? { ai: true as const } : {}), ...(p.files ? { files: true as const } : {}) };
}

/** What the learner's own blocks cost a month: outside services are someone else's. */
export const problemCost = (cd: CanvasDesign, p: Problem): DesignCost => {
  const outside = outsideIds(p);
  return designCost({ nodes: cd.design.nodes.filter((n) => !outside.has(n.id)) }, cd.roles);
};

/** Holds an AI block, or an app server's calls to one, to the problem's plan. */
function heldAi(n: DesignNode, ai: Problem["ai"]): DesignNode {
  if (!ai) return n;
  if (n.kind === "llm") return { ...n, requestsPerMin: ai.requestsPerMin, outputPerMin: ai.outputPerMin, promptTokens: ai.promptTokens, answerTokens: ai.answerTokens };
  if (n.kind === "vectorDb") return { ...n, gb: ai.gb, passages: ai.passages };
  return n.kind === "service" ? { ...n, llmCalls: ai.llmCalls } : n;
}

const heldFiles = (n: DesignNode, f: Problem["files"]): DesignNode => (f && n.kind === "fileStore" ? { ...n, gb: f.gb, fileKb: f.fileKb } : n);

/** A new block with this problem's machine specs; servers get a role from their preset. */
export function makeProblemNode(preset: Preset, cd: CanvasDesign, p: Problem): { node: DesignNode; role?: Role } {
  const node = makeNode(preset, cd.design);
  if (node.kind === "loadBalancer" && p.lbDefault) return { node: { ...node, policy: p.lbDefault } };
  if (node.kind === "cache") return { node: { ...node, capacity: p.machines.cache.capacity } };
  if (node.kind !== "service") return { node: heldFiles(heldAi(node, p.ai), p.files) };
  const role: Role = preset === "database" ? "db" : "app";
  const spec = role === "db" ? p.machines.database : p.machines.appServer;
  return { node: heldAi({ ...node, workers: spec.workers, service: { ...node.service, meanMs: spec.ms } }, p.ai), role };
}

/** Hold what the problem fixes (traffic, patience, machine specs, outside services), whatever the canvas or a share link says. */
export function enforceProblem(design: CanvasDesign, p: Problem): CanvasDesign {
  const plain = p.ai ? withoutScaling(design) : withoutAi(withoutScaling(design));
  const cd = p.files ? plain : withoutDelivery(plain);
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
      return heldAi({ ...n, workers: spec.workers, service: { ...n.service, meanMs: spec.ms } }, p.ai);
    }
    if (n.kind === "cache") return { ...n, capacity: p.machines.cache.capacity };
    return heldFiles(heldAi(n, p.ai), p.files);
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
 * Every request must pass through an app server, where the code runs, except
 * requests for files, which a CDN or file storage can answer. Databases only
 * answer: they call nothing.
 *
 * Every request must always reach a database: an app server or a cache with
 * nowhere to send a write has "stored" it nowhere, and a page that never asks
 * the database shows nothing. Reads, and writes the user waits for, must get
 * there without a queue on the way, because a queue answers before the work
 * is done. Writes must all reach one database, the primary: spreading them
 * over several would need sharding or replication, which the simulator
 * doesn't model. Request types the problem says must reach an outside service
 * must always get there. Returns one plain sentence per problem found.
 */
export function structureProblems(cd: CanvasDesign, p: Problem): string[] {
  const { design } = cd;
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const roles = cd.roles ?? {};
  const outside = outsideIds(p);
  const name = (id: string) => byId.get(id)?.label ?? id;
  const names = (ids: string[]) => ids.map(name).join(" and ");
  const isDb = (id: string) => byId.get(id)?.kind === "service" && roles[id] === "db" && !outside.has(id);
  const out: string[] = [];
  const passed = new Map(p.requests.map((r) => [r.id, pathOf(design, r.id, opOf(r))]));
  const queuesOn = (r: RequestType) => [...passed.get(r.id)!].filter((id) => byId.get(id)?.kind === "queue");
  const noAnswer = (r: RequestType) =>
    `Some ${r.label.toLowerCase()} wait in ${names(queuesOn(r))}. A queue answers before the work is done, so ${r.op === "read" ? "users would get no data back" : "users would hear “done” too early"}. Send them straight on.`;
  const isApp = (id: string) => byId.get(id)?.kind === "service" && roles[id] !== "db" && !outside.has(id);
  const used = new Set([...passed.values()].flatMap((s) => [...s]));
  for (const n of design.nodes) if (used.has(n.id) && isDb(n.id) && targetsOf(n).some((t) => byId.has(t))) out.push(databaseCalls(name(n.id)));
  for (const r of p.requests) if (!r.files && !alwaysReaches(design, r.id, r.op, isApp)) out.push(skipsApp(r.label.toLowerCase()));
  if (p.ai) {
    // An answer needs both the shop's documents and an LLM, and the user is waiting for it.
    for (const r of p.requests) {
      const what = r.label.toLowerCase();
      for (const [kind, need] of [["vectorDb", "search the documents: connect the app server to a Vector database"], ["llm", "reach an LLM API, so nothing writes their answer"]] as const) {
        const is = (id: string) => byId.get(id)?.kind === kind;
        if (!alwaysReaches(design, r.id, r.op, is)) out.push(`Some ${what} never ${need}.`);
        else if (!alwaysReaches(design, r.id, r.op, is, true) && !out.includes(noAnswer(r))) out.push(noAnswer(r));
      }
    }
    return out;
  }
  if (p.files) out.push(...filesProblems(cd, p, passed));
  const regionOf = (r: RequestType) => p.regions?.[r.id] ?? "";
  /** The databases each region writes to, and reads from. One nameless region when the problem has none. */
  const writeDbs = new Map<string, Set<string>>();
  const readDbs = new Map<string, Set<string>>();
  for (const r of p.requests) {
    if (r.files) {
      const isStore = (id: string) => byId.get(id)?.kind === "fileStore";
      if (!alwaysReaches(design, r.id, "file", isStore)) out.push(`Some ${r.label.toLowerCase()} never reach file storage, which has the files.`);
      else if (!alwaysReaches(design, r.id, "file", isStore, true)) out.push(noAnswer(r));
      continue;
    }
    const ends = [...passed.get(r.id)!].filter((id) => !nextFor(design, byId.get(id)!, r.op).some((t) => byId.has(t)));
    const bad = ends.filter((id) => !isDb(id) && !outside.has(id));
    const what = r.label.toLowerCase();
    if (bad.length) out.push(`Some ${what} end at ${names(bad)}, not at a database: every path must reach one.`);
    else if (!alwaysReaches(design, r.id, r.op, isDb)) out.push(`Some ${what} never reach a database, but every one must.`);
    else if ((r.op === "read" || p.waitForSave?.includes(r.id)) && !alwaysReaches(design, r.id, r.op, isDb, true)) out.push(noAnswer(r));
    const dbs = r.op === "write" ? writeDbs : readDbs;
    dbs.set(regionOf(r), new Set([...(dbs.get(regionOf(r)) ?? []), ...ends.filter(isDb)]));
  }
  for (const [region, written] of p.regions ? writeDbs : []) {
    if (written.size > 1) out.push(`${region} locations are saved in ${names([...written])}, so each has only some of the drivers. Send all of ${region}'s locations to one database.`);
    const elsewhere = [...(readDbs.get(region) ?? [])].filter((id) => !written.has(id));
    if (written.size && elsewhere.length) out.push(`Some ${region} searches read ${names(elsewhere)}, but ${region}'s drivers are saved in ${names([...written])}. Search where the locations are saved.`);
  }
  const primaries = new Set([...writeDbs.values()].flatMap((s) => [...s]));
  if (!p.regions && primaries.size > 1)
    out.push(`Writes reach ${names([...primaries])}. Send every write to one database, the primary: spreading writes over several needs sharding, which this simulator doesn't model. Extra databases can serve reads.`);
  /** Blocks of this kind, on some request's way, with the outside service somewhere behind them. */
  const before = (kind: DesignNode["kind"], id: string) => {
    const hits = p.requests.flatMap((r) => [...passed.get(r.id)!].filter((x) => byId.get(x)?.kind === kind && pathOf(design, x, r.op).has(id)));
    return [...new Set(hits)];
  };
  for (const id of p.freshOnly ?? []) {
    const caches = before("cache", id);
    if (caches.length) out.push(`${names(caches)} sits in front of ${name(id)}, whose answers change by the second: shoppers would see stale ones. Read it fresh.`);
  }
  for (const id of p.waitFor ?? []) {
    const queues = before("queue", id);
    if (queues.length) out.push(`${names(queues)} sits in front of ${name(id)}, but users must hear its answer before they're told anything. Call it directly.`);
  }
  for (const [rid, targets] of Object.entries(p.mustReach ?? {})) {
    const r = p.requests.find((x) => x.id === rid);
    if (!r) continue;
    for (const t of targets) {
      const isT = (id: string) => id === t;
      if (!alwaysReaches(design, r.id, r.op, isT)) out.push(`Some ${r.label.toLowerCase()} never reach ${name(t)}, but every one must.`);
      else if (r.op === "read" && !alwaysReaches(design, r.id, r.op, isT, true) && !out.includes(noAnswer(r))) out.push(noAnswer(r));
    }
  }
  if (p.writesClearCache) {
    // A cache that serves reads keeps its old copy unless every write passes through it.
    for (const r of p.requests.filter((x) => x.op === "write")) {
      const readCaches = [...new Set(p.requests.filter((x) => x.op === "read" && regionOf(x) === regionOf(r)).flatMap((x) => [...passed.get(x.id)!].filter((id) => byId.get(id)?.kind === "cache")))];
      const never = readCaches.filter((id) => !passed.get(r.id)!.has(id));
      const some = readCaches.filter((id) => !never.includes(id) && !alwaysReaches(design, r.id, r.op, (x) => x === id));
      if (never.length) out.push(`${r.label} don't pass through ${names(never)}, so it keeps serving old copies: send them through every cache that serves reads.`);
      if (some.length) out.push(`Only some ${r.label.toLowerCase()} pass through ${names(some)}, so old copies stay behind: each one must go through every cache that serves reads.`);
    }
  }
  return out;
}

/** For a problem about files: copies that stay old too long, pages kept for someone else, and parts an answer can't do without. */
function filesProblems(cd: CanvasDesign, p: Problem, passed: Map<string, Set<string>>): string[] {
  const { design } = cd;
  const f = p.files!;
  const out = new Set<string>();
  for (const r of p.requests)
    for (const id of passed.get(r.id)!) {
      const n = design.nodes.find((x) => x.id === id)!;
      const name = n.label ?? id;
      const what = r.label.toLowerCase();
      if (r.files && n.kind === "cdn" && n.keepMs > f.maxKeepMs) out.add(`${name} keeps copies for ${keepLabel(n.keepMs)}, so a changed ${f.what} could look old for that long. It must show within ${keepLabel(f.maxKeepMs)}.`);
      if (r.files && n.kind === "cache") out.add(`${name} keeps its copies until it needs the room, so a changed ${f.what} could stay old. A CDN lets each copy go after a set time.`);
      if (!r.files && n.kind === "cdn") out.add(`${what[0].toUpperCase()}${what.slice(1)} pass through ${name}, but each page is made for one person, so a copy would show it to someone else.`);
      if (n.kind !== "service") continue;
      for (const c of n.calls ?? []) {
        if (!c.fallback || f.optional.includes(c.to)) continue;
        out.add(`${name} answers without ${design.nodes.find((x) => x.id === c.to)?.label ?? c.to} when that call fails, but the answer can't do without it.`);
      }
    }
  return [...out];
}

// ---------------------------------------------------------------------------
// One scenario on the learner's design.

/** About how many requests a second reach each block, if every load balancer shares evenly. Blocks no request passes through are left out. */
function shares(design: Design, p: Problem): Map<string, number> {
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const out = new Map<string, number>();
  for (const r of p.requests) {
    // Every block after all those that send to it, so its own total is known before it is passed on.
    const order: string[] = [];
    const seen = new Set<string>();
    const next = (id: string) => nextFor(design, byId.get(id)!, opOf(r)).filter((t) => byId.has(t));
    const visit = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      next(id).forEach(visit);
      order.unshift(id);
    };
    if (byId.has(r.id)) visit(r.id);
    const rps = new Map([[r.id, r.rps]]);
    for (const id of order) {
      const mine = rps.get(id) ?? 0;
      const to = next(id);
      for (const t of to) rps.set(t, (rps.get(t) ?? 0) + (byId.get(id)!.kind === "loadBalancer" ? mine / to.length : mine));
      out.set(id, (out.get(id) ?? 0) + mine);
    }
  }
  return out;
}

/**
 * The learner's blocks with this role that requests really pass through: "one"
 * picks the busiest, the first by name when several are as busy. A spare
 * block, or one given only a sliver of the traffic, can't take the failure
 * instead.
 */
function targets(cd: CanvasDesign, p: Problem, f: ScenarioFault): string[] {
  if (f.target === "outside") return f.node && cd.design.nodes.some((n) => n.id === f.node) ? [f.node] : [];
  const roles = cd.roles ?? {};
  const load = shares(cd.design, p);
  const busy = (id: string) => Math.round(load.get(id)! * 1000);
  const ids = cd.design.nodes
    .filter((n) => load.has(n.id) && (f.target === "cache" ? n.kind === "cache" : f.target === "largeModel" ? n.kind === "llm" && n.model === "large" : n.kind === "service" && (roles[n.id] ?? "app") === f.target))
    .sort((a, b) => busy(b.id) - busy(a.id) || (a.label ?? a.id).localeCompare(b.label ?? b.id, undefined, { numeric: true }))
    .map((n) => n.id);
  return f.which === "one" ? ids.slice(0, 1) : ids;
}

export function scenarioFor(cd: CanvasDesign, p: Problem, sc: ProblemScenario, seed: number): { design: Design; scenario: Scenario } {
  const nodes = cd.design.nodes.map((n): DesignNode => {
    const t = n.kind === "client" ? sc.traffic?.[n.id] : undefined;
    return t && n.kind === "client" ? { ...n, ...(t.rps !== undefined ? { rps: t.rps } : {}), ...(t.steps ? { steps: t.steps } : {}) } : n;
  });
  const faults: Fault[] = (sc.faults ?? []).flatMap((f) => targets(cd, p, f).map((node) => ({ node, kind: f.kind, atMs: f.atMs, untilMs: f.untilMs, ...(f.factor ? { factor: f.factor } : {}) })));
  return { design: { nodes }, scenario: { durationMs: RUN_MS, seed, warmupMs: WARMUP_MS, bucketMs: 1000, faults } };
}

export interface RequestStats {
  sent: number;
  /** Share that failed. */
  failed: number;
  p99: number;
  /** Average time of the ones that succeeded. */
  mean: number;
  /** Share answered in full, with no part left out. */
  whole: number;
}

export interface ScenarioResult {
  /** Problems with usage in the budget: the month's bill that was checked. */
  cost?: DesignCost;
  scenario: ProblemScenario;
  passed: boolean;
  checks: GoalCheck[];
  /** Medians over the seeds. */
  failed: number;
  byRequest: Record<string, RequestStats>;
  /** Medians over the seeds, summed over the design's queues: messages given up on, and messages still waiting in the last second. */
  queue: { lost: number; waitingAtEnd: number };
  /** Medians over the seeds: share of requests each outside service had handled by the end, by its id. */
  delivered: Record<string, number>;
  /** The first seed in full, for the canvas's block stats and the bottleneck. */
  summary: CanvasSummary;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

function requestStats(r: SimResult, id: string): RequestStats {
  const c = r.clients[id];
  if (!c) return { sent: 0, failed: 0, p99: 0, mean: 0, whole: 0 };
  const failed = c.failed.timeout + c.failed.error + c.failed.rejected;
  return { sent: c.sent, failed: c.sent ? failed / c.sent : 0, p99: c.ok ? c.latency.p99 : 0, mean: c.ok ? c.latency.mean : 0, whole: c.sent ? (c.ok - (c.partial ?? 0)) / c.sent : 0 };
}

/** The share of the requests that must reach this outside service which it had handled when the run ended. */
function deliveredShare(r: SimResult, p: Problem, id: string): number {
  const from = p.requests.filter((x) => p.mustReach?.[x.id]?.includes(id));
  const sent = from.reduce((a, x) => a + (r.nodes[x.id]?.totals.arrivals ?? 0), 0);
  return sent ? Math.min(1, (r.nodes[id]?.totals.completed ?? 0) / sent) : 0;
}

/** For a problem that doesn't ask for a queue, when the design has one: what goes in must still get done. */
const ANY_QUEUE: NonNullable<Goals["queue"]> = { what: "Queued requests", maxLost: 0, maxWaitingAtEnd: 50 };

export function checkScenario(p: Problem, sc: ProblemScenario, failed: number, byRequest: Record<string, RequestStats>, queue = { lost: 0, waitingAtEnd: 0 }, hasQueue = false, ai?: { largeShare: number; cost: DesignCost }, delivered: Record<string, number> = {}): GoalCheck[] {
  const g: Goals = { ...p.goals, ...sc.goals, p99Ms: { ...p.goals.p99Ms, ...sc.goals?.p99Ms }, ...(p.goals.queue ? { queue: { ...p.goals.queue, ...sc.goals?.queue } } : {}) };
  const checks: GoalCheck[] = p.requests
    .filter((r) => g.p99Ms[r.id] !== undefined)
    .map((r) => {
      const s = byRequest[r.id];
      const limit = g.p99Ms[r.id];
      return { label: `${r.label} p99`, ok: s.p99 > 0 && s.p99 < limit, actual: s.p99 > 0 ? ms(s.p99) : "nothing succeeded", target: `under ${ms(limit)}` };
    });
  for (const r of p.requests) {
    const limit = g.meanMs?.[r.id];
    const mean = byRequest[r.id]?.mean ?? 0;
    if (limit !== undefined) checks.push({ label: p.ai ? "Average full answer" : `${r.label} average`, ok: mean > 0 && mean < limit, actual: mean > 0 ? ms(mean) : "nothing succeeded", target: `under ${ms(limit)}` });
  }
  if (g.minLargeShare !== undefined && ai) checks.push({ label: "LLM calls on the large model", ok: ai.largeShare >= g.minLargeShare, actual: pct(ai.largeShare, 0), target: `at least ${pct(g.minLargeShare, 0)}` });
  if (g.maxRunCost !== undefined && ai) checks.push({ label: "Monthly cost, with usage", ok: ai.cost.total <= g.maxRunCost, actual: usd(ai.cost.total), target: `at most ${usd(g.maxRunCost)}` });
  for (const r of p.requests) {
    const share = g.minWhole?.[r.id];
    if (share !== undefined) checks.unshift({ label: `${r.label} answered in full`, ok: byRequest[r.id].whole >= share, actual: pct(byRequest[r.id].whole), target: `at least ${pct(share, 0)}` });
  }
  for (const r of [...p.requests].reverse()) {
    const share = g.minAnswered?.[r.id];
    if (share !== undefined) checks.unshift({ label: `${r.label} answered`, ok: 1 - byRequest[r.id].failed >= share, actual: pct(1 - byRequest[r.id].failed), target: `at least ${pct(share, 0)}` });
  }
  if (g.minAnswered) {
    // Each request type has its own check.
  } else if (p.ai) checks.unshift({ label: `${p.requests[0].label} answered`, ok: failed <= g.maxFailed, actual: pct(1 - failed), target: `at least ${pct(1 - g.maxFailed, 0)}` });
  else checks.push({ label: "Failed requests", ok: failed <= g.maxFailed, actual: pct(failed), target: `at most ${pct(g.maxFailed, g.maxFailed < 0.01 ? 1 : 0)}` });
  for (const o of p.outside ?? []) {
    const share = g.minDelivered?.[o.id];
    if (share !== undefined) checks.push({ label: `${o.label} told by the end`, ok: (delivered[o.id] ?? 0) >= share, actual: pct(delivered[o.id] ?? 0), target: `at least ${pct(share, 0)}` });
  }
  const q = g.queue ?? (hasQueue ? ANY_QUEUE : undefined);
  if (q) {
    checks.push({ label: `${q.what} lost`, ok: queue.lost <= q.maxLost, actual: Math.round(queue.lost).toLocaleString(), target: q.maxLost ? `at most ${q.maxLost.toLocaleString()}` : "none" });
    checks.push({ label: `${q.what} waiting at the end`, ok: queue.waitingAtEnd <= q.maxWaitingAtEnd, actual: Math.round(queue.waitingAtEnd).toLocaleString(), target: `at most ${q.maxWaitingAtEnd.toLocaleString()}` });
  }
  return checks;
}

/** Requests a second this scenario plans for on average, steps included. */
function plannedRps(nodes: DesignNode[]): number {
  let area = 0;
  for (const n of nodes) {
    if (n.kind !== "client") continue;
    let rate = n.rps;
    let from = 0;
    for (const s of [...(n.steps ?? []), { atMs: RUN_MS, rps: 0 }]) {
      area += rate * (s.atMs - from);
      from = s.atMs;
      rate = s.rps;
    }
  }
  return area / RUN_MS;
}

/**
 * How any LLM calls split between the models, and what a month costs: over all
 * the seeds together, at the planned traffic, so that a bill doesn't swing with
 * how many people happened to arrive in one short run.
 */
function monthOf(cd: CanvasDesign, outside: Set<string>, planned: number, runs: CanvasSummary[]): { largeShare: number; cost: DesignCost } {
  const clients = cd.design.nodes.filter((n) => n.kind === "client");
  const total = (f: (s: CanvasSummary) => number) => runs.reduce((a, s) => a + f(s), 0);
  const scale = planned / Math.max(1e-9, total((s) => clients.reduce((a, c) => a + (s.blocks[c.id]?.rps ?? 0), 0)));
  const usage: Record<string, Usage> = Object.fromEntries(
    cd.design.nodes.map((n) => [n.id, { rps: total((s) => s.blocks[n.id]?.rps ?? 0) * scale, llm: { callsPerSec: total((s) => s.blocks[n.id]?.llm?.callsPerSec ?? 0) * scale, inputPerSec: total((s) => s.blocks[n.id]?.llm?.inputPerSec ?? 0) * scale }, sentKb: total((s) => s.blocks[n.id]?.sentKb ?? 0) * scale, files: { read: total((s) => s.blocks[n.id]?.files?.read ?? 0) * scale, written: total((s) => s.blocks[n.id]?.files?.written ?? 0) * scale } }]),
  );
  const calls = (large: boolean) => cd.design.nodes.reduce((a, n) => a + (n.kind === "llm" && (!large || n.model === "large") ? usage[n.id].llm!.callsPerSec : 0), 0);
  return { largeShare: calls(false) ? calls(true) / calls(false) : 0, cost: designCost({ nodes: cd.design.nodes.filter((n) => !outside.has(n.id)) }, cd.roles, usage) };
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
    const { design, scenario } = scenarioFor(cd, p, sc, seed);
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
    byRequest[r.id] = { sent: median(per.map((x) => x.sent)), failed: median(per.map((x) => x.failed)), mean: median(per.map((x) => x.mean)), whole: median(per.map((x) => x.whole)), p99: Number.isFinite(p99) ? p99 : 0 };
  }
  const queues = (r: SimResult) => Object.values(r.nodes).filter((n) => n.kind === "queue");
  const queue = {
    lost: median(results.map((r) => queues(r).reduce((a, n) => a + n.totals.deadLettered, 0))),
    waitingAtEnd: median(results.map((r) => queues(r).reduce((a, n) => a + (n.series.queue[n.series.queue.length - 1] ?? 0), 0))),
  };
  const delivered = Object.fromEntries((p.outside ?? []).map((o) => [o.id, median(results.map((r) => deliveredShare(r, p, o.id)))]));
  const ai = p.goals.maxRunCost !== undefined && monthOf(cd, outsideIds(p), plannedRps(scenarioFor(cd, p, sc, 1).design.nodes), results.map(summariseCanvas));
  const checks = checkScenario(p, sc, failed, byRequest, queue, cd.design.nodes.some((n) => n.kind === "queue"), ai || undefined, delivered);
  const summary = summariseCanvas(results[0]);
  return { scenario: sc, passed: checks.every((c) => c.ok), checks, failed, byRequest, queue, delivered, summary: { ...summary, errorRate: failed }, ...(ai ? { cost: ai.cost } : {}) };
}

export interface Submission {
  /** "samples" runs only the visible scenarios and is never Accepted. */
  kind: "samples" | "submit";
  scenarios: ScenarioResult[];
  structure: string[];
  /** Dollars a month before usage. */
  monthly: number;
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
  const monthly = problemCost(fixed, p).fixed;
  const withinBudget = p.budget.monthly === undefined || monthly <= p.budget.monthly;
  const accepted = kind === "submit" && !structure.length && withinBudget && scenarios.every((s) => s.passed);
  return { kind, scenarios, structure, monthly, withinBudget, accepted };
}
