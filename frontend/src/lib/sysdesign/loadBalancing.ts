// The Load Balancing page's simulations, all run on the playground engine:
// live traffic through a load balancer to N servers (with a slow server or a
// crash to make the policies differ), a hand-sized walkthrough of how each
// policy picks, and p99-against-load curves.

import type { BaseStep } from "../algorithms/types";
import { runSimulation } from "./engine/engine";
import type { Design, LbPolicy, Scenario } from "./engine/types";
import { seededRng } from "./sim";

/** Each server: 2 workers, about 20 ms a request, so about 100 requests a second. */
export const SERVER_MS = 20;
export const WORKERS = 2;
export const PER_SERVER = (WORKERS * 1000) / SERVER_MS;
export const RUN_MS = 20_000;
export const FRAME_MS = 500;
/** Users give up after this long. */
export const TIMEOUT_MS = 2000;
/** The slow server works this many times slower. */
export const SLOW_FACTOR = 4;
export const CRASH_AT = 8000;
export const CRASH_UNTIL = 14_000;

export const LB_POLICIES: Record<LbPolicy, { label: string; blurb: string }> = {
  roundRobin: { label: "Round robin", blurb: "Servers take turns: 1, 2, 3, 1, 2, 3… Simple and fair when every server and request is alike." },
  random: { label: "Random", blurb: "Pick any server at random. Fair on average, but unlucky streaks pile requests on one server." },
  leastOutstanding: { label: "Least busy", blurb: "Send to the server with the fewest requests in progress (“least connections”). Needs the balancer to track every server." },
  powerOfTwo: { label: "Best of two", blurb: "Pick two servers at random and send to the less busy one. Nearly as good as least busy, and cheap at scale." },
};
export const POLICY_ORDER: LbPolicy[] = ["roundRobin", "random", "leastOutstanding", "powerOfTwo"];

export const serverId = (i: number) => `s${i + 1}`;

export interface LbOptions {
  servers: number;
  /** Requests per second. */
  rate: number;
  policy: LbPolicy;
  /** Server 1 runs SLOW_FACTOR times slower for the whole run. */
  slow: boolean;
  /** The last server crashes from CRASH_AT to CRASH_UNTIL. */
  crash: boolean;
  /** How long the balancer takes to notice a crash. */
  healthCheckMs: number;
  seed?: number;
}

/** `timeoutMs: null` means users wait as long as it takes, so p99 counts every request. */
export function lbDesign(o: Pick<LbOptions, "servers" | "rate" | "policy" | "healthCheckMs">, timeoutMs: number | null = TIMEOUT_MS): Design {
  const ids = Array.from({ length: o.servers }, (_, i) => serverId(i));
  return {
    nodes: [
      { id: "users", kind: "client", label: "Users", rps: o.rate, call: { to: "lb", ...(timeoutMs === null ? {} : { timeoutMs }) } },
      { id: "lb", kind: "loadBalancer", label: "Load balancer", policy: o.policy, to: ids, healthCheckMs: o.healthCheckMs },
      ...ids.map((id) => ({ id, kind: "service" as const, label: `Server ${id.slice(1)}`, workers: WORKERS, service: { kind: "exp" as const, meanMs: SERVER_MS } })),
    ],
  };
}

export function lbScenario(o: LbOptions): Scenario {
  const faults: Scenario["faults"] = [];
  if (o.slow) faults.push({ node: serverId(0), kind: "slow", atMs: 0, untilMs: RUN_MS, factor: SLOW_FACTOR });
  if (o.crash) faults.push({ node: serverId(o.servers - 1), kind: "crash", atMs: CRASH_AT, untilMs: CRASH_UNTIL });
  return { durationMs: RUN_MS, bucketMs: FRAME_MS, seed: o.seed ?? 1, faults };
}

export interface ServerFrame {
  id: string;
  /** Requests a second it received in this frame. */
  rps: number;
  /** Average number waiting. */
  queue: number;
  /** Average busy workers (0..WORKERS). */
  busy: number;
  down: boolean;
  slow: boolean;
}

export interface LbFrame extends BaseStep {
  t: number;
  /** Per second. */
  sent: number;
  ok: number;
  failed: number;
  p50: number;
  p99: number;
  servers: ServerFrame[];
}

export interface LbRun {
  frames: LbFrame[];
  total: {
    sent: number;
    ok: number;
    failed: number;
    mean: number;
    p50: number;
    p99: number;
    maxQueue: number;
    /** Share of all requests each server received. */
    share: number[];
  };
}

