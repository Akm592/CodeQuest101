// The guided builder's challenges, played on the canvas.
//
// A challenge's start (a PlaygroundConfig) becomes a canvas design through the
// same toDesign the guided builder runs, so both builders simulate the same
// system and the challenge tests hold for both. What describes the problem is
// locked, the way the guided builder locks its knobs:
//
//   - the Users block: its traffic, writes and patience can't change, it can't
//     be deleted, and no second Users block can be added;
//   - the challenge's failures: the block that crashes or slows can't be
//     deleted, and no failures can be added or removed;
//   - every server's own work per request (appMs and dbMs are always locked),
//     and new servers start with the challenge's numbers;
//   - per challenge, as in the guided builder: no extra app servers
//     ("servers"), and the app servers' or database's workers.
//
// Grading is the guided builder's: the same goals and seeds, the median run.

import { CHALLENGE_SEEDS, type Challenge } from "../playground/challenges";
import { appId, FAULT_FROM, FAULT_UNTIL, HEALTH_CHECK_MS, replicaId, SLOW_DB_FACTOR, toDesign, type PlaygroundConfig } from "../playground/config";
import { designCost } from "../cost";
import { costCheck, ms, pct, type GoalCheck } from "../playground/evaluate";
import type { DesignNode } from "../engine/types";
import { autoLayout, machineCount, makeNode, mergeReadWrite, type BlockFault, type CanvasDesign, type Preset } from "./model";
import type { CanvasSummary } from "./run";

export { CHALLENGE_SEEDS };

/** The challenge's starting design as a canvas, with its failures and the role of each server. */
export function challengeCanvas(c: PlaygroundConfig): CanvasDesign {
  const design = mergeReadWrite(toDesign(c));
  const faults: Record<string, BlockFault> = {};
  if (c.faults.crashApp) faults[appId(0)] = "crash";
  if (c.faults.slowDb) faults.primary = "slow";
  const roles: Record<string, "app" | "db"> = {};
  for (let i = 0; i < c.app.servers; i++) roles[appId(i)] = "app";
  roles.primary = "db";
  for (let i = 0; i < c.db.replicas; i++) roles[replicaId(i)] = "db";
  return { design, positions: autoLayout(design), faults, roles };
}

/** What the learner may not change in a challenge or a design problem. */
export interface CanvasLocks {
  /** What sets the rules, for messages: "this challenge" or "this problem". */
  by: "challenge" | "problem";
  /** Blocks that can't be deleted: the users, and any block the challenge breaks. */
  undeletable: Set<string>;
  /** The users blocks: their traffic, writes and patience are the problem. */
  users: Set<string>;
  /** Failures are part of the problem: none can be added or removed. */
  faults: true;
  /** A server's own work per request. */
  serviceMs: true;
  appWorkers: boolean;
  dbWorkers: boolean;
  /** Problems fix what one cache machine holds, as they fix a server's speed. */
  cacheSize?: number;
  /** Palette blocks that can't be added here. */
  noAdd: Set<Preset>;
  /** Blocks run by someone else (a problem's outside services): every setting is fixed. */
  fixed?: Set<string>;
}

export function canvasLocks(ch: Challenge): CanvasLocks {
  const start = challengeCanvas(ch.start);
  const l = new Set(ch.locked);
  const noAdd = new Set<Preset>(["users"]);
  if (l.has("servers")) noAdd.add("appServer");
  return {
    by: "challenge",
    undeletable: new Set(["users", ...Object.keys(start.faults)]),
    users: new Set(["users"]),
    faults: true,
    serviceMs: true,
    appWorkers: l.has("workers"),
    dbWorkers: l.has("dbWorkers"),
    noAdd,
  };
}

/** A new block in a challenge: servers start with the challenge's own numbers, so speed stays part of the problem. */
export function makeChallengeNode(preset: Preset, cd: CanvasDesign, ch: Challenge): { node: DesignNode; role?: "app" | "db" } {
  const node = makeNode(preset, cd.design);
  if (node.kind !== "service") return { node };
  const role = preset === "database" ? "db" : "app";
  const spec = role === "app" ? ch.start.app : ch.start.db;
  return { node: { ...node, workers: spec.workers, service: { ...node.service, meanMs: spec.ms } }, role };
}

