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
// The two challenges of its own (canvasChallenges.ts) start from a drawn design
// instead, and are the only ones that offer the blocks that scale by themselves
// or turn requests away: the others were set, and budgeted, without them.
//
// Grading is the guided builder's: the same goals and seeds, the median run.

import { CHALLENGE_SEEDS, lessonFor } from "../playground/challenges";
import { appId, FAULT_FROM, FAULT_UNTIL, HEALTH_CHECK_MS, replicaId, RUN_MS, SLOW_DB_FACTOR, toDesign, type PlaygroundConfig } from "../playground/config";
import { designCost, sizedAs, usd } from "../cost";
import { costCheck, ms, pct, type GoalCheck } from "../playground/evaluate";
import { CDN_MS, FILE_MS, leadsTo, llmRate, targetsOf, type DesignNode, type ServiceNode } from "../engine/types";
import type { AnyChallenge, CanvasGoals } from "./canvasChallenges";
import { AI_PRESETS, alwaysReaches, autoLayout, databaseCalls, DELIVERY_PRESETS, hasFiles, keepLabel, machineCount, makeNode, mergeReadWrite, pathOf, SCALING_PRESETS, skipsApp, unreachable, validateCanvas, withoutAi, withoutDelivery, withoutScaling, type BlockFault, type CanvasDesign, type Preset } from "./model";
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

/** A challenge's starting design, wherever it comes from. */
export const startOf = (ch: AnyChallenge): CanvasDesign => ("design" in ch ? ch.design.start : challengeCanvas(ch.start));
export const solutionOf = (ch: AnyChallenge): CanvasDesign => ("design" in ch ? ch.design.solution : challengeCanvas(ch.solution));
const specOf = (ch: AnyChallenge, role: "app" | "db") => ("design" in ch ? ch.specs[role] : ch.start[role]);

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
  /** How long a group's new servers take to start is part of the problem. */
  startMs?: boolean;
  /** Problems fix what one cache machine holds, as they fix a server's speed. */
  cacheSize?: number;
  /** The LLM plan's limits, prompt sizes, calls for each request and the documents are part of the problem. The model is not. */
  ai?: true;
  /** What is stored, and how big each file is, are part of the problem. */
  files?: true;
  /** Palette blocks that can't be added here. */
  noAdd: Set<Preset>;
  /** Blocks run by someone else (a problem's outside services): every setting is fixed. */
  fixed?: Set<string>;
}

export function canvasLocks(ch: AnyChallenge): CanvasLocks {
  const start = startOf(ch);
  const users = start.design.nodes.filter((n) => n.kind === "client").map((n) => n.id);
  const l = new Set(ch.locked);
  const noAdd = new Set<Preset>(["users", ...AI_PRESETS, ...DELIVERY_PRESETS, ...("design" in ch ? ch.noAdd : SCALING_PRESETS)]);
  if (l.has("servers")) noAdd.add("appServer");
  return {
    by: "challenge",
    undeletable: new Set([...users, ...("design" in ch ? ["primary"] : []), ...Object.keys(start.faults)]),
    users: new Set(users),
    faults: true,
    serviceMs: true,
    appWorkers: l.has("workers"),
    dbWorkers: l.has("dbWorkers"),
    ...("design" in ch && ch.startMs !== undefined ? { startMs: true } : {}),
    noAdd,
  };
}

const withStart = (n: ServiceNode, ch: AnyChallenge): ServiceNode => (n.scale && "design" in ch && ch.startMs !== undefined ? { ...n, scale: { ...n.scale, startMs: ch.startMs } } : n);

/** A new block in a challenge: servers start with the challenge's own numbers, so speed stays part of the problem. */
export function makeChallengeNode(preset: Preset, cd: CanvasDesign, ch: AnyChallenge): { node: DesignNode; role?: "app" | "db" } {
  const node = makeNode(preset, cd.design);
  if (node.kind !== "service") return { node };
  const role = preset === "database" ? "db" : "app";
  const spec = specOf(ch, role);
  // A function has no size: its limit is on calls, which is the learner's to set.
  return { node: { ...withStart(node, ch), workers: node.serverless ? node.workers : spec.workers, service: { ...node.service, meanMs: spec.ms } }, role };
}

