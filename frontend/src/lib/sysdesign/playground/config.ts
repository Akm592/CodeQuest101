// Playground v1: the guided builder's design, as a handful of tiers with a
// few knobs each, and how it turns into an engine Design and Scenario.
//
// Requests flow: users → load balancer → app servers → (reads) cache → database
// (reads may go to replicas), (writes) → primary database. App servers hold
// their worker while they wait on the cache and database.

import type { Policy } from "../cache";
import type { Design, LbPolicy, Scenario } from "../engine/types";

export interface PlaygroundConfig {
  users: {
    /** Requests per second. */
    rps: number;
    /** Share of requests that are writes, in percent. */
    writePct: number;
    /** Users give up on a request after this long. */
    timeoutMs: number;
    /** Extra attempts after a failure or timeout. */
    retries: number;
  };
  lb: { policy: LbPolicy };
  app: {
    servers: number;
    /** Requests each server works on at once. */
    workers: number;
    /** Own work per request, before calling the cache or database. */
    ms: number;
  };
  cache: { enabled: boolean; size: number; policy: Policy };
  db: {
    /** Queries the database runs at once (its connection limit). */
    workers: number;
    ms: number;
    /** Read-only copies; reads are spread over the primary and the replicas. */
    replicas: number;
  };
  faults: {
    /** App server 1 crashes for part of the run. */
    crashApp: boolean;
    /** The primary database runs 3× slower for part of the run. */
    slowDb: boolean;
    /** Traffic doubles for part of the run. */
    spike: boolean;
  };
}

export const RUN_MS = 30_000;
export const WARMUP_MS = 3000;
export const FAULT_FROM = 10_000;
export const FAULT_UNTIL = 20_000;
export const SPIKE_UNTIL = 15_000;
export const HEALTH_CHECK_MS = 3000;
export const KEYS = { count: 10_000, skew: 1 };
export const SLOW_DB_FACTOR = 3;

export const LIMITS = {
  rps: [50, 5000, 50],
  writePct: [0, 50, 5],
  timeoutMs: [200, 5000, 100],
  retries: [0, 3, 1],
  servers: [1, 12, 1],
  workers: [1, 16, 1],
  appMs: [1, 100, 1],
  cacheSize: [100, 5000, 100],
  dbWorkers: [1, 64, 1],
  dbMs: [1, 100, 1],
  replicas: [0, 4, 1],
} as const;

export const DEFAULT_CONFIG: PlaygroundConfig = {
  users: { rps: 200, writePct: 10, timeoutMs: 2000, retries: 0 },
  lb: { policy: "leastOutstanding" },
  app: { servers: 1, workers: 4, ms: 20 },
  cache: { enabled: false, size: 1000, policy: "lru" },
  db: { workers: 16, ms: 10, replicas: 0 },
  faults: { crashApp: false, slowDb: false, spike: false },
};

/** Machines the design uses: app servers, a cache, the primary and its replicas. Challenges cap it, like a budget. */
export function serverCount(c: PlaygroundConfig): number {
  return c.app.servers + (c.cache.enabled ? 1 : 0) + 1 + c.db.replicas;
}

export const appId = (i: number) => `app${i + 1}`;
export const replicaId = (i: number) => `replica${i + 1}`;

/** The tiers a learner sees, mapped to the engine components behind them. */
export type Tier = "lb" | "app" | "cache" | "db";
export const TIER_LABEL: Record<Tier, string> = { lb: "Load balancer", app: "App servers", cache: "Cache", db: "Database" };