/**
 * Hold the locked parts of a challenge design at their starting values. The
 * canvas disables those controls; this makes sure that whatever else happens
 * (a share link, an undo across a challenge switch), a graded run is the
 * challenge's problem.
 */
export function enforceCanvasLocks(cd: CanvasDesign, ch: Challenge): CanvasDesign {
  const start = challengeCanvas(ch.start);
  const locks = canvasLocks(ch);
  const startUsers = start.design.nodes.find((n) => n.id === "users");
  const roles = cd.roles ?? {};
  const nodes = cd.design.nodes.map((n): DesignNode => {
    if (n.kind === "client" && locks.users.has(n.id) && startUsers?.kind === "client") {
      const call = { ...n.call, timeoutMs: startUsers.call.timeoutMs };
      return { ...n, rps: startUsers.rps, writeShare: startUsers.writeShare, ...(startUsers.steps ? { steps: startUsers.steps } : {}), call };
    }
    if (n.kind === "service") {
      const role = roles[n.id] ?? "app";
      const spec = role === "app" ? ch.start.app : ch.start.db;
      const lockWorkers = role === "app" ? locks.appWorkers : locks.dbWorkers;
      return { ...n, service: { ...n.service, meanMs: spec.ms }, ...(lockWorkers ? { workers: spec.workers } : {}) };
    }
    return n;
  });
  const ids = new Set(nodes.map((n) => n.id));
  const faults: Record<string, BlockFault> = {};
  for (const [id, f] of Object.entries(start.faults)) if (ids.has(id)) faults[id] = f;
  return { ...cd, design: { nodes }, faults };
}

/** Why a design can't be graded for this challenge: a block the problem depends on is gone. */
export function missingForChallenge(cd: CanvasDesign, ch: Challenge): string[] {
  const ids = new Set(cd.design.nodes.map((n) => n.id));
  const start = challengeCanvas(ch.start);
  const label = (id: string) => start.design.nodes.find((n) => n.id === id)?.label ?? id;
  return [...canvasLocks(ch).undeletable].filter((id) => !ids.has(id)).map((id) => `This challenge needs ${label(id)}. Press Reset challenge to bring it back.`);
}

/** The guided builder's goals, checked against a canvas run. */
export function checkCanvasGoals(s: CanvasSummary, cd: CanvasDesign, g: Challenge["goals"]): { passed: boolean; checks: GoalCheck[] } {
  const checks: GoalCheck[] = [];
  if (g.p99Ms !== undefined) checks.push({ label: "p99 latency", ok: s.p99 > 0 && s.p99 < g.p99Ms, actual: s.p99 > 0 ? ms(s.p99) : "nothing succeeded", target: `under ${ms(g.p99Ms)}` });
  if (g.maxErrorRate !== undefined) checks.push({ label: "Failed requests", ok: s.errorRate <= g.maxErrorRate, actual: pct(s.errorRate), target: `at most ${pct(g.maxErrorRate, g.maxErrorRate < 0.01 ? 1 : 0)}` });
  if (g.maxServers !== undefined) {
    const m = machineCount(cd.design);
    checks.push({ label: "Machines", ok: m <= g.maxServers, actual: String(m), target: `at most ${g.maxServers}` });
  }
  if (g.maxMonthly !== undefined) checks.push(costCheck(designCost(cd.design, cd.roles).fixed, g.maxMonthly));
  return { passed: checks.every((k) => k.ok), checks };
}

/** The block that limited the design most: the busiest server, if it was near its limit. */
export function bottleneckOf(cd: CanvasDesign, s: CanvasSummary): string | null {
  const busy = cd.design.nodes
    .filter((n) => n.kind === "service" || n.kind === "queue")
    .map((n) => ({ id: n.id, util: s.blocks[n.id]?.util ?? 0, queue: s.blocks[n.id]?.maxQueue ?? 0 }))
    .filter((b) => b.util >= 0.85 || b.queue > 100)
    .sort((a, b) => b.util - a.util || b.queue - a.queue);
  return busy[0]?.id ?? null;
}

