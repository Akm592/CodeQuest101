// The Caching page's scenarios, all run on the shared simulator.
//
// 1. Live traffic: requests arrive at random (Poisson), ask the cache, and on
//    a miss queue at a database with 4 workers. Shows hit rate, latency and
//    the database queue over time.
// 2. A step-by-step eviction walkthrough on a tiny cache.
// 3. Hit rate against cache size for LRU, LFU and FIFO on three workloads.
// 4. Writes: what each write strategy does to hit rate and stale reads.

import type { BaseStep } from "../algorithms/types";
import { Cache, POLICY_LABEL, type Policy } from "./cache";
import { exponential, percentile, seededRng, Server, Sim, Zipf, type Rng } from "./sim";

// ---------------------------------------------------------------------------
// 1. Live traffic

export const KEYS = 1000;
export const CACHE_MS = 1;
export const DB_MS = 20;
export const DB_WORKERS = 4;
/** Requests per second the database can serve flat out. */
export const DB_CAPACITY = (DB_WORKERS * 1000) / DB_MS;
export const RUN_SECONDS = 20;
export const FRAME_MS = 500;

export type Skew = "uniform" | "mild" | "strong";
export const SKEW: Record<Skew, { s: number; label: string; blurb: string }> = {
  uniform: { s: 0, label: "Uniform", blurb: "Every one of the 1,000 keys is equally popular." },
  mild: { s: 0.8, label: "Some favourites", blurb: "Zipf, s = 0.8: popular keys get more traffic, with a long tail." },
  strong: { s: 1.1, label: "Few hot keys", blurb: "Zipf, s = 1.1: a handful of keys get most requests, like real web traffic." },
};

export interface TrafficParams {
  cacheSize: number;
  policy: Policy;
  skew: Skew;
  /** Requests per second. */
  rate: number;
  /** Halfway through, a different set of keys becomes popular. */
  shift: boolean;
  seed?: number;
}

export interface TrafficFrame extends BaseStep {
  /** End of this frame, in seconds. */
  t: number;
  requests: number;
  hits: number;
  /** Hit rate in this frame (0..1). */
  hitRate: number;
  /** Latency percentiles of requests that arrived in this frame, ms. */
  p50: number;
  p99: number;
  /** Requests waiting at the database when the frame ends. */
  dbQueue: number;
  /** How busy the database's workers were in this frame (0..1). */
  dbBusy: number;
  /** Keys in the cache when the frame ends. */
  cacheUsed: number;
}

export interface TrafficRun {
  frames: TrafficFrame[];
  /** Over the whole run. */
  total: { requests: number; hits: number; hitRate: number; p50: number; p99: number; maxQueue: number; dbReads: number };
}