/** Whole-run capacity in requests a second, counting the slow server at its slower rate. */
export function capacity(servers: number, slow: boolean): number {
  return servers * PER_SERVER - (slow ? PER_SERVER * (1 - 1 / SLOW_FACTOR) : 0);
}

export function runLb(o: LbOptions): LbRun {
  const r = runSimulation(lbDesign(o), lbScenario(o));
  const users = r.clients.users;
  const ids = Array.from({ length: o.servers }, (_, i) => serverId(i));
  const perSec = 1000 / FRAME_MS;
  const crashed = serverId(o.servers - 1);
  const frames: LbFrame[] = r.times.map((t, i) => {
    const servers = ids.map((id) => ({
      id,
      rps: r.nodes[id].series.arrivals[i] * perSec,
      queue: r.nodes[id].series.queue[i],
      busy: r.nodes[id].series.busy[i],
      down: o.crash && id === crashed && t >= CRASH_AT && t < CRASH_UNTIL,
      slow: o.slow && id === serverId(0),
    }));
    const f = { t, sent: users.series.sent[i] * perSec, ok: users.series.ok[i] * perSec, failed: users.series.failed[i] * perSec, p50: users.series.p50[i], p99: users.series.p99[i], servers };
    return { ...f, explanation: explainFrame(f, o) };
  });
  const total = ids.reduce((a, id) => a + r.nodes[id].totals.arrivals, 0) || 1;
  return {
    frames,
    total: {
      sent: users.sent,
      ok: users.ok,
      failed: users.failed.timeout + users.failed.error + users.failed.rejected,
      mean: users.latency.mean,
      p50: users.latency.p50,
      p99: users.latency.p99,
      maxQueue: Math.max(...ids.map((id) => r.nodes[id].maxQueue)),
      share: ids.map((id) => r.nodes[id].totals.arrivals / total),
    },
  };
}

const ms = (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${Math.round(x)} ms`);

function explainFrame(f: Omit<LbFrame, "explanation">, o: LbOptions): string {
  const head = `${(f.t / 1000).toFixed(1)} s: ${Math.round(f.sent)} requests a second, p99 ${ms(f.p99)}.`;
  const down = f.servers.find((s) => s.down);
  if (down) {
    const noticed = f.t >= CRASH_AT + o.healthCheckMs;
    return noticed
      ? `${head} ${down.id.replace("s", "Server ")} is down and the health check has noticed: the others carry its share.${f.failed > 0 ? ` ${Math.round(f.failed)} requests a second still fail.` : ""}`
      : `${head} ${down.id.replace("s", "Server ")} has crashed, but the balancer hasn't noticed yet: ${Math.round((100 * f.failed) / Math.max(1, f.sent))}% of requests fail.${o.policy === "leastOutstanding" || o.policy === "powerOfTwo" ? " It answers instantly with an error, so it always looks least busy and attracts even more traffic." : ""}`;
  }
  if (o.crash && f.t >= CRASH_UNTIL && f.t < CRASH_UNTIL + o.healthCheckMs)
    return `${head} ${serverId(o.servers - 1).replace("s", "Server ")} is back up, but the balancer won't send it anything until its health check passes again.`;
  const worst = [...f.servers].sort((a, b) => b.queue - a.queue)[0];
  if (o.rate > capacity(o.servers, o.slow)) return `${head} More traffic than the servers can handle together: queues grow whichever policy you pick.`;
  if (worst.slow && worst.queue > 5)
    return `${head} The slow server has ${Math.round(worst.queue)} requests waiting: ${o.policy === "roundRobin" || o.policy === "random" ? "this policy keeps sending it a full share." : "odd for this policy; it should steer away."}`;
  if (worst.slow) return `${head} The slow server is getting ${Math.round(worst.rps)} a second, ${o.policy === "leastOutstanding" || o.policy === "powerOfTwo" ? "less than the others, because it stays busy longer." : "its fair share."}`;
  if (worst.queue > 3) return `${head} ${worst.id.replace("s", "Server ")} has ${Math.round(worst.queue)} waiting while others may be idle.`;
  return `${head} Every server keeps up.`;
}

// ---------------------------------------------------------------------------
// Walkthrough: 3 servers, one request a tick, each served one at a time.

export const WALK_SERVERS = ["A", "B", "C"];
/** How many ticks each request takes: one long request early, then short ones. */
export const WALK_DURATIONS = [6, 2, 1, 3, 1, 2, 1, 1, 2, 1];