/**
 * Hold the locked parts of a challenge design at their starting values. The
 * canvas disables those controls; this makes sure that whatever else happens
 * (a share link, an undo across a challenge switch), a graded run is the
 * challenge's problem.
 */
export function enforceCanvasLocks(design: CanvasDesign, ch: AnyChallenge): CanvasDesign {
  const cd = withoutDelivery(withoutAi("design" in ch ? design : withoutScaling(design)));
  const start = startOf(ch);
  const locks = canvasLocks(ch);
  const roles = cd.roles ?? {};
  const nodes = cd.design.nodes.map((n): DesignNode => {
    const startUsers = n.kind === "client" && locks.users.has(n.id) ? start.design.nodes.find((x) => x.id === n.id) : undefined;
    if (n.kind === "client" && startUsers?.kind === "client") {
      const { steps: _steps, ...rest } = n;
      const call = { ...n.call, timeoutMs: startUsers.call.timeoutMs };
      return { ...rest, rps: startUsers.rps, writeShare: startUsers.writeShare, ...(startUsers.steps ? { steps: startUsers.steps } : {}), call };
    }
    if (n.kind === "service") {
      const role = roles[n.id] ?? "app";
      const spec = specOf(ch, role);
      const lockWorkers = role === "app" ? locks.appWorkers : locks.dbWorkers;
      // The database is one server: it can't be turned into a group or a function.
      const { scale: _scale, serverless: _serverless, ...one } = n;
      return { ...(role === "db" ? one : withStart(n, ch)), service: { ...n.service, meanMs: spec.ms }, ...(lockWorkers ? { workers: spec.workers } : {}) };
    }
    return n;
  });
  const ids = new Set(nodes.map((n) => n.id));
  const faults: Record<string, BlockFault> = {};
  for (const [id, f] of Object.entries(start.faults)) if (ids.has(id)) faults[id] = f;
  return { ...cd, design: { nodes }, faults };
}