/**
 * What limited the design, most important first, in plain words: the guided
 * builder's diagnosis, for a design of any shape. Blocks are named by their
 * labels, since the learner chose them.
 */
export function diagnoseCanvas(cd: CanvasDesign, s: CanvasSummary): string[] {
  const out: string[] = [];
  const name = (id: string) => cd.design.nodes.find((n) => n.id === id)?.label || id;
  const users = cd.design.nodes.find((n) => n.kind === "client");
  const timeout = users?.kind === "client" ? users.call.timeoutMs : undefined;

  if (s.errorRate > 0.005) {
    const parts = [
      s.timeouts && `${s.timeouts.toLocaleString()} timed out${timeout !== undefined ? ` (users gave up after ${ms(timeout)})` : ""}`,
      s.errors && `${s.errors.toLocaleString()} got an error`,
      s.rejected && `${s.rejected.toLocaleString()} were turned away`,
    ].filter(Boolean);
    out.push(`${pct(s.errorRate)} of requests failed${parts.length ? `: ${parts.join(", ")}` : ""}.`);
  }

  const services = cd.design.nodes.filter((n) => n.kind === "service");
  const busy = services
    .map((n) => ({ n, util: s.blocks[n.id]?.util ?? 0, queue: s.blocks[n.id]?.maxQueue ?? 0 }))
    .filter((b) => b.util >= 0.85 || b.queue > 100)
    .sort((a, b) => b.util - a.util);
  for (const b of busy.slice(0, 3)) {
    const what = s.errorRate > 0.005 || b.queue > 100 ? "the bottleneck" : "close to the limit";
    const waitingOn = (b.n.kind === "service" ? b.n.calls ?? [] : [])
      .map((c) => c.to)
      .filter((to) => (s.blocks[to]?.util ?? 0) > 0.6);
    const holding = waitingOn.length ? ` Part of that is waiting on ${name(waitingOn[0])}: a server holds its worker until the block it calls answers.` : "";
    out.push(`${name(b.n.id)} is ${what}: ${Math.round(b.util * 100)}% busy, with up to ${Math.round(b.queue).toLocaleString()} requests waiting.${holding}`);
  }
  if (busy.length > 3) out.push(`${busy.length - 3} more ${busy.length - 3 === 1 ? "server is" : "servers are"} near the limit too.`);

  for (const [id, f] of Object.entries(cd.faults)) {
    if (f === "crash" && (s.blocks[id]?.failed ?? 0) > 0) out.push(`${name(id)} crashed at ${FAULT_FROM / 1000} s. Requests sent to it failed until a load balancer's health check noticed (${HEALTH_CHECK_MS / 1000} s), unless they were retried on another server.`);
    if (f === "slow") out.push(`${name(id)} ran ${SLOW_DB_FACTOR}× slower from ${FAULT_FROM / 1000} s to ${FAULT_UNTIL / 1000} s.`);
  }
  if (s.retryShare > 0.1) out.push(`Retries added ${Math.round(s.retryShare * 100)}% extra requests on top of the users' own, at the moment the system was already struggling.`);
  for (const n of cd.design.nodes) {
    const hit = s.blocks[n.id]?.hitRate;
    if (n.kind === "cache" && hit != null && hit < 0.5) out.push(`${name(n.id)} answers only ${Math.round(hit * 100)}% of reads; a bigger cache keeps more of the popular keys.`);
  }
  if (!out.length) {
    const top = services.map((n) => ({ n, util: s.blocks[n.id]?.util ?? 0 })).sort((a, b) => b.util - a.util)[0];
    out.push(top ? `Nothing is near its limit. The busiest block is ${name(top.n.id)} at ${Math.round(top.util * 100)}%.` : "Nothing is near its limit.");
  }
  return out;
}
