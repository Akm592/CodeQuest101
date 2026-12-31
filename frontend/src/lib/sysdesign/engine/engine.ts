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
// - A request turned away by a rate limiter is "throttled": refused on purpose,
//   so it is counted apart from failures, all the way back to the user.
// - A server that asks an LLM is free to do other work while it waits: the
//   answer takes seconds, and real chat servers wait without holding a worker.
//   A serverless function does hold its copy, and pays for it.
// - A circuit breaker sits with the caller: while it is open, calls fail at once
//   and nothing is sent, so the caller's workers stop waiting and the callee
//   gets room to recover.
// - A CDN starts the run as earlier traffic left it, since copies kept for an
//   hour can't fill up in 30 seconds. Each file is there or not at random, at
//   the odds its popularity gives, and from then on it is simulated.
// - "Goodput" counts only requests that succeeded in time; throughput counts
//   everything a component finished, useful or not.
// - Each source of randomness has its own seeded stream, so changing one part
//   of a design doesn't reshuffle the traffic: two designs see the same users.

import { gaussian } from "../../ml/random";
import { Cache } from "../cache";
import { Sim, Zipf, exponential, seededRng, type Rng } from "../sim";
import { LogHistogram } from "./histogram";
import {
  BREAKER_WINDOW,
  callsFor,
  CDN_MS,
  ENGINE_VERSION,
  FILE_MS,
  fileKbBehind,
  leadsTo,
  LLM_MODELS,
  llmRate,
  PAGE_KB,
  PASSAGE_TOKENS,
  REPEAT_SHARE,
  SEARCH_MS,
  validateDesign,
  type CacheNode,
  type CallSpec,
  type CdnNode,
  type ClientNode,
  type Design,
  type Dist,
  type FileStoreNode,
  type LlmNode,
  type LoadBalancerNode,
  type NodeKind,
  type QueueNode,
  type RateLimiterNode,
  type Scaling,
  type Scenario,
  type ServiceNode,
  type VectorDbNode,
} from "./types";

export type Outcome = "ok" | "rejected" | "error" | "throttled";
/** Why a request failed. Throttled ones are counted apart. */
export type FailReason = "timeout" | "rejected" | "error";
type EndReason = FailReason | "throttled";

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
  /** Turned away by a rate limiter here or further on. Left out when there were none. */
  throttled?: number;
  /** Auto-scaling groups: servers running on average per time bucket, the most at once, and the average paid for (starting ones too). */
  servers?: { series: number[]; max: number; paid: number };
  /** Serverless functions: calls that had to wait for a new copy to start. */
  coldStarts?: number;
  /** LLM APIs: calls it answered itself and calls over its limit (or while it was down), over the whole run and per time bucket. */
  llm?: LlmResult;
  /** Blocks that sent files out to users: how much, in KB. Left out when none did. */
  sentKb?: number;
  /** Circuit breakers on this service's calls, by the block called: how often each opened, and calls it stopped. */
  breakers?: Record<string, { opened: number; stopped: number }>;
  /** Time from arriving here to answering, for requests after the warm-up. Queues: time a message waited to be handled. */
  latency: LatencySummary;
}

export interface LlmResult {
  served: number;
  refused: number;
  /** How many of the refused came while it was down. */
  whileDown: number;
  /** Tokens in all the prompts it answered. */
  inputTokens: number;
  series: { served: number[]; refused: number[] };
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
  /** Requests turned away by a rate limiter, and per time bucket. Left out when there were none. */
  throttled?: number;
  throttledSeries?: number[];
  /** Successful requests answered without a part that failed, and per time bucket. Left out when there were none. */
  partial?: number;
  partialSeries?: number[];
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
  /** A question asked before: a cache in front of an LLM has its answer. */
  repeat: boolean;
  /** Tokens a search has added to this request's prompts. */
  found?: number;
  /** Asks for a file, not a page. */
  file: boolean;
  /** The block that sends the file out: the first CDN, server or cache on its way to file storage. */
  sender?: string;
  /** Shared by every copy of this request. */
  note: {
    /** A part was left out of the answer. */
    partial: boolean;
    /** Tokens expected from searches that failed. */
    notFound: number;
  };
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

/** Auto-scaling groups look at their load this often, and need this many quiet looks in a row before letting a server go. */
const SCALE_CHECK_MS = 1000;
const SCALE_IN_CHECKS = 3;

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
    throttled = 0;
    coldStarts = 0;
    /** Auto-scaling groups: servers running, and servers paid for. */
    servers = new TimeAverage(nb, B);
    paid = new TimeAverage(nb, B);
    maxServers = 0;
    sentKb = 0;
    breakers = new Map<string, { opened: number; stopped: number }>();
    llm = { served: 0, refused: 0, whileDown: 0, inputTokens: 0, series: { served: zeros(), refused: zeros() } };
    latency = new LogHistogram();