/** A random order of keys: popularity rank r maps to key perm[r]. */
function permutation(n: number, rng: Rng): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function runTraffic(p: TrafficParams): TrafficRun {
  const rng = seededRng(p.seed ?? 7);
  const sim = new Sim();
  const zipf = new Zipf(KEYS, SKEW[p.skew].s);
  let perm = permutation(KEYS, rng);
  const cache = new Cache<number>(p.cacheSize, p.policy);
  const db = new Server(sim, DB_WORKERS, () => exponential(rng, DB_MS));
  const endMs = RUN_SECONDS * 1000;
  const frames = Math.round(endMs / FRAME_MS);

  const lat: number[][] = Array.from({ length: frames }, () => []);
  const hits = new Array(frames).fill(0);
  const reqs = new Array(frames).fill(0);
  const queueAt: number[] = [];
  const busyAt: number[] = [];
  const usedAt: number[] = [];
  let dbReads = 0;

  // Arrivals: exponential gaps give a Poisson stream.
  const arrive = () => {
    if (sim.now >= endMs) return;
    const frame = Math.min(frames - 1, Math.floor(sim.now / FRAME_MS));
    const key = perm[zipf.sample(rng)];
    const start = sim.now;
    reqs[frame]++;
    if (cache.get(key, sim.now).hit) {
      hits[frame]++;
      lat[frame].push(CACHE_MS);
    } else {
      dbReads++;
      sim.schedule(CACHE_MS, () =>
        db.submit(() => {
          cache.set(key, true, sim.now);
          lat[frame].push(sim.now - start);
        }),
      );
    }
    sim.schedule(exponential(rng, 1000 / p.rate), arrive);
  };
  sim.schedule(exponential(rng, 1000 / p.rate), arrive);
  if (p.shift) sim.schedule(endMs / 2, () => (perm = permutation(KEYS, rng)));

  // Sample the database and cache at each frame boundary.
  let lastBusy = 0;
  for (let f = 1; f <= frames; f++) {
    sim.schedule(f * FRAME_MS - 1e-9, () => {
      queueAt.push(db.queued);
      busyAt.push(Math.min(1, (db.busyMs - lastBusy) / (DB_WORKERS * FRAME_MS)));
      lastBusy = db.busyMs;
      usedAt.push(cache.size);
    });
  }
  sim.run();

  const all: number[] = [];
  const out: TrafficFrame[] = [];
  for (let f = 0; f < frames; f++) {
    const sorted = [...lat[f]].sort((a, b) => a - b);
    all.push(...sorted);
    const hitRate = reqs[f] ? hits[f] / reqs[f] : 0;
    out.push({
      t: ((f + 1) * FRAME_MS) / 1000,
      requests: reqs[f],
      hits: hits[f],
      hitRate,
      p50: percentile(sorted, 0.5),
      p99: percentile(sorted, 0.99),
      dbQueue: queueAt[f],
      dbBusy: busyAt[f],
      cacheUsed: usedAt[f],
      explanation: "",
    });
  }
  all.sort((a, b) => a - b);
  const totalReq = reqs.reduce((a, b) => a + b, 0);
  const totalHits = hits.reduce((a, b) => a + b, 0);
  const total = {
    requests: totalReq,
    hits: totalHits,
    hitRate: totalReq ? totalHits / totalReq : 0,
    p50: percentile(all, 0.5),
    p99: percentile(all, 0.99),
    maxQueue: Math.max(0, ...queueAt),
    dbReads,
  };
  out.forEach((fr, i) => (fr.explanation = explainFrame(fr, i, out, p)));
  if (out.length) out[out.length - 1].done = true;
  return { frames: out, total };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const ms = (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${Math.round(x)} ms`);

function explainFrame(f: TrafficFrame, i: number, all: TrafficFrame[], p: TrafficParams): string {
  const head = `${f.t.toFixed(1)} s: ${f.requests} requests, ${pct(f.hitRate)} served by the cache, p99 latency ${ms(f.p99)}.`;
  if (p.cacheSize === 0) {
    return `${head} No cache: every request goes to the database${p.rate > DB_CAPACITY ? `, which can only serve about ${DB_CAPACITY} a second, so the queue keeps growing (${f.dbQueue} waiting)` : ""}.`;
  }
  if (i === 0) return `${head} The cache starts empty (cold), so early requests miss and fill it.`;
  if (p.shift && Math.abs(f.t - RUN_SECONDS / 2 - FRAME_MS / 1000) < 1e-9)
    return `${head} A different set of keys just became popular. The cache is full of yesterday's favourites, so hits drop until it relearns.`;
  if (f.dbQueue > 50) return `${head} The database is overloaded: ${f.dbQueue} requests are queued and every miss waits behind them.`;
  if (f.dbBusy > 0.85) return `${head} The database is ${pct(f.dbBusy)} busy: close to its limit, so waits start to grow.`;
  const prev = all[i - 1];
  if (f.hitRate > prev.hitRate + 0.05) return `${head} Hit rate is climbing as popular keys settle into the cache.`;
  return `${head} The database is ${pct(f.dbBusy)} busy.`;
}

// ---------------------------------------------------------------------------
// 2. Step-by-step eviction on a tiny cache

export const WALK_SEQUENCE = "ABCABDAEFGAB".split("");
export const WALK_CAPACITY = 3;

export interface WalkStep extends BaseStep {
  phase: "start" | "hit" | "miss" | "evict" | "insert" | "done";
  /** Index of the request in the sequence, or -1 before the first. */
  at: number;
  key?: string;
  /** Cache contents in eviction order: next victim first. */
  slots: { key: string; freq: number }[];
  evicted?: string;
  hits: number;
  misses: number;
}

export function buildWalkSteps(policy: Policy, seq: string[] = WALK_SEQUENCE, capacity = WALK_CAPACITY): WalkStep[] {
  const cache = new Cache<string>(capacity, policy);
  const steps: WalkStep[] = [];
  let hits = 0;
  let misses = 0;
  const slots = () => cache.entries().map(([k, e]) => ({ key: k, freq: e.freq }));
  const order = policy === "lru" ? "least recently used first" : policy === "lfu" ? "least frequently used first" : "oldest first";
  steps.push({ phase: "start", at: -1, slots: [], hits, misses, explanation: `An empty ${POLICY_LABEL[policy]} cache with room for ${capacity} keys. Slots are listed ${order}: the left one goes when space runs out.` });
  seq.forEach((key, i) => {
    const t = i + 1;
    if (cache.get(key, t).hit) {
      hits++;
      const note =
        policy === "lru" ? ` It moves to the most-recently-used end.` : policy === "lfu" ? ` Its use count goes up.` : ` FIFO ignores hits: its place in line doesn't change.`;
      steps.push({ phase: "hit", at: i, key, slots: slots(), hits, misses, explanation: `“${key}”: hit. Served from the cache.${note}` });
      return;
    }
    misses++;
    if (cache.size >= capacity) {
      const victim = cache.victim();
      steps.push({
        phase: "miss",
        at: i,
        key,
        slots: slots(),
        hits,
        misses,
        explanation: `“${key}”: miss. Fetch it from the database. The cache is full, so ${POLICY_LABEL[policy]} must evict “${victim}”.`,
      });
      cache.set(key, true, t);
      cache.get(key, t);
      steps.push({ phase: "evict", at: i, key, slots: slots(), evicted: victim, hits, misses, explanation: `Evicted “${victim}” and stored “${key}”.` });
    } else {
      cache.set(key, true, t);
      cache.get(key, t);
      steps.push({ phase: "insert", at: i, key, slots: slots(), hits, misses, explanation: `“${key}”: miss. Fetch it from the database and store it: there is still room.` });
    }
  });
  steps.push({
    phase: "done",
    at: seq.length,
    slots: slots(),
    hits,
    misses,
    done: true,
    explanation: `Done: ${hits} hits and ${misses} misses out of ${seq.length} requests, a hit rate of ${pct(hits / seq.length)}. Switch policy to compare on the same requests.`,
  });
  return steps;
}

// ---------------------------------------------------------------------------
// 3. Hit rate against cache size, by policy and workload

export type Workload = "zipf" | "scan" | "shift";
export const WORKLOADS: Record<Workload, { label: string; blurb: string }> = {
  zipf: { label: "Steady favourites", blurb: "Zipf traffic (s = 1.1) over 1,000 keys. Popularity never changes." },
  scan: { label: "With scans", blurb: "The same traffic, plus a job that reads 300 rarely used keys in a row every 2,000 requests, like a report or a crawler." },
  shift: { label: "Changing favourites", blurb: "Halfway through, a different set of keys becomes popular." },
};
export const CURVE_SIZES = [0, 10, 25, 50, 75, 100, 150, 200, 300];
const CURVE_REQUESTS = 20000;

export function workloadKeys(w: Workload, seed = 11): number[] {
  const rng = seededRng(seed);
  const zipf = new Zipf(KEYS, 1.1);
  let perm = permutation(KEYS, rng);
  const keys: number[] = [];
  let scanAt = 0;
  for (let i = 0; keys.length < CURVE_REQUESTS; i++) {
    if (w === "shift" && keys.length === CURVE_REQUESTS / 2) perm = permutation(KEYS, rng);
    if (w === "scan" && i > 0 && i % 2000 === 0) {
      // 300 cold keys in a row, from the bottom of the popularity list.
      for (let j = 0; j < 300 && keys.length < CURVE_REQUESTS; j++) keys.push(perm[KEYS - 1 - ((scanAt + j) % 600)]);
      scanAt += 300;
      continue;
    }
    keys.push(perm[zipf.sample(rng)]);
  }
  return keys;
}

export function hitRate(keys: readonly number[], size: number, policy: Policy): number {
  const cache = new Cache<number>(size, policy);
  let hits = 0;
  keys.forEach((k, t) => {
    if (cache.get(k, t).hit) hits++;
    else cache.set(k, true, t);
  });
  return keys.length ? hits / keys.length : 0;
}

export function policyCurves(w: Workload): Record<Policy, { size: number; hitRate: number }[]> {
  const keys = workloadKeys(w);
  const curve = (policy: Policy) => CURVE_SIZES.map((size) => ({ size, hitRate: hitRate(keys, size, policy) }));
  return { lru: curve("lru"), lfu: curve("lfu"), fifo: curve("fifo") };
}

// ---------------------------------------------------------------------------
// 4. Writes: keeping the cache and the database in step

export type WriteStrategy = "ttlOnly" | "invalidate" | "writeThrough";
export const WRITE_STRATEGIES: Record<WriteStrategy, { label: string; blurb: string }> = {
  ttlOnly: { label: "TTL only", blurb: "Writes go to the database. The cache is never told; entries just expire after the TTL." },
  invalidate: { label: "Delete on write", blurb: "Cache-aside: write to the database, then delete the key from the cache. The next read refills it." },
  writeThrough: { label: "Write-through", blurb: "Write to the database, then put the new value in the cache straight away." },
};

export interface WriteResult {
  reads: number;
  hitRate: number;
  /** Share of reads that returned an out-of-date value. */
  staleRate: number;
  staleReads: number;
  dbReads: number;
  dbWrites: number;
}

export const WRITE_KEYS = 50;
export const WRITE_SECONDS = 60;
export const WRITE_RATE = 100;

/**
 * Reads and writes over 50 keys at 100 requests a second for a minute. The
 * database serves reads and writes in 20 ms on average with plenty of
 * workers, so a read that misses can race a write to the same key: it reads
 * the old value, the write lands and clears the cache, then the read puts the
 * old value back. That is the classic cache-aside race; a TTL bounds how long
 * the stale copy survives.
 */
export function runWrites(strategy: WriteStrategy, ttlSeconds: number, writeShare: number, seed = 5): WriteResult {
  const rng = seededRng(seed);
  const sim = new Sim();
  const zipf = new Zipf(WRITE_KEYS, 1.0);
  const version = new Array(WRITE_KEYS).fill(0);
  const cache = new Cache<number, number>(WRITE_KEYS, "lru", ttlSeconds * 1000);
  const db = new Server(sim, 64, () => exponential(rng, DB_MS));
  let reads = 0;
  let hits = 0;
  let stale = 0;
  let dbReads = 0;
  let dbWrites = 0;
  const end = WRITE_SECONDS * 1000;

  const tick = () => {
    if (sim.now >= end) return;
    const key = zipf.sample(rng);
    if (rng() < writeShare) {
      dbWrites++;
      db.submit(() => {
        version[key]++;
        if (strategy === "invalidate") cache.delete(key);
        if (strategy === "writeThrough") cache.set(key, version[key], sim.now);
      });
    } else {
      reads++;
      const got = cache.get(key, sim.now);
      if (got.hit) {
        hits++;
        if (got.value! < version[key]) stale++;
      } else {
        dbReads++;
        // The read sees the database as it is when the read starts.
        const seen = version[key];
        db.submit(() => {
          cache.set(key, seen, sim.now);
        });
      }
    }
    sim.schedule(exponential(rng, 1000 / WRITE_RATE), tick);
  };
  sim.schedule(0, tick);
  sim.run();
  return { reads, hitRate: reads ? hits / reads : 0, staleRate: reads ? stale / reads : 0, staleReads: stale, dbReads, dbWrites };
}

// ---------------------------------------------------------------------------
// The maths: average latency from hit rate.

export function averageLatency(hitRate: number, cacheMs = CACHE_MS, dbMs = DB_MS): number {
  return cacheMs + (1 - hitRate) * dbMs;
}
