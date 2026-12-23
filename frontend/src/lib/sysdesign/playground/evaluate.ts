// Turning engine runs into what the playground shows: a summary per run, the
// median over several seeds (so a pass or fail doesn't hinge on one lucky
// run), pass/fail against a challenge's goals, and a plain-language
// diagnosis of what limited the design. All deterministic: the AI tutor, when
// it comes, explains these facts rather than deciding them.

import type { SimResult } from "../engine/engine";
import { designCost, usd } from "../cost";
import { HEALTH_CHECK_MS, serverCount, tierNodes, TIER_LABEL, toDesign, type PlaygroundConfig, type Tier } from "./config";

export interface TierSummary {
  /** Average share of worker time busy (0..1); null for tiers without workers. */
  util: number | null;
  maxQueue: number;
  /** Requests a second arriving at the tier. */
  rps: number;
}

export interface RunSummary {
  sent: number;
  ok: number;
  /** Share of requests that finally failed (after retries). */
  errorRate: number;
  timeouts: number;
  errors: number;
  rejected: number;
  goodputRps: number;
  p50: number;
  p99: number;
  /** Retries sent, as a share of requests. */
  retryShare: number;
  hitRate: number | null;
  tiers: Record<Tier, TierSummary | null>;
}

export interface Timeline {
  t: number[];
  ok: number[];
  failed: number[];
  p99: number[];
  appQueue: number[];
  dbQueue: number[];
}

const TIERS: Tier[] = ["lb", "app", "cache", "db"];

export function summarise(r: SimResult, c: PlaygroundConfig): RunSummary {
  const u = r.clients.users;
  const measured = (r.durationMs - r.warmupMs) / 1000;
  const nodes = tierNodes(c);
  const tiers = {} as Record<Tier, TierSummary | null>;
  for (const t of TIERS) {
    const ns = nodes[t].map((id) => r.nodes[id]);
    if (!ns.length) {
      tiers[t] = null;
      continue;
    }
    const withWorkers = t === "app" || t === "db";
    tiers[t] = {
      // The busiest machine in the tier is the one that limits it.
      util: withWorkers ? Math.max(...ns.map((n) => n.utilisation)) : null,
      maxQueue: Math.max(...ns.map((n) => n.maxQueue)),
      rps: ns.reduce((a, n) => a + n.totals.arrivals, 0) / (r.durationMs / 1000),
    };
  }
  const failed = u.failed.timeout + u.failed.error + u.failed.rejected;
  const cache = r.nodes.cache;
  return {
    sent: u.sent,
    ok: u.ok,
    errorRate: u.sent ? failed / u.sent : 0,
    timeouts: u.failed.timeout,
    errors: u.failed.error,
    rejected: u.failed.rejected,
    goodputRps: u.ok / measured,
    p50: u.latency.p50,
    p99: u.latency.p99,
    retryShare: u.sent ? r.nodes.users.totals.retries / u.sent : 0,
    hitRate: cache ? cache.totals.hits / Math.max(1, cache.totals.hits + cache.totals.misses) : null,
    tiers,
  };
}

