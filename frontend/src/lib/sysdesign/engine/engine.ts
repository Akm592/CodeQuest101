// The playground's simulator: runs a Design under a Scenario and reports what
// happened, request by request, folded into per-second numbers.
//
// The rules (each one is there because leaving it out teaches the wrong
// lesson):
// - Every request is simulated; nothing is averaged away, so p99 is real.
// - A server holds its worker while it waits for the calls it makes, so a slow
//   database fills up the app servers in front of it.
// - A caller that times out stops waiting, but the work it asked for carries
//   on (unless the callee drops abandoned work). That wasted work is what
//   turns retries into a storm.
// - Retries wait with exponential backoff, optionally with jitter and a budget.
// - "Goodput" counts only requests that succeeded in time; throughput counts
//   everything a component finished, useful or not.
// - Each source of randomness has its own seeded stream, so changing one part
//   of a design doesn't reshuffle the traffic: two designs see the same users.

import { gaussian } from "../../ml/random";
import { Cache } from "../cache";
import { Sim, Zipf, exponential, seededRng, type Rng } from "../sim";
import { LogHistogram } from "./histogram";
import {
  ENGINE_VERSION,
  validateDesign,
  type CacheNode,
  type CallSpec,
  type ClientNode,
  type Design,
  type Dist,
  type LoadBalancerNode,
  type NodeKind,
  type QueueNode,
  type Scenario,
  type ServiceNode,
} from "./types";

export type Outcome = "ok" | "rejected" | "error";
export type FailReason = "timeout" | "rejected" | "error";

export interface LatencySummary {
  count: number;
  mean: number;
  p50: number;
  p90: number;
  p99: number;
  p999: number;
  max: number;
}

export interface NodeResult {
  id: string;
  kind: NodeKind;
  label: string;
  /** Per time bucket. */
  series: {
    arrivals: number[];
    completed: number[];
    rejected: number[];
    failed: number[];
    /** Average number waiting in the queue. */
    queue: number[];
    /** Average number of busy workers (services) or requests in flight (others). */
    busy: number[];
    hits: number[];
    misses: number[];
  };
  totals: {
    arrivals: number;
    completed: number;
    rejected: number;
    failed: number;
    /** Work skipped because the caller had already given up. */
    dropped: number;
    hits: number;
    misses: number;
    /** Queue: messages that failed too often. */
    deadLettered: number;
    /** As a caller: attempts that timed out, and retries sent. */
    timeouts: number;
    retries: number;
    /** Still inside when the run ended. */
    inFlight: number;
  };
  /** Services: share of worker time busy over the run (0..1). */
  utilisation: number;
  maxQueue: number;
  /** Time from arriving here to answering, for requests after the warm-up. Queues: time a message waited to be handled. */
  latency: LatencySummary;
}

export interface ClientResult {
  id: string;
  label: string;
  /** Requests started after the warm-up, and how they ended. */
  sent: number;
  ok: number;
  failed: Record<FailReason, number>;
  /** Successful requests per second after the warm-up. */
  goodputRps: number;
  /** End-to-end time of successful requests, retries included. */
  latency: LatencySummary;
  series: { sent: number[]; ok: number[]; failed: number[]; p50: number[]; p99: number[] };
}

export interface SimResult {
  engineVersion: number;
  durationMs: number;
  bucketMs: number;
  warmupMs: number;
  /** Bucket start times. */
  times: number[];
  nodes: Record<string, NodeResult>;
  clients: Record<string, ClientResult>;
  /** Events processed: a measure of how much work the run was. */
  events: number;
}

interface Req {
  key: number;
  write: boolean;
  startedAt: number;
  /** Started after the warm-up, so it counts in the summaries. */
  counted: boolean;
}

/** Shared between a caller and the callee: set when the caller stops waiting. */
interface Attempt {
  abandoned: boolean;
}

type Reply = (o: Outcome) => void;