    /** Count an arrival and return a reply that counts how it ended. */
    arrive(req: Req, reply: Reply): Reply {
      this.series.arrivals[bucket()]++;
      this.totals.arrivals++;
      this.totals.inFlight++;
      const at = sim.now;
      return (o) => {
        this.totals.inFlight--;
        if (o === "throttled") {
          this.throttled++;
          return reply(o);
        }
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
  function caller(from: string, spec: CallSpec): (req: Req, done: (ok: boolean, why: EndReason) => void) => void {
    const rng = stream(seed, `retry:${from}->${spec.to}`);
    const retry = spec.retry;
    const st = stats.get(from)!;
    let tokens = 10;
    const brk = spec.breaker;
    /** The latest calls, true for a failure. */
    let last: boolean[] = [];
    let openUntil: number | null = null;
    let trying = false;
    const counts = { opened: 0, stopped: 0 };
    if (brk) st.breakers.set(spec.to, counts);
    /** `trial`: the one real call let through while open. Others that were sent before it opened no longer matter. */
    const judge = (failed: boolean, trial: boolean) => {
      if (!brk) return;
      if (trial) trying = false;
      else if (openUntil !== null) return;
      if (trial && !failed) {
        openUntil = null;
        last = [];
        return;
      }
      if (!trial) {
        last.push(failed);
        if (last.length > BREAKER_WINDOW) last.shift();
        if (last.length < BREAKER_WINDOW / 2 || last.filter(Boolean).length < brk.failShare * last.length) return;
      }
      if (!trial) counts.opened++;
      openUntil = sim.now + brk.waitMs;
    };
    return (req, done) => {
      let retries = 0;
      const attempt = () => {
        let trial = false;
        if (openUntil !== null) {
          if (trying || sim.now < openUntil) {
            counts.stopped++;
            return done(false, "error");
          }
          trial = trying = true;
        }
        const att: Attempt = { abandoned: false };
        let settled = false;
        const settle = (ok: boolean, why: EndReason) => {
          if (settled) return;
          settled = true;
          judge(!ok, trial);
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
          runtimes.get(spec.to)!.arrive(req, att, (o) => sim.schedule(hop, () => settle(o === "ok", o === "rejected" || o === "throttled" ? o : "error"))),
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

  type Send = ReturnType<typeof caller>;
  /** What a service does for one request: `first` in turn, then `rest`. */
  interface Calls {
    first: Send[];
    rest: Send[];
    /** Tokens the first calls' searches add to the prompts that follow. */
    found: number;
    /** The worker is free while these calls are made. */
    frees: boolean;
  }

  /** A call the answer can do without: when it fails, carry on, and note that a part is missing. */
  const optional =
    (send: Send, passages: number): Send =>
    (req, done) =>
      send(req, (ok, why) => {
        if (!ok) {
          req.note.partial = true;
          req.note.notFound += passages * PASSAGE_TOKENS;
        }
        done(true, why);
      });

  /** A file on its way out to a user, counted at the block that sends it. */
  const sendOut = (id: string, kb: number) => {
    stats.get(id)!.sentKb += kb;
  };
  /** The same request, sent on by this block, if it is the first of its kind on the way to file storage. */
  const via = (req: Req, id: string, files: boolean): Req => (files && req.sender === undefined ? { ...req, sender: id } : req);

  /** Makes a call several times, one after another, stopping at the first failure. */
  const repeated =
    (send: Send, times: number): Send =>
    (req, done) => {
      let left = times;
      const next = () => send(req, (ok, why) => (ok && --left > 0 ? next() : done(ok, why)));
      next();
    };

  /** Passages a search through `id` brings back: the most any vector database behind it gives. */
  const passagesFrom = (id: string): number => {
    const found = design.nodes.filter((n): n is VectorDbNode => n.kind === "vectorDb" && leadsTo({ nodes: design.nodes.filter((x) => x.kind !== "vectorDb" || x.id === n.id) }, id, "vectorDb"));
    return Math.max(0, ...found.map((n) => n.passages));
  };

  // ---- Components ----

  class ServiceRuntime implements Runtime {
    private busy = 0;
    private queue: { req: Req; att: Attempt; reply: Reply; epoch: number }[] = [];
    private head = 0;
    private crashed = false;
    private slow = 1;
    private epoch = 0;
    /** Auto-scaling groups: servers running, servers starting, and quiet seconds in a row. */
    private servers = 0;
    private starting = 0;
    private quiet = 0;
    /** Work in progress summed over time since the last check. */
    private heldArea = 0;
    private heldAt = 0;
    private checkedAt = 0;
    /** Serverless: copies started, idle or busy. */
    private copies = 0;
    private readonly rng: Rng;
    /** The calls a read makes, and the calls a write makes. */
    private readonly calls: Record<"read" | "write" | "readFile" | "writeFile", Calls>;
    private readonly files: boolean;

    constructor(
      private readonly n: ServiceNode,
      private readonly st: NodeStats,
    ) {
      this.rng = stream(seed, `service:${n.id}`);
      const all = (n.calls ?? []).map((c) => {
        const llm = leadsTo(design, c.to, "llm");
        const send = caller(n.id, c);
        const times = leadsTo(design, c.to, "llm", true) ? (n.llmCalls ?? 1) : 1;
        const passages = llm ? 0 : passagesFrom(c.to);
        const every = times > 1 ? repeated(send, times) : send;
        return { spec: c, llm, passages, send: c.fallback ? optional(every, passages) : every };
      });
      this.files = leadsTo(design, n.id, "fileStore");
      const plan = (op: "read" | "write", file: boolean): Calls => {
        const wanted = callsFor(design, n, op, file);
        const mine = all.filter((c) => wanted.includes(c.spec));
        const asks = mine.some((c) => c.llm);
        // What a search finds goes into the prompt, so searches always come before the LLM.
        const first = asks ? mine.filter((c) => c.passages) : [];
        return { first: first.map((c) => c.send), rest: mine.filter((c) => !first.includes(c)).map((c) => c.send), found: first.reduce((a, c) => a + c.passages, 0) * PASSAGE_TOKENS, frees: asks && !n.serverless };
      };
      this.calls = { read: plan("read", false), write: plan("write", false), readFile: plan("read", true), writeFile: plan("write", true) };
      if (n.scale) {
        this.servers = n.scale.min;
        this.countServers();
        sim.schedule(SCALE_CHECK_MS, () => this.resize(n.scale!));
      }
    }

    /** Requests it can work on at once now. */
    private get limit() {
      return this.n.scale ? this.n.workers * this.servers : this.n.workers;
    }

    private countServers() {
      this.st.servers.set(sim.now, this.servers);
      this.st.paid.set(sim.now, this.servers + this.starting);
      this.st.maxServers = Math.max(this.st.maxServers, this.servers);
    }

    /** Call before the work in hand changes, so the average since the last check is exact. */
    private measure() {
      if (!this.n.scale) return;
      this.heldArea += (this.busy + this.waiting) * (sim.now - this.heldAt);
      this.heldAt = sim.now;
    }

    private resize(s: Scaling) {
      this.measure();
      const held = this.heldArea / Math.max(1, sim.now - this.checkedAt);
      this.heldArea = 0;
      this.checkedAt = sim.now;
      const want = Math.min(s.max, Math.max(s.min, Math.ceil(held / (this.n.workers * s.targetUtil))));
      const have = this.servers + this.starting;
      if (want > have) {
        const add = want - have;
        this.starting += add;
        sim.schedule(s.startMs, () => {
          this.starting -= add;
          this.servers += add;
          this.countServers();
          this.pump();
        });
      }
      this.quiet = want < have ? this.quiet + 1 : 0;
      // Servers it lets go finish what they are doing: no new work starts until there is room again.
      if (this.quiet >= SCALE_IN_CHECKS && this.servers > s.min) this.servers--;
      this.countServers();
      if (sim.now + SCALE_CHECK_MS < durationMs) sim.schedule(SCALE_CHECK_MS, () => this.resize(s));
    }

    private get waiting() {
      return this.queue.length - this.head;
    }

    arrive(req: Req, att: Attempt, reply: Reply) {
      const answer = this.st.arrive(req, reply);
      if (this.crashed) return answer("error");
      const job = { req, att, reply: answer, epoch: this.epoch };
      this.measure();
      if (this.busy < this.limit) this.start(job);
      else if (this.n.serverless) answer("rejected");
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
      let cold = 0;
      if (this.n.serverless && this.busy > this.copies) {
        this.copies++;
        this.st.coldStarts++;
        cold = this.n.serverless.coldMs;
      }
      sim.schedule(cold + sample(this.n.service, this.rng) * this.slow, () => {
        let holding = true;
        const end = (ok: boolean, why?: EndReason) => this.end(job, ok, why, holding);
        // A crash while the job was running lost it: it calls nothing further on.
        if (job.epoch !== this.epoch) return end(false);
        const { first, rest, found, frees } = this.calls[job.req.file ? (job.req.write ? "writeFile" : "readFile") : job.req.write ? "write" : "read"];
        const asked = via(job.req, this.n.id, this.files);
        if (!first.length && !rest.length) return end(true);
        if (frees) {
          holding = false;
          this.free();
        }
        const inTurn = (calls: Send[], req: Req, then: () => void) => {
          let i = 0;
          const next = (): void => (i === calls.length ? then() : calls[i++](req, (ok, why) => (ok ? next() : end(false, why))));
          next();
        };
        const others = () => {
          const got = Math.max(0, found - asked.note.notFound);
          const req = got ? { ...asked, found: (asked.found ?? 0) + got } : asked;
          if (!this.n.parallel) return inTurn(rest, req, () => end(true));
          let left = rest.length;
          let allOk = true;
          let cause: EndReason | undefined;
          for (const c of rest)
            c(req, (ok, why) => {
              allOk &&= ok;
              if (!ok) cause ??= why;
              if (--left === 0) end(allOk, cause);
            });
        };
        if (first.length) inTurn(first, asked, others);
        else others();
      });
    }

    /** A worker is done with a job, or done with its own part of one that now waits for an LLM. */
    private free() {
      this.measure();
      this.busy--;
      this.st.busy.set(sim.now, this.busy);
      this.pump();
    }

    private end(job: { reply: Reply; epoch: number }, ok: boolean, why: EndReason | undefined, holding: boolean) {
      if (holding) {
        this.measure();
        this.busy--;
        this.st.busy.set(sim.now, this.busy);
      }
      // A crash while the job was running loses it.
      const kept = job.epoch === this.epoch;
      job.reply(kept && ok ? "ok" : kept && why === "throttled" ? "throttled" : "error");
      this.pump();
    }

    private pump() {
      while (this.busy < this.limit && this.waiting > 0) {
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
      this.measure();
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
      this.st.servers.advance(sim.now);
      this.st.paid.advance(sim.now);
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
          if (pool.length === 1) return a;
          // Two different servers: comparing one with itself would be a plain random pick.
          const other = Math.floor(this.rng() * (pool.length - 1));
          const b = pool[other] === a ? pool[pool.length - 1] : pool[other];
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
    /**
     * In front of an LLM it keeps answers by question, filled by earlier
     * traffic: a run has too few questions to fill it. Null for other caches.
     */
    private answers: boolean | null;
    /** The size of the files it keeps, if there is file storage behind it. */
    private readonly fileKb: number | null;

    constructor(
      private readonly n: CacheNode,
      private readonly st: NodeStats,
    ) {
      this.answers = leadsTo(design, n.call.to, "llm") ? true : null;
      this.fileKb = fileKbBehind(design, n.id);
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
        return this.send(req, (ok, why) => {
          if (hasKey) this.cache.delete(req.key);
          done(ok ? "ok" : why === "throttled" ? why : "error");
        });
      }
      if (!this.crashed && (this.answers === null ? hasKey && this.cache.get(req.key, sim.now).hit : this.answers && req.repeat)) {
        this.st.count("hits");
        // Something further back sends it out: a CDN pays for its own, and nothing from its servers.
        if (this.fileKb && !(runtimes.get(req.sender ?? "") instanceof CdnRuntime)) sendOut(req.sender ?? this.n.id, this.fileKb);
        return sim.schedule(this.n.hitMs * this.slow, () => done("ok"));
      }
      this.st.count("misses");
      sim.schedule(this.n.hitMs * this.slow, () =>
        this.send(via(req, this.n.id, this.fileKb !== null), (ok, why) => {
          if (ok && hasKey && !this.crashed) this.cache.set(req.key, true, sim.now);
          done(ok ? "ok" : why === "throttled" ? why : "error");
        }),
      );
    }

    /** A crashed cache is gone: everything misses, and it comes back empty. */
    crash() {
      this.crashed = true;
      if (this.answers) this.answers = false;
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

  class RateLimiterRuntime implements Runtime {
    private tokens: number;
    private filledAt = 0;
    private inFlight = 0;
    private readonly size: number;
    private readonly send: ReturnType<typeof caller>;

    constructor(
      private readonly n: RateLimiterNode,
      private readonly st: NodeStats,
    ) {
      // The bucket must hold one whole token, or nothing would ever get through.
      this.size = Math.max(1, n.burst);
      this.tokens = this.size;
      this.send = caller(n.id, n.call);
    }

    arrive(req: Req, _att: Attempt, reply: Reply) {
      const answer = this.st.arrive(req, reply);
      this.tokens = Math.min(this.size, this.tokens + ((sim.now - this.filledAt) * this.n.rps) / 1000);
      this.filledAt = sim.now;
      if (this.tokens < 1) return answer("throttled");
      this.tokens--;
      this.st.busy.set(sim.now, ++this.inFlight);
      this.send(req, (ok, why) => {
        this.st.busy.set(sim.now, --this.inFlight);
        answer(ok ? "ok" : why === "timeout" ? "error" : why);
      });
    }

    crash() {}
    recover() {}
    setSlow() {}
    finish() {
      this.st.busy.advance(sim.now);
    }
  }

  class LlmRuntime implements Runtime {
    /** Calls it could take right now. */
    private room: number;
    private readonly most: number;
    private readonly rate: number;
    private filledAt = 0;
    private down = false;
    private slow = 1;
    private inFlight = 0;
    private readonly rng: Rng;
    private readonly backup: Send | null;

    constructor(
      private readonly n: LlmNode,
      private readonly st: NodeStats,
    ) {
      this.rate = llmRate(n);
      // One second's worth, and always at least one whole call.
      this.most = Math.max(1, this.rate);
      this.room = this.most;
      this.rng = stream(seed, `llm:${n.id}`);
      this.backup = n.call.to ? caller(n.id, n.call) : null;
    }

    arrive(req: Req, _att: Attempt, reply: Reply) {
      const answer = this.st.arrive(req, reply);
      this.room = Math.min(this.most, this.room + ((sim.now - this.filledAt) * this.rate) / 1000);
      this.filledAt = sim.now;
      if (this.down || this.room < 1) {
        this.st.llm.refused++;
        if (this.down) this.st.llm.whileDown++;
        this.st.llm.series.refused[bucket()]++;
        if (this.backup) return this.backup(req, (ok, why) => answer(ok ? "ok" : why === "timeout" ? "error" : why));
        return answer(this.down ? "error" : "rejected");
      }
      this.room--;
      this.st.llm.served++;
      this.st.llm.series.served[bucket()]++;
      this.st.llm.inputTokens += this.n.promptTokens + (req.found ?? 0);
      this.st.busy.set(sim.now, ++this.inFlight);
      const m = LLM_MODELS[this.n.model];
      sim.schedule(sample({ kind: "lognormal", meanMs: m.firstMs + (this.n.answerTokens / m.tokensPerSec) * 1000, cv: 0.3 }, this.rng) * this.slow, () => {
        this.st.busy.set(sim.now, --this.inFlight);
        answer("ok");
      });
    }

    /** Down: it takes no new calls. Answers already being written still arrive. */
    crash() {
      this.down = true;
    }
    recover() {
      this.down = false;
    }
    setSlow(f: number) {
      this.slow = f;
    }
    finish() {
      this.st.busy.advance(sim.now);
    }
  }

  class VectorDbRuntime implements Runtime {
    private down = false;
    private slow = 1;
    private readonly rng: Rng;

    constructor(
      n: VectorDbNode,
      private readonly st: NodeStats,
    ) {
      this.rng = stream(seed, `search:${n.id}`);
    }

    arrive(req: Req, _att: Attempt, reply: Reply) {
      const answer = this.st.arrive(req, reply);
      if (this.down) return answer("error");
      sim.schedule(sample({ kind: "exp", meanMs: SEARCH_MS }, this.rng) * this.slow, () => answer("ok"));
    }
    crash() {
      this.down = true;
    }
    recover() {
      this.down = false;
    }
    setSlow(f: number) {
      this.slow = f;
    }
    finish() {}
  }

  class CdnRuntime implements Runtime {
    private down = false;
    private slow = 1;
    private inFlight = 0;
    /** When each file's copy runs out. A file not looked at yet has no entry. */
    private readonly until = new Map<number, number>();
    private readonly rng: Rng;
    private readonly send: Send;
    private readonly kb: number;
    private readonly askers: { perMs: number; share: (key: number) => number }[];

    constructor(
      private readonly n: CdnNode,
      private readonly st: NodeStats,
    ) {
      this.rng = stream(seed, `cdn:${n.id}`);
      this.send = caller(n.id, n.call);
      this.kb = fileKbBehind(design, n.id) ?? PAGE_KB;
      this.askers = design.nodes.flatMap((c) => {
        if (c.kind !== "client" || !c.keys || !leadsTo({ nodes: design.nodes.filter((x) => x.kind !== "cdn" || x.id === n.id) }, c.id, "cdn")) return [];
        const { count, skew } = c.keys;
        let total = 0;
        for (let k = 1; k <= count; k++) total += 1 / k ** skew;
        return [{ perMs: (c.rps * (1 - (c.writeShare ?? 0))) / 1000, share: (key: number) => (key < count ? 1 / (key + 1) ** skew / total : 0) }];
      });
    }

    /** Whether earlier traffic left a copy: with requests coming at random, a file asked for `r` times while a copy lasts has one r / (1 + r) of the time. */
    private runsOut(key: number): number {
      const known = this.until.get(key);
      if (known !== undefined) return known;
      const r = this.askers.reduce((a, c) => a + c.perMs * c.share(key), 0) * this.n.keepMs;
      const there = this.rng() < r / (1 + r);
      const at = there ? this.rng() * this.n.keepMs : 0;
      this.until.set(key, at);
      return at;
    }

    arrive(req: Req, _att: Attempt, reply: Reply) {
      const answer = this.st.arrive(req, reply);
      if (this.down) return answer("error");
      this.st.busy.set(sim.now, ++this.inFlight);
      const done = (o: Outcome) => {
        this.st.busy.set(sim.now, --this.inFlight);
        answer(o);
      };
      const took = sample({ kind: "lognormal", meanMs: CDN_MS, cv: 0.3 }, this.rng) * this.slow;
      // An upload is passed on. The copy stays as it was: a CDN isn't told that a file changed.
      if (req.write) return sim.schedule(took, () => this.send(via(req, this.n.id, true), (ok, why) => done(ok ? "ok" : why === "throttled" ? why : "error")));
      const hit = req.key >= 0 && this.runsOut(req.key) > sim.now;
      this.st.count(hit ? "hits" : "misses");
      const out = () => {
        sendOut(this.n.id, this.kb);
        // A server that fetches through a CDN still sends the file on to the user itself.
        if (hit && req.sender !== undefined && !(runtimes.get(req.sender) instanceof CdnRuntime)) sendOut(req.sender, this.kb);
        done("ok");
      };
      if (hit) return sim.schedule(took, out);
      sim.schedule(took, () =>
        this.send(via(req, this.n.id, true), (ok, why) => {
          if (!ok) return done(why === "throttled" ? why : "error");
          if (req.key >= 0) this.until.set(req.key, sim.now + this.n.keepMs);
          out();
        }),
      );
    }

    crash() {
      this.down = true;
    }
    recover() {
      this.down = false;
    }
    setSlow(f: number) {
      this.slow = f;
    }
    finish() {
      this.st.busy.advance(sim.now);
    }
  }

  class FileStoreRuntime implements Runtime {
    private down = false;
    private slow = 1;
    private readonly rng: Rng;

    constructor(
      private readonly n: FileStoreNode,
      private readonly st: NodeStats,
    ) {
      this.rng = stream(seed, `files:${n.id}`);
    }

    arrive(req: Req, _att: Attempt, reply: Reply) {
      const answer = this.st.arrive(req, reply);
      if (this.down) return answer("error");
      sim.schedule(sample({ kind: "lognormal", meanMs: FILE_MS, cv: 0.3 }, this.rng) * this.slow, () => {
        // Counted as writes and reads, which are priced apart.
        this.st.count(req.write ? "misses" : "hits");
        if (!req.write && !(runtimes.get(req.sender ?? "") instanceof CdnRuntime)) sendOut(req.sender ?? this.n.id, this.n.fileKb);
        answer("ok");
      });
    }
    crash() {
      this.down = true;
    }
    recover() {
      this.down = false;
    }
    setSlow(f: number) {
      this.slow = f;
    }
    finish() {}
  }

  // ---- Clients ----

  interface ClientState {
    n: ClientNode;
    sent: number;
    ok: number;
    failed: Record<FailReason, number>;
    throttled: number;
    throttledSeries: number[];
    partial: number;
    partialSeries: number[];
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
    const again = stream(seed, `repeat:${n.id}`);
    const zipf = n.keys ? new Zipf(n.keys.count, n.keys.skew) : null;
    const send = caller(n.id, n.call);
    const cs: ClientState = {
      n,
      sent: 0,
      ok: 0,
      failed: { timeout: 0, rejected: 0, error: 0 },
      throttled: 0,
      throttledSeries: zeros(),
      partial: 0,
      partialSeries: zeros(),
      pending: 0,
      latency: new LogHistogram(),
      perBucket: Array.from({ length: nb }, () => new LogHistogram(0.02)),
      series: { sent: zeros(), ok: zeros(), failed: zeros() },
    };
    clients.push(cs);

    const fire = () => {
      const req: Req = { key: zipf ? zipf.sample(keys) : -1, write: mix() < (n.writeShare ?? 0), startedAt: sim.now, counted: sim.now >= warmup, repeat: again() < REPEAT_SHARE, file: !!n.files, note: { partial: false, notFound: 0 } };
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
          if (req.note.partial) cs.partialSeries[b]++;
          cs.perBucket[b].add(sim.now - req.startedAt);
          st.series.completed[b]++;
          st.totals.completed++;
          if (req.counted) {
            cs.ok++;
            if (req.note.partial) cs.partial++;
            cs.latency.add(sim.now - req.startedAt);
          }
        } else if (why === "throttled") {
          cs.throttledSeries[b]++;
          st.throttled++;
          if (req.counted) cs.throttled++;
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
    else if (n.kind === "rateLimiter") runtimes.set(n.id, new RateLimiterRuntime(n, st));
    else if (n.kind === "llm") runtimes.set(n.id, new LlmRuntime(n, st));
    else if (n.kind === "vectorDb") runtimes.set(n.id, new VectorDbRuntime(n, st));
    else if (n.kind === "cdn") runtimes.set(n.id, new CdnRuntime(n, st));
    else if (n.kind === "fileStore") runtimes.set(n.id, new FileStoreRuntime(n, st));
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
  const clientSeries = new Map(clients.map((cs) => [cs, { sent: [...cs.series.sent], ok: [...cs.series.ok], failed: [...cs.series.failed], throttled: [...cs.throttledSeries], partial: [...cs.partialSeries], p50: cs.perBucket.map((h) => h.quantile(0.5)), p99: cs.perBucket.map((h) => h.quantile(0.99)) }]));
  const nodes: Record<string, NodeResult> = {};
  for (const n of design.nodes) {
    const st = stats.get(n.id)!;
    const busy = st.busy.averages();
    const workers = n.kind === "service" ? n.workers : n.kind === "queue" ? n.consumers : 0;
    const servers = n.kind === "service" && n.scale ? st.servers.averages() : null;
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    nodes[n.id] = {
      id: n.id,
      kind: n.kind,
      label: n.label ?? n.id,
      series: { arrivals: [...st.series.arrivals], completed: [...st.series.completed], rejected: [...st.series.rejected], failed: [...st.series.failed], hits: [...st.series.hits], misses: [...st.series.misses], queue: st.queue.averages(), busy },
      totals: { ...st.totals },
      // A group that lets a server go may still be finishing its work: never show more than all busy.
      utilisation: workers ? (servers ? Math.min(1, sum(busy) / (sum(servers) * workers)) : sum(busy) / (busy.length * workers)) : 0,
      maxQueue: st.maxQueue,
      ...(st.throttled ? { throttled: st.throttled } : {}),
      ...(servers ? { servers: { series: servers, max: st.maxServers, paid: sum(st.paid.averages()) / nb } } : {}),
      ...(n.kind === "service" && n.serverless ? { coldStarts: st.coldStarts } : {}),
      ...(n.kind === "llm" ? { llm: { ...st.llm, series: { served: [...st.llm.series.served], refused: [...st.llm.series.refused] } } } : {}),
      ...(st.sentKb ? { sentKb: st.sentKb } : {}),
      ...(st.breakers.size ? { breakers: Object.fromEntries([...st.breakers].map(([to, b]) => [to, { ...b }])) } : {}),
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
  // A chat can ask an LLM several times over many seconds: count, and bill, the calls its last requests made after the window too.
  for (const r of Object.values(nodes)) if (r.llm) r.llm = { ...stats.get(r.id)!.llm, series: r.llm.series };

  const measured = Math.max(1, durationMs - warmup) / 1000;
  const clientResults: Record<string, ClientResult> = {};
  for (const cs of clients) {
    const { throttled: throttledSeries, partial: partialSeries, ...series } = clientSeries.get(cs)!;
    clientResults[cs.n.id] = {
      id: cs.n.id,
      label: cs.n.label ?? cs.n.id,
      sent: cs.sent,
      ok: cs.ok,
      failed: cs.failed,
      goodputRps: cs.ok / measured,
      latency: summarise(cs.latency),
      ...(cs.throttled || throttledSeries.some(Boolean) ? { throttled: cs.throttled, throttledSeries } : {}),
      ...(cs.partial || partialSeries.some(Boolean) ? { partial: cs.partial, partialSeries } : {}),
      series,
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