/** Why a design can't be graded for this challenge: a block the problem depends on is gone. */
export function missingForChallenge(cd: CanvasDesign, ch: AnyChallenge): string[] {
  const ids = new Set(cd.design.nodes.map((n) => n.id));
  const start = startOf(ch);
  const label = (id: string) => start.design.nodes.find((n) => n.id === id)?.label ?? id;
  const gone = [...canvasLocks(ch).undeletable].filter((id) => !ids.has(id)).map((id) => `This challenge needs ${label(id)}. Press Reset challenge to bring it back.`);
  if (gone.length) return gone;
  // Skipping the database, or answering from a queue before it has done the work, would dodge the problem.
  const byId = new Map(cd.design.nodes.map((n) => [n.id, n]));
  const ends = new Set<string>();
  const seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const next = targetsOf(byId.get(id)!).filter((t) => byId.has(t));
    if (!next.length) ends.add(id);
    next.forEach(walk);
  };
  for (const n of cd.design.nodes) if (n.kind === "client" && n.call.to) walk(n.id);
  const own = "design" in ch;
  const isDb = (id: string) => (own ? id === "primary" : byId.get(id)?.kind === "service" && sizedAs(byId.get(id)!, cd.roles) === "db");
  const short = [...ends].filter((id) => !isDb(id) && byId.get(id)!.kind === "service");
  if (short.length) return short.map((id) => `In this challenge every request must reach ${own ? label("primary") : "a database"}. Connect ${byId.get(id)!.label ?? id} to it.`);
  // The canvas's own checks say what a half-connected design still needs.
  if (validateCanvas(cd).length) return [];
  const out = new Set<string>();
  const writeDbs = new Set<string>();
  const nameOf = (id: string) => byId.get(id)!.label ?? id;
  const isDbServer = (id: string) => byId.get(id)?.kind === "service" && (isDb(id) || sizedAs(byId.get(id)!, cd.roles) === "db");
  const isApp = (id: string) => byId.get(id)?.kind === "service" && !isDbServer(id);
  // A database answers queries. Letting it make calls would let it stand in for the app servers.
  for (const id of seen) if (isDbServer(id) && targetsOf(byId.get(id)!).some((t) => byId.has(t))) out.add(databaseCalls(nameOf(id)));
  const skips = new Set<"read" | "write">();
  for (const n of cd.design.nodes) {
    if (n.kind !== "client") continue;
    for (const op of ["read", "write"] as const) {
      const share = n.writeShare ?? 0;
      if (op === "write" ? share <= 0 : share >= 1) continue;
      if (!alwaysReaches(cd.design, n.id, op, isApp)) skips.add(op);
      if (!alwaysReaches(cd.design, n.id, op, isDb)) out.add(`In this challenge every request must reach a database, but some ${op}s never do.`);
      else if ((op === "read" || own) && !alwaysReaches(cd.design, n.id, op, isDb, true)) out.add(`Some ${op}s wait in a queue, which answers before the work is done, so users would not get a real answer. Send them straight on.`);
      if (op === "write") for (const id of pathOf(cd.design, n.id, op)) if (isDb(id)) writeDbs.add(id);
    }
  }
  if (skips.size) out.add(skipsApp(skips.size > 1 ? "requests" : `${[...skips][0]}s`));
  // The load balancers requests meet before any app server. One behind the app servers can't send back to them.
  const front = new Set<string>();
  const enter = (id: string) => {
    const n = byId.get(id);
    if (!n || front.has(id) || isApp(id)) return;
    front.add(id);
    targetsOf(n).forEach(enter);
  };
  for (const n of cd.design.nodes) if (n.kind === "client") enter(n.id);
  // The block that fails must stay in the way of the traffic, or there is nothing to survive.
  for (const [id, f] of Object.entries(start.faults)) {
    if (f === "crash") {
      // Each of them that feeds app servers must send to it too, so it can't be left with a sliver of the traffic.
      const missing = cd.design.nodes.filter((n) => n.kind === "loadBalancer" && front.has(n.id) && n.to.some(isApp) && !n.to.includes(id));
      if (missing.length) out.add(`${nameOf(id)} crashes in this challenge, so it must stay in use. Connect ${missing.map((n) => nameOf(n.id)).join(" and ")} to it.`);
      else if (!seen.has(id)) out.add(`${nameOf(id)} crashes in this challenge, so it must stay in use. Send requests to it.`);
    } else if (![...writeDbs].includes(id)) out.add(`${nameOf(id)} slows down in this challenge, so it must stay in use. Send every write to it.`);
  }
  if (writeDbs.size > 1) out.add(`Writes reach ${[...writeDbs].map((id) => byId.get(id)!.label ?? id).join(" and ")}. Send every write to one database. Extra databases can serve reads.`);
  return [...out];
}

/** What to say after passing: a design that made its servers bigger instead of adding more did something else than the lesson describes. */
export function canvasLesson(cd: CanvasDesign, ch: AnyChallenge): string {
  const idle = new Set(unreachable(cd.design));
  return lessonFor(ch, cd.design.nodes.filter((n) => !idle.has(n.id) && sizedAs(n, cd.roles) === "app").length);
}

/** The guided builder's goals, checked against a canvas run. */
export function checkCanvasGoals(s: CanvasSummary, cd: CanvasDesign, g: CanvasGoals): { passed: boolean; checks: GoalCheck[] } {
  const checks: GoalCheck[] = [];
  for (const a of g.answered ?? []) {
    const c = a.users ? s.clients[a.users] : undefined;
    const share = c ? c.ok / Math.max(1, c.sent) : a.users ? 0 : 1 - s.errorRate - s.throttledRate;
    checks.push({ label: a.label ?? "Requests answered", ok: share >= a.share, actual: pct(share), target: `at least ${pct(a.share, 0)}` });
  }
  if (g.p99Ms !== undefined) checks.push({ label: "p99 latency", ok: s.p99 > 0 && s.p99 < g.p99Ms, actual: s.p99 > 0 ? ms(s.p99) : "nothing succeeded", target: `under ${ms(g.p99Ms)}` });
  if (g.maxErrorRate !== undefined) checks.push({ label: "Failed requests", ok: s.errorRate <= g.maxErrorRate, actual: pct(s.errorRate), target: `at most ${pct(g.maxErrorRate, g.maxErrorRate < 0.01 ? 1 : 0)}` });
  if (g.maxServers !== undefined) {
    const m = machineCount(cd.design);
    checks.push({ label: "Machines", ok: m <= g.maxServers, actual: String(m), target: `at most ${g.maxServers}` });
  }
  if (g.maxMonthly !== undefined) checks.push(costCheck(designCost(cd.design, cd.roles).fixed, g.maxMonthly));
  if (g.maxRunCost !== undefined) {
    const total = designCost(cd.design, cd.roles, s.blocks).total;
    checks.push({ label: "Monthly cost, with usage", ok: total <= g.maxRunCost, actual: usd(total), target: `at most ${usd(g.maxRunCost)}` });
  }
  return { passed: checks.every((k) => k.ok), checks };
}