interface Runtime {
  arrive(req: Req, att: Attempt, reply: Reply): void;
  crash(): void;
  recover(): void;
  setSlow(factor: number): void;
  finish(): void;
}

/** An independent random stream for one purpose, derived from the run's seed. */
export function stream(seed: number, name: string): Rng {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return seededRng((h ^ (h >>> 16)) >>> 0);
}

/** One sample of a service-time distribution. */
export function sample(d: Dist, rng: Rng): number {
  if (d.meanMs <= 0) return 0;
  switch (d.kind) {
    case "exp":
      return exponential(rng, d.meanMs);
    case "fixed":
      return d.meanMs;
    case "lognormal": {
      const s2 = Math.log(1 + d.cv * d.cv);
      return Math.exp(Math.log(d.meanMs) - s2 / 2 + Math.sqrt(s2) * gaussian(rng));
    }
  }
}

/** A value's time-weighted average in each bucket (queue length, busy workers). */
class TimeAverage {
  private value = 0;
  private last = 0;
  readonly area: number[];

  constructor(
    buckets: number,
    private readonly width: number,
  ) {
    this.area = new Array(buckets).fill(0);
  }

  set(now: number, value: number) {
    this.advance(now);
    this.value = value;
  }

  advance(now: number) {
    while (this.last < now) {
      const i = Math.floor(this.last / this.width);
      if (i >= this.area.length) {
        this.last = now;
        break;
      }
      const end = Math.min(now, (i + 1) * this.width);
      this.area[i] += this.value * (end - this.last);
      this.last = end;
    }
  }

  averages(): number[] {
    return this.area.map((a) => a / this.width);
  }
}

/** How long a run keeps going after its window, so requests already sent can finish. */
const DRAIN_MS = 60_000;

function summarise(h: LogHistogram): LatencySummary {
  return { count: h.count, mean: h.mean, p50: h.quantile(0.5), p90: h.quantile(0.9), p99: h.quantile(0.99), p999: h.quantile(0.999), max: h.count ? h.max : 0 };
}