export function toDesign(c: PlaygroundConfig): Design {
  const apps = Array.from({ length: c.app.servers }, (_, i) => appId(i));
  const replicas = Array.from({ length: c.db.replicas }, (_, i) => replicaId(i));
  // Reads go to the cache if there is one, else straight to the database (through a reader pool if there are replicas).
  const dbReads = replicas.length ? "dbReads" : "primary";
  const reads = c.cache.enabled ? "cache" : dbReads;
  const db = { kind: "service" as const, workers: c.db.workers, service: { kind: "exp" as const, meanMs: c.db.ms } };
  return {
    nodes: [
      {
        id: "users",
        kind: "client",
        label: "Users",
        rps: c.users.rps,
        writeShare: c.users.writePct / 100,
        keys: KEYS,
        call: {
          to: "lb",
          timeoutMs: c.users.timeoutMs,
          ...(c.users.retries ? { retry: { max: c.users.retries, baseMs: 50, capMs: 1000, jitter: true } } : {}),
        },
        ...(c.faults.spike ? { steps: [{ atMs: FAULT_FROM, rps: c.users.rps * 2 }, { atMs: SPIKE_UNTIL, rps: c.users.rps }] } : {}),
      },
      { id: "lb", kind: "loadBalancer", label: "Load balancer", policy: c.lb.policy, to: apps, healthCheckMs: HEALTH_CHECK_MS },
      ...apps.map((id, i) => ({
        id,
        kind: "service" as const,
        label: `App server ${i + 1}`,
        workers: c.app.workers,
        service: { kind: "exp" as const, meanMs: c.app.ms },
        calls: [
          { to: reads, on: "read" as const },
          { to: "primary", on: "write" as const },
        ],
      })),
      ...(c.cache.enabled ? [{ id: "cache", kind: "cache" as const, label: "Cache", capacity: c.cache.size, policy: c.cache.policy, hitMs: 1, call: { to: dbReads } }] : []),
      ...(replicas.length ? [{ id: "dbReads", kind: "loadBalancer" as const, label: "Read pool", policy: "leastOutstanding" as const, to: ["primary", ...replicas] }] : []),
      { id: "primary", label: "Primary database", ...db },
      ...replicas.map((id, i) => ({ id, label: `Replica ${i + 1}`, ...db })),
    ],
  };
}

export function toScenario(c: PlaygroundConfig, seed: number): Scenario {
  const faults: Scenario["faults"] = [];
  if (c.faults.crashApp) faults.push({ node: appId(0), kind: "crash", atMs: FAULT_FROM, untilMs: FAULT_UNTIL });
  if (c.faults.slowDb) faults.push({ node: "primary", kind: "slow", atMs: FAULT_FROM, untilMs: FAULT_UNTIL, factor: SLOW_DB_FACTOR });
  return { durationMs: RUN_MS, seed, warmupMs: WARMUP_MS, bucketMs: 1000, faults };
}

/** Engine component ids that make up each tier. */
export function tierNodes(c: PlaygroundConfig): Record<Tier, string[]> {
  return {
    lb: ["lb"],
    app: Array.from({ length: c.app.servers }, (_, i) => appId(i)),
    cache: c.cache.enabled ? ["cache"] : [],
    db: ["primary", ...Array.from({ length: c.db.replicas }, (_, i) => replicaId(i))],
  };
}

/** Keep every knob inside its range (for share links and hand-edited state). */
export function clampConfig(c: PlaygroundConfig): PlaygroundConfig {
  const clamp = (v: unknown, [lo, hi]: readonly [number, number, number], fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback);
  const d = DEFAULT_CONFIG;
  const policies: LbPolicy[] = ["roundRobin", "random", "leastOutstanding", "powerOfTwo"];
  const cachePolicies: Policy[] = ["lru", "lfu", "fifo"];
  return {
    users: {
      rps: clamp(c.users?.rps, LIMITS.rps, d.users.rps),
      writePct: clamp(c.users?.writePct, LIMITS.writePct, d.users.writePct),
      timeoutMs: clamp(c.users?.timeoutMs, LIMITS.timeoutMs, d.users.timeoutMs),
      retries: clamp(c.users?.retries, LIMITS.retries, d.users.retries),
    },
    lb: { policy: policies.includes(c.lb?.policy) ? c.lb.policy : d.lb.policy },
    app: { servers: clamp(c.app?.servers, LIMITS.servers, d.app.servers), workers: clamp(c.app?.workers, LIMITS.workers, d.app.workers), ms: clamp(c.app?.ms, LIMITS.appMs, d.app.ms) },
    cache: { enabled: !!c.cache?.enabled, size: clamp(c.cache?.size, LIMITS.cacheSize, d.cache.size), policy: cachePolicies.includes(c.cache?.policy) ? c.cache.policy : d.cache.policy },
    db: { workers: clamp(c.db?.workers, LIMITS.dbWorkers, d.db.workers), ms: clamp(c.db?.ms, LIMITS.dbMs, d.db.ms), replicas: clamp(c.db?.replicas, LIMITS.replicas, d.db.replicas) },
    faults: { crashApp: !!c.faults?.crashApp, slowDb: !!c.faults?.slowDb, spike: !!c.faults?.spike },
  };
}