export interface WalkJob {
  req: number;
  start: number;
  end: number;
}

export interface LbWalkStep extends BaseStep {
  phase: "start" | "serve" | "wait" | "done";
  /** The tick: request `t` arrives at time t. */
  t: number;
  /** Requests each server has not finished yet, in order. */
  servers: WalkJob[][];
  chosen?: number;
  /** Best of two: the two servers it compared. */
  compared?: [number, number];
  wait?: number;
  totalWait: number;
  maxWait: number;
}

export function buildLbWalk(policy: LbPolicy, durations = WALK_DURATIONS, seed = 5): LbWalkStep[] {
  const rng = seededRng(seed);
  const n = WALK_SERVERS.length;
  const jobs: WalkJob[][] = WALK_SERVERS.map(() => []);
  const freeAt = new Array(n).fill(0);
  const open = (t: number) => jobs.map((js) => js.filter((j) => j.end > t));
  const name = (i: number) => WALK_SERVERS[i];
  const steps: LbWalkStep[] = [
    {
      phase: "start",
      t: 0,
      servers: open(0),
      totalWait: 0,
      maxWait: 0,
      explanation: `${durations.length} requests arrive, one a tick. Each server handles one at a time; the rest wait. Request 0 is slow (${durations[0]} ticks).`,
    },
  ];
  let next = 0;
  let totalWait = 0;
  let maxWait = 0;
  durations.forEach((d, t) => {
    const load = open(t).map((js) => js.length);
    let chosen = 0;
    let compared: [number, number] | undefined;
    let why = "";
    if (policy === "roundRobin") {
      chosen = next++ % n;
      why = `its turn comes round`;
    } else if (policy === "random") {
      chosen = Math.floor(rng() * n);
      why = `a random pick`;
    } else if (policy === "leastOutstanding") {
      chosen = load.indexOf(Math.min(...load));
      why = `fewest unfinished (${load.map((l, i) => `${name(i)} ${l}`).join(", ")})`;
    } else {
      const a = Math.floor(rng() * n);
      let b = Math.floor(rng() * (n - 1));
      if (b >= a) b++;
      compared = [a, b];
      chosen = load[b] < load[a] ? b : a;
      why = `compared ${name(a)} (${load[a]}) with ${name(b)} (${load[b]})`;
    }
    const start = Math.max(t, freeAt[chosen]);
    freeAt[chosen] = start + d;
    jobs[chosen].push({ req: t, start, end: start + d });
    const wait = start - t;
    totalWait += wait;
    maxWait = Math.max(maxWait, wait);
    steps.push({
      phase: wait ? "wait" : "serve",
      t,
      servers: open(t),
      chosen,
      compared,
      wait,
      totalWait,
      maxWait,
      explanation: `Request ${t} (${d} tick${d > 1 ? "s" : ""}) → ${name(chosen)}: ${why}. ${wait ? `${name(chosen)} is busy, so it waits ${wait} tick${wait > 1 ? "s" : ""}.` : "It starts at once."}`,
    });
  });
  const last = durations.length;
  steps.push({
    phase: "done",
    t: last,
    servers: open(last),
    totalWait,
    maxWait,
    explanation: `All sent. Requests waited ${totalWait} ticks in total, ${maxWait} at most. ${totalWait ? "" : "Nobody waited."}`.trim(),
  });
  return steps;
}

// ---------------------------------------------------------------------------
// Policy curves: p99 as the load rises, 8 servers.

export const CURVE_SERVERS = 8;
export const CURVE_LOADS = [0.5, 0.6, 0.7, 0.8, 0.9, 0.95];
export const CURVE_MS = 15_000;

export interface CurveJob {
  policy: LbPolicy;
  load: number;
  design: Design;
  scenario: Scenario;
}

/** The runs behind the curves; the page runs them in a background worker. */
export function curveJobs(slow: boolean): CurveJob[] {
  return POLICY_ORDER.flatMap((policy) =>
    CURVE_LOADS.map((load) => ({
      policy,
      load,
      design: lbDesign({ servers: CURVE_SERVERS, rate: Math.round(load * CURVE_SERVERS * PER_SERVER), policy, healthCheckMs: 5000 }, null),
      scenario: {
        durationMs: CURVE_MS,
        seed: 7,
        warmupMs: 2000,
        faults: slow ? [{ node: serverId(0), kind: "slow" as const, atMs: 0, untilMs: CURVE_MS, factor: SLOW_FACTOR }] : [],
      },
    })),
  );
}