export function timeline(r: SimResult): Timeline {
  const u = r.clients.users;
  const appIds = Object.keys(r.nodes).filter((id) => id.startsWith("app"));
  return {
    t: r.times.map((t) => t / 1000),
    ok: u.series.ok,
    failed: u.series.failed,
    p99: u.series.p99,
    appQueue: r.times.map((_, i) => appIds.reduce((a, id) => a + r.nodes[id].series.queue[i], 0)),
    dbQueue: r.nodes.primary.series.queue,
  };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The median of each number across runs with different seeds. */
export function medianSummary(runs: RunSummary[]): RunSummary {
  const pick = (f: (s: RunSummary) => number) => median(runs.map(f));
  // A run where nothing succeeded has no latency (0): rank it as the slowest, not the fastest.
  const latency = (f: (s: RunSummary) => number) => {
    const m = median(runs.map((s) => (f(s) > 0 ? f(s) : Infinity)));
    return Number.isFinite(m) ? m : 0;
  };
  const tiers = {} as Record<Tier, TierSummary | null>;
  for (const t of TIERS) {
    const first = runs[0].tiers[t];
    tiers[t] = first
      ? {
          util: first.util === null ? null : pick((s) => s.tiers[t]!.util!),
          maxQueue: pick((s) => s.tiers[t]!.maxQueue),
          rps: pick((s) => s.tiers[t]!.rps),
        }
      : null;
  }
  return {
    sent: pick((s) => s.sent),
    ok: pick((s) => s.ok),
    errorRate: pick((s) => s.errorRate),
    timeouts: pick((s) => s.timeouts),
    errors: pick((s) => s.errors),
    rejected: pick((s) => s.rejected),
    goodputRps: pick((s) => s.goodputRps),
    p50: latency((s) => s.p50),
    p99: latency((s) => s.p99),
    retryShare: pick((s) => s.retryShare),
    hitRate: runs[0].hitRate === null ? null : pick((s) => s.hitRate!),
    tiers,
  };
}

export interface Goals {
  /** p99 must be below this (ms). */
  p99Ms?: number;
  /** Share of requests allowed to fail. */
  maxErrorRate?: number;
  /** At most this many machines in total. */
  maxServers?: number;
  /** At most this many dollars a month, before usage. */
  maxMonthly?: number;
}

export interface GoalCheck {
  label: string;
  ok: boolean;
  actual: string;
  target: string;
}

export const ms = (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${Math.round(x)} ms`);
/** A challenge's budget, checked the same way in both builders. */
export const costCheck = (fixed: number, max: number): GoalCheck => ({ label: "Monthly cost", ok: fixed <= max, actual: usd(fixed), target: `at most ${usd(max)} before usage` });

/** What a guided design costs a month before usage. */
export const configCost = (c: PlaygroundConfig): number => designCost(toDesign(c)).fixed;

export const pct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;

export function checkGoals(s: RunSummary, c: PlaygroundConfig, g: Goals): { passed: boolean; checks: GoalCheck[] } {
  const checks: GoalCheck[] = [];
  if (g.p99Ms !== undefined) checks.push({ label: "p99 latency", ok: s.p99 > 0 && s.p99 < g.p99Ms, actual: s.p99 > 0 ? ms(s.p99) : "nothing succeeded", target: `under ${ms(g.p99Ms)}` });
  if (g.maxErrorRate !== undefined) checks.push({ label: "Failed requests", ok: s.errorRate <= g.maxErrorRate, actual: pct(s.errorRate), target: `at most ${pct(g.maxErrorRate, g.maxErrorRate < 0.01 ? 1 : 0)}` });
  if (g.maxServers !== undefined) checks.push({ label: "Machines", ok: serverCount(c) <= g.maxServers, actual: String(serverCount(c)), target: `at most ${g.maxServers}` });
  if (g.maxMonthly !== undefined) checks.push(costCheck(configCost(c), g.maxMonthly));
  return { passed: checks.every((k) => k.ok), checks };
}

/** What limited the design, most important first, in plain words. */
export function diagnose(s: RunSummary, c: PlaygroundConfig): string[] {
  const out: string[] = [];
  const busy = (["app", "db"] as const)
    .map((t) => ({ t, ...s.tiers[t]! }))
    .filter((x) => x.util !== null)
    // Busiest first; when both are about as busy, the database first, since app servers wait on it.
    .sort((a, b) => (Math.abs(b.util! - a.util!) < 0.03 ? (a.t === "db" ? -1 : 1) : b.util! - a.util!));
  const top = busy[0];

  if (s.errorRate > 0.005) {
    const parts = [
      s.timeouts && `${s.timeouts.toLocaleString()} timed out (users gave up after ${ms(c.users.timeoutMs)})`,
      s.errors && `${s.errors.toLocaleString()} got an error`,
      s.rejected && `${s.rejected.toLocaleString()} were turned away`,
    ].filter(Boolean);
    out.push(`${pct(s.errorRate)} of requests failed: ${parts.join(", ")}.`);
  }
  for (const b of busy) {
    if (b.util! >= 0.85 || b.maxQueue > 100) {
      const holding = b.t === "app" && s.tiers.db!.util! > 0.6 ? " Part of that is waiting on the database: an app server holds its worker until the database answers." : "";
      const what = s.errorRate > 0.005 || b.maxQueue > 100 ? "the bottleneck" : "close to the limit";
      out.push(`${TIER_LABEL[b.t]} ${b.t === "app" ? "are" : "is"} ${what}: ${Math.round(b.util! * 100)}% busy, with up to ${Math.round(b.maxQueue).toLocaleString()} requests waiting.${holding}`);
    }
  }
  if (c.faults.crashApp && s.errors > 0)
    out.push(`App server 1 crashed at 10 s. Until the health check noticed (${HEALTH_CHECK_MS / 1000} s), requests sent to it failed${c.users.retries ? "; retries sent most of them to another server" : ". A retry would send them to a healthy server"}.`);
  if (c.faults.crashApp && s.errors > 0 && (c.lb.policy === "leastOutstanding" || c.lb.policy === "powerOfTwo"))
    out.push(`The crashed server answers instantly with an error, so it never has requests in progress and looks the least busy. "${c.lb.policy === "leastOutstanding" ? "Least busy" : "Best of two"}" sends it more than its share until the health check removes it.`);
  if (s.retryShare > 0.1) out.push(`Retries added ${Math.round(s.retryShare * 100)}% extra requests on top of the users' own, at the moment the system was already struggling.`);
  if (s.hitRate !== null && s.hitRate < 0.5) out.push(`The cache answers only ${Math.round(s.hitRate * 100)}% of reads; a bigger cache keeps more of the popular keys.`);
  if (!out.length) out.push(top ? `Nothing is near its limit. The busiest tier is ${TIER_LABEL[top.t].toLowerCase()} at ${Math.round(top.util! * 100)}%.` : "Nothing is near its limit.");
  return out;
}