export function runSimulation(design: Design, scenario: Scenario): SimResult {
  const errors = validateDesign(design, scenario);
  if (errors.length) throw new Error(errors.join("\n"));

  const sim = new Sim();
  const { durationMs, seed } = scenario;
  const B = scenario.bucketMs ?? 1000;
  const hop = scenario.hopMs ?? 0.5;
  const warmup = scenario.warmupMs ?? 0;
  const nb = Math.ceil(durationMs / B);
  const bucket = () => Math.min(nb - 1, Math.floor(sim.now / B));
  const zeros = () => new Array<number>(nb).fill(0);

  const runtimes = new Map<string, Runtime>();
  const stats = new Map<string, NodeStats>();

  class NodeStats {
    series = { arrivals: zeros(), completed: zeros(), rejected: zeros(), failed: zeros(), hits: zeros(), misses: zeros() };
    totals = { arrivals: 0, completed: 0, rejected: 0, failed: 0, dropped: 0, hits: 0, misses: 0, deadLettered: 0, timeouts: 0, retries: 0, inFlight: 0 };
    queue = new TimeAverage(nb, B);
    busy = new TimeAverage(nb, B);
    maxQueue = 0;
    latency = new LogHistogram();

    /** Count an arrival and return a reply that counts how it ended. */
    arrive(req: Req, reply: Reply): Reply {
      this.series.arrivals[bucket()]++;
      this.totals.arrivals++;
      this.totals.inFlight++;
      const at = sim.now;
      return (o) => {
        this.totals.inFlight--;
        const field = o === "ok" ? "completed" : o === "rejected" ? "rejected" : "failed";
        this.series[field][bucket()]++;
        this.totals[field]++;
        if (o === "ok" && req.counted) this.latency.add(sim.now - at);
        reply(o);
      };
    }

    count(field: "hits" | "misses") {
      this.series[field][bucket()]++;
      this.totals[field]++;
    }

    queueLength(n: number) {
      this.queue.set(sim.now, n);
      if (n > this.maxQueue) this.maxQueue = n;
    }
  }

  /**
   * A function that sends a request along `spec` and calls back once with
   * success or the reason it finally failed, after any retries.
   */
  function caller(from: string, spec: CallSpec): (req: Req, done: (ok: boolean, why: FailReason) => void) => void {
    const rng = stream(seed, `retry:${from}->${spec.to}`);
    const retry = spec.retry;
    const st = stats.get(from)!;
    let tokens = 10;
    return (req, done) => {
      let retries = 0;
      const attempt = () => {
        const att: Attempt = { abandoned: false };
        let settled = false;
        const settle = (ok: boolean, why: FailReason) => {
          if (settled) return;
          settled = true;
          if (ok) {
            if (retry?.budget) tokens = Math.min(10, tokens + retry.budget);
            return done(true, why);
          }
          if (retry && retries < retry.max && (!retry.budget || tokens >= 1)) {
            if (retry.budget) tokens -= 1;
            retries++;
            st.totals.retries++;
            const wait = Math.min(retry.capMs, retry.baseMs * 2 ** (retries - 1));
            sim.schedule(retry.jitter ? rng() * wait : wait, attempt);
          } else done(false, why);
        };
        sim.schedule(hop, () =>
          runtimes.get(spec.to)!.arrive(req, att, (o) => sim.schedule(hop, () => settle(o === "ok", o === "rejected" ? "rejected" : "error"))),
        );
        if (spec.timeoutMs !== undefined && Number.isFinite(spec.timeoutMs)) {
          sim.schedule(spec.timeoutMs, () => {
            if (settled) return;
            att.abandoned = true;
            st.totals.timeouts++;
            settle(false, "timeout");
          });
        }
      };
      attempt();
    };
  }

  // ---- Components ----

  class ServiceRuntime implements Runtime {
    private busy = 0;
    private queue: { req: Req; att: Attempt; reply: Reply; epoch: number }[] = [];
    private head = 0;
    private crashed = false;
    private slow = 1;
    private epoch = 0;
    private readonly rng: Rng;
    /** The calls a read makes, and the calls a write makes. */
    private readonly readCalls: ReturnType<typeof caller>[];
    private readonly writeCalls: ReturnType<typeof caller>[];

    constructor(
      private readonly n: ServiceNode,
      private readonly st: NodeStats,
    ) {
      this.rng = stream(seed, `service:${n.id}`);
      const all = (n.calls ?? []).map((c) => ({ on: c.on ?? "all", send: caller(n.id, c) }));
      this.readCalls = all.filter((c) => c.on !== "write").map((c) => c.send);
      this.writeCalls = all.filter((c) => c.on !== "read").map((c) => c.send);
    }

    private get waiting() {
      return this.queue.length - this.head;
    }

    arrive(req: Req, att: Attempt, reply: Reply) {
      const answer = this.st.arrive(req, reply);
      if (this.crashed) return answer("error");
      const job = { req, att, reply: answer, epoch: this.epoch };
      if (this.busy < this.n.workers) this.start(job);
      else if (this.waiting < (this.n.queueCap ?? Infinity)) {
        this.queue.push(job);
        this.st.queueLength(this.waiting);
      } else answer("rejected");
    }

    /** Start a job on a free worker, or drop it if its caller has given up. */
    private start(job: { req: Req; att: Attempt; reply: Reply; epoch: number }): void {
      if (this.n.dropAbandoned && job.att.abandoned) {
        this.st.totals.dropped++;
        job.reply("error");
        return; // the worker stays free; pump() moves on to the next job
      }
      this.busy++;
      this.st.busy.set(sim.now, this.busy);
      sim.schedule(sample(this.n.service, this.rng) * this.slow, () => {
        const end = (ok: boolean) => this.end(job, ok);
        // A crash while the job was running lost it: it calls nothing further on.
        if (job.epoch !== this.epoch) return end(false);
        const calls = job.req.write ? this.writeCalls : this.readCalls;
        if (!calls.length) return end(true);
        if (this.n.parallel) {
          let left = calls.length;
          let allOk = true;
          for (const c of calls)
            c(job.req, (ok) => {
              allOk &&= ok;
              if (--left === 0) end(allOk);
            });
        } else {
          let i = 0;
          const next = (): void => (i === calls.length ? end(true) : calls[i++](job.req, (ok) => (ok ? next() : end(false))));
          next();
        }
      });
    }

    private end(job: { reply: Reply; epoch: number }, ok: boolean) {
      this.busy--;
      this.st.busy.set(sim.now, this.busy);
      // A crash while the job was running loses it.
      job.reply(ok && job.epoch === this.epoch ? "ok" : "error");
      this.pump();
    }

    private pump() {
      while (this.busy < this.n.workers && this.waiting > 0) {
        const job = this.queue[this.head++];
        this.st.queueLength(this.waiting);
        if (this.head > 1024 && this.head * 2 > this.queue.length) {
          this.queue = this.queue.slice(this.head);
          this.head = 0;
        }
        if (job.epoch !== this.epoch) job.reply("error");
        else this.start(job);
      }
    }

    crash() {
      this.crashed = true;
      this.epoch++;
      const lost = this.queue.slice(this.head);
      this.queue = [];
      this.head = 0;
      this.st.queueLength(0);
      for (const job of lost) job.reply("error");
    }

    recover() {
      this.crashed = false;
    }

    setSlow(f: number) {
      this.slow = f;
    }

    finish() {
      this.st.busy.advance(sim.now);
      this.st.queue.advance(sim.now);
    }
  }

  class LoadBalancerRuntime implements Runtime {
    private readonly outstanding: Map<string, number>;
    private readonly down = new Set<string>();
    private next = 0;
    private inFlight = 0;
    /** Targets it currently sends to: the healthy ones, or all if none are. */
    private pool: string[];
    private readonly rng: Rng;

    constructor(
      private readonly n: LoadBalancerNode,
      private readonly st: NodeStats,
    ) {
      this.outstanding = new Map(n.to.map((t) => [t, 0]));
      this.pool = n.to;
      this.rng = stream(seed, `lb:${n.id}`);
    }

    markDown(target: string, isDown: boolean) {
      if (isDown) this.down.add(target);
      else this.down.delete(target);
      const healthy = this.n.to.filter((t) => !this.down.has(t));
      this.pool = healthy.length ? healthy : this.n.to;
    }

    private choose(): string {
      const pool = this.pool;
      const load = (t: string) => this.outstanding.get(t)!;
      switch (this.n.policy) {
        case "roundRobin":
          return pool[this.next++ % pool.length];
        case "random":
          return pool[Math.floor(this.rng() * pool.length)];
        case "leastOutstanding": {
          // Ties go round-robin so equal servers share evenly.
          const start = this.next++ % pool.length;
          let best = pool[start];
          for (let k = 1; k < pool.length; k++) {
            const t = pool[(start + k) % pool.length];
            if (load(t) < load(best)) best = t;
          }
          return best;
        }
        case "powerOfTwo": {
          const a = pool[Math.floor(this.rng() * pool.length)];
          const b = pool[Math.floor(this.rng() * pool.length)];
          return load(b) < load(a) ? b : a;
        }
      }
    }

    arrive(req: Req, att: Attempt, reply: Reply) {
      const answer = this.st.arrive(req, reply);
      const t = this.choose();
      this.outstanding.set(t, this.outstanding.get(t)! + 1);
      this.st.busy.set(sim.now, ++this.inFlight);
      sim.schedule(hop, () =>
        runtimes.get(t)!.arrive(req, att, (o) => {
          this.outstanding.set(t, this.outstanding.get(t)! - 1);
          this.st.busy.set(sim.now, --this.inFlight);
          sim.schedule(hop, () => answer(o));
        }),
      );
    }

    crash() {}
    recover() {}
    setSlow() {}
    finish() {
      this.st.busy.advance(sim.now);
    }
  }

  class CacheRuntime implements Runtime {
    private cache: Cache<number>;
    private crashed = false;
    private slow = 1;
    private readonly send: ReturnType<typeof caller>;
    private inFlight = 0;

    constructor(
      private readonly n: CacheNode,
      private readonly st: NodeStats,
    ) {
      this.cache = new Cache<number>(n.capacity, n.policy, n.ttlMs ?? Infinity);
      this.send = caller(n.id, n.call);
    }

    arrive(req: Req, _att: Attempt, reply: Reply) {
      const answer = this.st.arrive(req, reply);
      this.st.busy.set(sim.now, ++this.inFlight);
      const done = (o: Outcome) => {
        this.st.busy.set(sim.now, --this.inFlight);
        answer(o);
      };
      const hasKey = req.key >= 0;
      if (req.write) {
        // Write first, then delete the cached copy. Deleting first would leave
        // a gap in which a read misses, fetches the old value and caches it
        // again. Delete even if the write failed: it may have gone through.
        return this.send(req, (ok) => {
          if (hasKey) this.cache.delete(req.key);
          done(ok ? "ok" : "error");
        });
      }
      if (!this.crashed && hasKey && this.cache.get(req.key, sim.now).hit) {
        this.st.count("hits");
        return sim.schedule(this.n.hitMs * this.slow, () => done("ok"));
      }
      this.st.count("misses");
      sim.schedule(this.n.hitMs * this.slow, () =>
        this.send(req, (ok) => {
          if (ok && hasKey && !this.crashed) this.cache.set(req.key, true, sim.now);
          done(ok ? "ok" : "error");
        }),
      );
    }

    /** A crashed cache is gone: everything misses, and it comes back empty. */
    crash() {
      this.crashed = true;
      this.cache = new Cache<number>(this.n.capacity, this.n.policy, this.n.ttlMs ?? Infinity);
    }

    recover() {
      this.crashed = false;
    }

    /** A slow cache takes longer for every lookup, hit or miss. */
    setSlow(f: number) {
      this.slow = f;
    }

    finish() {
      this.st.busy.advance(sim.now);
    }
  }

  class QueueRuntime implements Runtime {
    private items: { req: Req; tries: number; at: number }[] = [];
    private head = 0;
    private idle: number;
    private crashed = false;
    private slow = 1;
    private readonly send: ReturnType<typeof caller>;

    constructor(
      private readonly n: QueueNode,
      private readonly st: NodeStats,
    ) {
      this.idle = n.consumers;
      this.send = caller(n.id, n.call);
    }

    private get waiting() {
      return this.items.length - this.head;
    }

    arrive(req: Req, _att: Attempt, reply: Reply) {
      const answer = this.st.arrive(req, reply);
      if (this.crashed) return answer("error");
      if (this.waiting >= this.n.capacity) return answer("rejected");
      this.items.push({ req, tries: 0, at: sim.now });
      this.st.queueLength(this.waiting);
      sim.schedule((this.n.enqueueMs ?? 1) * this.slow, () => answer("ok"));
      this.dispatch();
    }

    private dispatch() {
      while (this.idle > 0 && this.waiting > 0 && !this.crashed) {
        const item = this.items[this.head++];
        if (this.head > 1024 && this.head * 2 > this.items.length) {
          this.items = this.items.slice(this.head);
          this.head = 0;
        }
        this.st.queueLength(this.waiting);
        this.idle--;
        this.st.busy.set(sim.now, this.n.consumers - this.idle);
        this.send(item.req, (ok) => {
          if (ok) {
            if (item.req.counted) this.st.latency.add(sim.now - item.at);
          } else if (++item.tries < (this.n.maxAttempts ?? 3)) {
            this.items.push(item);
          } else this.st.totals.deadLettered++;
          this.idle++;
          this.st.busy.set(sim.now, this.n.consumers - this.idle);
          this.dispatch();
        });
      }
    }

    crash() {
      this.crashed = true;
    }

    recover() {
      this.crashed = false;
      this.dispatch();
    }

    /** A slow queue takes longer to accept each message. */
    setSlow(f: number) {
      this.slow = f;
    }

    finish() {
      this.st.busy.advance(sim.now);
      this.st.queue.advance(sim.now);
    }
  }

  // ---- Clients ----

  interface ClientState {
    n: ClientNode;
    sent: number;
    ok: number;
    failed: Record<FailReason, number>;
    /** Counted requests sent but not yet answered. */
    pending: number;
    latency: LogHistogram;
    perBucket: LogHistogram[];
    series: { sent: number[]; ok: number[]; failed: number[] };
  }
  const clients: ClientState[] = [];

  function startClient(n: ClientNode, st: NodeStats) {
    const arrivals = stream(seed, `arrivals:${n.id}`);
    const keys = stream(seed, `keys:${n.id}`);
    const mix = stream(seed, `mix:${n.id}`);
    const zipf = n.keys ? new Zipf(n.keys.count, n.keys.skew) : null;
    const send = caller(n.id, n.call);
    const cs: ClientState = {
      n,
      sent: 0,
      ok: 0,
      failed: { timeout: 0, rejected: 0, error: 0 },
      pending: 0,
      latency: new LogHistogram(),
      perBucket: Array.from({ length: nb }, () => new LogHistogram(0.02)),
      series: { sent: zeros(), ok: zeros(), failed: zeros() },
    };
    clients.push(cs);

    const fire = () => {
      const req: Req = { key: zipf ? zipf.sample(keys) : -1, write: mix() < (n.writeShare ?? 0), startedAt: sim.now, counted: sim.now >= warmup };
      cs.series.sent[bucket()]++;
      st.series.arrivals[bucket()]++;
      st.totals.arrivals++;
      if (req.counted) {
        cs.sent++;
        cs.pending++;
      }
      send(req, (ok, why) => {
        if (req.counted) cs.pending--;
        const b = bucket();
        if (ok) {
          cs.series.ok[b]++;
          cs.perBucket[b].add(sim.now - req.startedAt);
          st.series.completed[b]++;
          st.totals.completed++;
          if (req.counted) {
            cs.ok++;
            cs.latency.add(sim.now - req.startedAt);
          }
        } else {
          cs.series.failed[b]++;
          st.series.failed[b]++;
          st.totals.failed++;
          if (req.counted) cs.failed[why]++;
        }
      });
    };

    // Poisson arrivals. A rate change throws away the pending arrival and
    // draws a fresh gap, which is exact because the gaps are memoryless.
    let rate = n.rps;
    let generation = 0;
    const scheduleNext = () => {
      if (rate <= 0) return;
      const g = generation;
      sim.schedule(exponential(arrivals, 1000 / rate), () => {
        if (g !== generation || sim.now >= durationMs) return;
        fire();
        scheduleNext();
      });
    };
    for (const s of n.steps ?? [])
      sim.schedule(s.atMs, () => {
        rate = s.rps;
        generation++;
        scheduleNext();
      });
    scheduleNext();
  }

  // ---- Build and run ----

  for (const n of design.nodes) stats.set(n.id, new NodeStats());
  for (const n of design.nodes) {
    const st = stats.get(n.id)!;
    if (n.kind === "service") runtimes.set(n.id, new ServiceRuntime(n, st));
    else if (n.kind === "loadBalancer") runtimes.set(n.id, new LoadBalancerRuntime(n, st));
    else if (n.kind === "cache") runtimes.set(n.id, new CacheRuntime(n, st));
    else if (n.kind === "queue") runtimes.set(n.id, new QueueRuntime(n, st));
  }
  for (const n of design.nodes) if (n.kind === "client") startClient(n, stats.get(n.id)!);

  const balancers = design.nodes.filter((n): n is LoadBalancerNode => n.kind === "loadBalancer");
  for (const f of scenario.faults ?? []) {
    const rt = runtimes.get(f.node);
    if (!rt) continue;
    if (f.kind === "crash") {
      sim.schedule(f.atMs, () => rt.crash());
      sim.schedule(f.untilMs, () => rt.recover());
      // Load balancers notice after a health-check delay, and only if it's still down then.
      for (const lb of balancers.filter((b) => b.to.includes(f.node))) {
        const lbr = runtimes.get(lb.id) as LoadBalancerRuntime;
        const delay = lb.healthCheckMs ?? 5000;
        if (f.atMs + delay < f.untilMs) {
          sim.schedule(f.atMs + delay, () => lbr.markDown(f.node, true));
          sim.schedule(f.untilMs + delay, () => lbr.markDown(f.node, false));
        }
      }
    } else {
      sim.schedule(f.atMs, () => rt.setSlow(f.factor ?? 10));
      sim.schedule(f.untilMs, () => rt.setSlow(1));
    }
  }

  sim.run(durationMs);
  for (const rt of runtimes.values()) rt.finish();

  // ---- Results ----

  // Charts and block stats describe the window itself, so take them now.
  const clientSeries = new Map(clients.map((cs) => [cs, { sent: [...cs.series.sent], ok: [...cs.series.ok], failed: [...cs.series.failed], p50: cs.perBucket.map((h) => h.quantile(0.5)), p99: cs.perBucket.map((h) => h.quantile(0.99)) }]));
  const nodes: Record<string, NodeResult> = {};
  for (const n of design.nodes) {
    const st = stats.get(n.id)!;
    const busy = st.busy.averages();
    const workers = n.kind === "service" ? n.workers : n.kind === "queue" ? n.consumers : 0;
    nodes[n.id] = {
      id: n.id,
      kind: n.kind,
      label: n.label ?? n.id,
      series: { arrivals: [...st.series.arrivals], completed: [...st.series.completed], rejected: [...st.series.rejected], failed: [...st.series.failed], hits: [...st.series.hits], misses: [...st.series.misses], queue: st.queue.averages(), busy },
      totals: { ...st.totals },
      utilisation: workers ? busy.reduce((a, b) => a + b, 0) / (busy.length * workers) : 0,
      maxQueue: st.maxQueue,
      latency: summarise(st.latency),
    };
  }
  // A request sent near the end may still be waiting (for its timeout, or a
  // retry) when the window closes. It was sent, so it must count as ok or
  // failed: let those finish, with no new arrivals, or the failure rate would
  // leave out exactly the slowest failures. Anything still unanswered after
  // DRAIN_MS never got an answer, which counts as a timeout.
  const unanswered = () => clients.reduce((a, cs) => a + cs.pending, 0);
  const drainUntil = durationMs + DRAIN_MS;
  while (unanswered() > 0 && sim.pending > 0 && sim.now < drainUntil) sim.run(Math.min(drainUntil, sim.now + 250));
  for (const cs of clients) {
    cs.failed.timeout += cs.pending;
    cs.pending = 0;
  }

  const measured = Math.max(1, durationMs - warmup) / 1000;
  const clientResults: Record<string, ClientResult> = {};
  for (const cs of clients) {
    clientResults[cs.n.id] = {
      id: cs.n.id,
      label: cs.n.label ?? cs.n.id,
      sent: cs.sent,
      ok: cs.ok,
      failed: cs.failed,
      goodputRps: cs.ok / measured,
      latency: summarise(cs.latency),
      series: clientSeries.get(cs)!,
    };
  }

  return {
    engineVersion: ENGINE_VERSION,
    durationMs,
    bucketMs: B,
    warmupMs: warmup,
    times: Array.from({ length: nb }, (_, i) => i * B),
    nodes,
    clients: clientResults,
    events: sim.processed,
  };
}