/** The block that limited the design most: the busiest server, if it was near its limit. */
export function bottleneckOf(cd: CanvasDesign, s: CanvasSummary): string | null {
  // Refusing calls with nowhere else to send them stops a design however idle its servers are.
  const overLimit = (id: string) => (s.blocks[id]?.llm?.refused ?? 0) - (s.blocks[id]?.llm?.whileDown ?? 0);
  const full = s.errorRate > 0.005 && cd.design.nodes.find((n) => n.kind === "llm" && !n.call.to && overLimit(n.id) > 0);
  if (full) return full.id;
  const busy = cd.design.nodes
    .filter((n) => n.kind === "service" || n.kind === "queue")
    .map((n) => ({ id: n.id, util: s.blocks[n.id]?.util ?? 0, queue: s.blocks[n.id]?.maxQueue ?? 0 }))
    .filter((b) => b.util >= 0.85 || b.queue > 100)
    .sort((a, b) => b.util - a.util || b.queue - a.queue);
  return busy[0]?.id ?? null;
}

/** How files reached the users, and what circuit breakers did. */
function filesNotes(cd: CanvasDesign, s: CanvasSummary, name: (id: string) => string): string[] {
  const out: string[] = [];
  for (const n of cd.design.nodes) {
    const st = s.blocks[n.id];
    if (!st) continue;
    if (n.kind === "cdn" && st.hitRate != null) out.push(`${name(n.id)} answered ${pct(st.hitRate, 0)} of requests itself, in about ${CDN_MS} ms each. In return, a file that changes can show its old version for up to ${keepLabel(n.keepMs)}.`);
    if (n.kind === "service" && st.sentKb) out.push(`${name(n.id)} passed every file along itself, which keeps a worker busy for about ${Math.round(n.service.meanMs) + FILE_MS} ms each time. Send requests for files to a CDN in front of file storage, and they never touch the server.`);
    if (n.kind === "fileStore" && st.sentKb) out.push(`${name(n.id)} sent files straight to users, about ${FILE_MS} ms each. A CDN in front of it would answer most of them in about ${CDN_MS} ms.`);
    if (n.kind !== "service") continue;
    for (const c of n.calls ?? []) {
      const b = st.breakers?.[c.to];
      if (b?.opened) out.push(`The circuit breaker from ${name(n.id)} to ${name(c.to)} opened ${b.opened === 1 ? "once" : `${b.opened} times`} and stopped ${b.stopped.toLocaleString()} calls, so nobody waited for them.${c.fallback ? "" : " Each stopped call still failed its request: choose to answer without it, if the page can do without that part."}`);
      else if (!c.breaker && c.timeoutMs !== undefined && (st.timeouts ?? 0) > 20 && (s.blocks[c.to]?.maxQueue ?? 0) > 5) out.push(`${name(n.id)} waited ${ms(c.timeoutMs)} for ${name(c.to)} again and again, and each wait holds a worker. Click the line between them: a circuit breaker stops calling when too many calls fail.`);
    }
  }
  if (s.partialRate > 0) out.push(`${pct(s.partialRate)} of requests were answered with a part left out, instead of failing.`);
  return out;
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

  for (const n of cd.design.nodes) {
    const st = s.blocks[n.id];
    if (n.kind === "rateLimiter" && st?.throttled) out.push(`${name(n.id)} turned away ${pct(st.throttled / Math.max(1, st.rps * (RUN_MS / 1000)), 0)} of what reached it, quickly and on purpose, to stay at ${n.rps.toLocaleString()} requests a second.`);
    if (n.kind === "llm" && st?.llm?.refused) {
      const rate = llmRate(n);
      const byTokens = n.outputPerMin / n.answerTokens <= n.requestsPerMin;
      const limit = byTokens ? `${n.outputPerMin.toLocaleString()} output tokens a minute is only about ${rate.toFixed(1)} calls a second, at ${n.answerTokens.toLocaleString()} tokens an answer` : `${n.requestsPerMin.toLocaleString()} requests a minute is only about ${rate.toFixed(1)} calls a second`;
      const { refused, whileDown, served } = st.llm;
      const over = refused - whileDown;
      const share = (k: number) => pct(k / Math.max(1, refused + served));
      const why = [over && `${share(over)} because it was at its limit`, whileDown && `${share(whileDown)} because it was down`].filter(Boolean).join(" and ");
      out.push(`${name(n.id)} ${n.call.to ? `passed calls on to its backup, ${name(n.call.to)}` : "refused calls"}: ${why}.${over ? ` ${limit}.` : ""}${n.call.to ? "" : over ? " More app servers won't help: try a cache for repeat questions, or connect a second LLM API as its backup." : " Connect a second LLM API, on a different model, as its backup."}`);
    }
    if (n.kind === "service" && n.scale && st?.servers) {
      const { max, series } = st.servers;
      const mean = series.reduce((a, b) => a + b, 0) / series.length;
      const full = max >= n.scale.max && st.maxQueue > 100;
      out.push(
        max > n.scale.min
          ? `${name(n.id)} grew from ${n.scale.min} to ${max} servers and ran ${mean.toFixed(1)} on average.${full ? " It reached its most servers with requests still waiting: a higher limit would clear them sooner." : ""}`
          : `${name(n.id)} stayed at ${n.scale.min} ${n.scale.min === 1 ? "server" : "servers"}.`,
      );
    }
    if (n.kind === "service" && n.serverless && st) {
      if (st.coldStarts) out.push(`${name(n.id)} started ${st.coldStarts.toLocaleString()} new ${st.coldStarts === 1 ? "copy" : "copies"}; the call that starts one waits ${ms(n.serverless.coldMs)} more.`);
      if (st.turnedAway) out.push(`${name(n.id)} turned away ${st.turnedAway.toLocaleString()} calls: it was already running ${n.workers.toLocaleString()} at once, its limit.`);
    }
  }

  if (hasFiles(cd.design)) out.push(...filesNotes(cd, s, name));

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
    if (f === "crash" && (s.blocks[id]?.failed ?? 0) > 0) out.push(`${name(id)} ${cd.design.nodes.some((n) => n.id === id && (n.kind === "llm" || n.kind === "vectorDb" || n.kind === "cdn" || n.kind === "fileStore")) ? `was down from ${FAULT_FROM / 1000} s to ${FAULT_UNTIL / 1000} s and took no new calls.` : `crashed at ${FAULT_FROM / 1000} s. Requests sent to it failed until a load balancer's health check noticed (${HEALTH_CHECK_MS / 1000} s), unless they were retried on another server.`}`);
    if (f === "slow") out.push(`${name(id)} ran ${SLOW_DB_FACTOR}× slower from ${FAULT_FROM / 1000} s to ${FAULT_UNTIL / 1000} s.`);
  }
  if (s.retryShare > 0.1) out.push(`Retries added ${Math.round(s.retryShare * 100)}% extra requests on top of the users' own, at the moment the system was already struggling.`);
  for (const n of cd.design.nodes) {
    const hit = s.blocks[n.id]?.hitRate;
    if (n.kind === "cache" && hit != null && leadsTo(cd.design, n.call.to, "llm")) out.push(`${name(n.id)} answered ${Math.round(hit * 100)}% of lookups itself: repeat questions, which here are about 3 in 10, an example number. Those cost no tokens.`);
    else if (n.kind === "cache" && hit != null && hit < 0.5) out.push(`${name(n.id)} answers only ${Math.round(hit * 100)}% of reads; a bigger cache keeps more of the popular keys.`);
  }
  if (!out.length) {
    const top = services.map((n) => ({ n, util: s.blocks[n.id]?.util ?? 0 })).sort((a, b) => b.util - a.util)[0];
    out.push(top ? `Nothing is near its limit. The busiest block is ${name(top.n.id)} at ${Math.round(top.util * 100)}%.` : "Nothing is near its limit.");
  }
  return out;
}
