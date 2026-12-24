// The design a learner builds, as plain data: a list of components and the
// scenario to run them under. The playground's builder and canvas both edit
// this shape, share links carry it, and the engine and the formula preview
// both read it. Times are in milliseconds throughout.

import type { Policy } from "../cache";

/** Bumped whenever a change to the engine could change a run's numbers. Share links carry it. */
export const ENGINE_VERSION = 1;

/** How long one piece of work takes. */
export type Dist =
  /** Exponential: the textbook default, and what the queueing formulas assume. */
  | { kind: "exp"; meanMs: number }
  /** Always exactly the mean. */
  | { kind: "fixed"; meanMs: number }
  /** Mostly near the median with a long slow tail; `cv` is the standard deviation over the mean. */
  | { kind: "lognormal"; meanMs: number; cv: number };

export interface RetryPolicy {
  /** Extra attempts after the first. */
  max: number;
  /** Wait before retry n is min(capMs, baseMs * 2^(n-1)). */
  baseMs: number;
  capMs: number;
  /** "Full jitter": wait a random time between 0 and that. */
  jitter: boolean;
  /**
   * Retry budget as a token bucket: each success earns `budget` tokens (e.g.
   * 0.1), each retry spends one, and the bucket holds at most 10. Retries
   * stop when it is empty, so they stay near `budget` of the traffic.
   */
  budget?: number;
}

/** One call from a component to the next. */
export interface CallSpec {
  to: string;
  /** The caller gives up after this long. The callee keeps working anyway. */
  timeoutMs?: number;
  retry?: RetryPolicy;
  /** Only make this call for reads or for writes. Default: always. */
  on?: "all" | "read" | "write";
  /** Services: stop calling for a while once too many calls fail. */
  breaker?: Breaker;
  /** Services: when this call fails, answer without it instead of failing. */
  fallback?: boolean;
}

/**
 * A circuit breaker on one call. Once `failShare` of the last BREAKER_WINDOW
 * calls failed it opens: calls fail at once, without being sent. After
 * `waitMs` it lets one real call through, and closes again if that one works.
 */
export interface Breaker {
  /** 0..1 */
  failShare: number;
  waitMs: number;
}

/** The breaker judges by this many of the latest calls, and needs at least half of them before it can open. */
export const BREAKER_WINDOW = 20;

interface Base {
  id: string;
  label?: string;
}

export interface ClientNode extends Base {
  kind: "client";
  /** Requests per second, arriving at random (Poisson). */
  rps: number;
  /** Change the rate at these times, for spikes and ramps. */
  steps?: { atMs: number; rps: number }[];
  call: CallSpec;
  /** Share of requests that are writes (0..1). */
  writeShare?: number;
  /** Requests ask for one of `count` keys with Zipf popularity `skew` (0 = uniform). Needed by caches. */
  keys?: { count: number; skew: number };
  /** They ask for files (photos, videos), not pages: see `callsFor`. */
  files?: boolean;
}

export type LbPolicy = "roundRobin" | "random" | "leastOutstanding" | "powerOfTwo";

export interface LoadBalancerNode extends Base {
  kind: "loadBalancer";
  policy: LbPolicy;
  to: string[];
  /** How long it takes to notice a crashed target and stop sending to it. */
  healthCheckMs?: number;
}

/**
 * An auto-scaling group: copies of one server behind a single block, sharing
 * one waiting line. Once a second it sizes itself so that the requests it has
 * in hand (being worked on or waiting) would keep its servers `targetUtil`
 * busy. New servers take `startMs` to start; it lets one go at a time, after
 * three quiet seconds in a row.
 */
export interface Scaling {
  min: number;
  max: number;
  /** 0..1 */
  targetUtil: number;
  startMs: number;
}

/** App server, database, anything that does work: `workers` slots, then a queue. */
export interface ServiceNode extends Base {
  kind: "service";
  workers: number;
  /** Requests waiting beyond this are turned away at once. Default: no limit. */
  queueCap?: number;
  service: Dist;
  /** Downstream calls made after the work, holding the worker until they return. */
  calls?: CallSpec[];
  /** Make the calls at the same time (scatter-gather) instead of one after another. */
  parallel?: boolean;
  /** Skip requests whose caller has already given up, instead of doing wasted work. */
  dropAbandoned?: boolean;
  /** An auto-scaling group: `workers` is then what each server runs. */
  scale?: Scaling;
  /**
   * A serverless function: `workers` is the most calls it runs at once, and
   * calls beyond that are turned away. A call that finds no idle copy starts a
   * new one, which first takes `coldMs`. Copies stay ready for the whole run.
   */
  serverless?: { coldMs: number };
  /** An AI agent: how many times one request asks each LLM it calls, one after another. Default 1. */
  llmCalls?: number;
}

/** Look-aside cache: hits answer at once; misses go to `call.to` and are then stored. Writes delete the key. */
export interface CacheNode extends Base {
  kind: "cache";
  capacity: number;
  policy: Policy;
  ttlMs?: number;
  hitMs: number;
  call: CallSpec;
}

/** Message queue: accepts work at once and hands it to `consumers` that call `call.to`. */
export interface QueueNode extends Base {
  kind: "queue";
  capacity: number;
  consumers: number;
  call: CallSpec;
  /** Time to accept a message. */
  enqueueMs?: number;
  /** A message that fails this many times goes to the dead-letter queue. */
  maxAttempts?: number;
}

/** Token bucket: lets `rps` requests a second through, plus a saved-up `burst`, and turns the rest away at once. */
export interface RateLimiterNode extends Base {
  kind: "rateLimiter";
  rps: number;
  burst: number;
  call: CallSpec;
}

export type LlmModel = "large" | "small";

/** Example speeds: the wait before the first word, then words (tokens) a second. */
export const LLM_MODELS: Record<LlmModel, { name: string; what: string; firstMs: number; tokensPerSec: number }> = {
  large: { name: "Large model", what: "Best answers, slower", firstMs: 1500, tokensPerSec: 75 },
  small: { name: "Small model", what: "Simple answers, faster", firstMs: 600, tokensPerSec: 200 },
};

/**
 * An LLM API run by someone else: any number of calls at once, but only so
 * many a minute. The limit is held second by second, as providers may do, so
 * a sudden burst is refused (429) even when the minute as a whole would fit.
 */
export interface LlmNode extends Base {
  kind: "llm";
  model: LlmModel;
  requestsPerMin: number;
  /** Output tokens a minute. */
  outputPerMin: number;
  /** Tokens in each prompt, before any passages a search adds. */
  promptTokens: number;
  answerTokens: number;
  /** The backup: another LLM that gets the calls this one refuses. `to: ""` for none. */
  call: CallSpec;
}

/** Finds the passages that best match a question. They are added to the prompt of every LLM call that follows. */
export interface VectorDbNode extends Base {
  kind: "vectorDb";
  gb: number;
  passages: number;
}

/**
 * A CDN: copies of files kept close to the people asking. A copy is used for
 * `keepMs`, then fetched again from `call.to`. It isn't told when a file
 * changes, so a write leaves the old copy in use until its time is up.
 */
export interface CdnNode extends Base {
  kind: "cdn";
  keepMs: number;
  call: CallSpec;
}

/** File (object) storage: any number of requests at once, billed by what is stored, read and sent. */
export interface FileStoreNode extends Base {
  kind: "fileStore";
  gb: number;
  /** Size of one file. */
  fileKb: number;
}

/** Example times, said to be so on screen: a CDN's answer, and file storage's. */
export const CDN_MS = 20;
export const FILE_MS = 100;
/** What a CDN sends for each request when no file storage is behind it: a page, an example size. */
export const PAGE_KB = 50;

/** Example numbers, said to be so on screen: tokens in one passage, how long a search takes, and the share of questions asked before. */
export const PASSAGE_TOKENS = 300;
export const SEARCH_MS = 50;
export const REPEAT_SHARE = 0.3;

/** Calls a second the LLM's limits allow. */
export const llmRate = (n: LlmNode) => Math.min(n.requestsPerMin, n.outputPerMin / n.answerTokens) / 60;
/** How long one call takes on average. */
export const llmMs = (n: LlmNode) => LLM_MODELS[n.model].firstMs + (n.answerTokens / LLM_MODELS[n.model].tokensPerSec) * 1000;

export type DesignNode = ClientNode | LoadBalancerNode | ServiceNode | CacheNode | QueueNode | RateLimiterNode | LlmNode | VectorDbNode | CdnNode | FileStoreNode;
export type NodeKind = DesignNode["kind"];

export interface Fault {
  node: string;
  /** crash: refuses all work; slow: every job takes `factor` times longer. */
  kind: "crash" | "slow";
  atMs: number;
  untilMs: number;
  factor?: number;
}

export interface Scenario {
  durationMs: number;
  seed: number;
  /** Width of the time buckets the results are reported in. Default 1000. */
  bucketMs?: number;
  /** One network hop, each way. Default 0.5. */
  hopMs?: number;
  /** Requests that start before this are left out of the summary numbers. Default 0. */
  warmupMs?: number;
  faults?: Fault[];
}

export interface Design {
  nodes: DesignNode[];
}

/** Every component another one calls, in order. */
export function targetsOf(n: DesignNode): string[] {
  switch (n.kind) {
    case "client":
    case "cache":
    case "queue":
    case "rateLimiter":
    case "cdn":
      return [n.call.to];
    case "llm":
      return n.call.to ? [n.call.to] : [];
    case "vectorDb":
    case "fileStore":
      return [];
    case "loadBalancer":
      return n.to;
    case "service":
      return (n.calls ?? []).map((c) => c.to);
  }
}

/**
 * Whether a request arriving at `from` can lead to a block of this kind and
 * wait for it: a queue answers first, so nothing behind one counts. With
 * `direct`, only through blocks that pass a request on, not through a server.
 */
export function leadsTo(design: Design, from: string, kind: NodeKind, direct = false): boolean {
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const go = (id: string): boolean => {
    const n = byId.get(id);
    if (!n || seen.has(id)) return false;
    seen.add(id);
    if (n.kind === kind) return true;
    if (n.kind === "queue" || (direct && n.kind === "service")) return false;
    return targetsOf(n).some(go);
  };
  return go(from);
}

/**
 * The calls a service makes for one kind of request. In a design where some
 * users ask for files, a server makes only the calls each request needs: one
 * for a file goes on towards file storage, and any other leaves file storage
 * alone, even on a server that no longer gets requests for files. Where nobody asks
 * for files, a server makes all its calls every time.
 */
export function callsFor(design: Design, n: ServiceNode, op: "read" | "write", file: boolean): CallSpec[] {
  const mine = (n.calls ?? []).filter((c) => !c.on || c.on === "all" || c.on === op);
  const toFiles = (c: CallSpec) => leadsTo(design, c.to, "fileStore");
  if (file) return mine.some(toFiles) ? mine.filter(toFiles) : mine;
  return design.nodes.some((x) => x.kind === "client" && x.files) ? mine.filter((c) => !toFiles(c)) : mine;
}

/** The size of the files behind this block: the biggest, or null where there is no file storage. */
export function fileKbBehind(design: Design, id: string): number | null {
  const sizes = design.nodes.flatMap((n) => (n.kind === "fileStore" && leadsTo({ nodes: design.nodes.filter((x) => x.kind !== "fileStore" || x.id === n.id) }, id, "fileStore") ? [n.fileKb] : []));
  return sizes.length ? Math.max(...sizes) : null;
}

/** Problems that would stop the design from running, in plain words. Empty when it is fine. */
export function validateDesign(design: Design, scenario?: Scenario): string[] {
  const errors: string[] = [];
  const byId = new Map<string, DesignNode>();
  for (const n of design.nodes) {
    if (byId.has(n.id)) errors.push(`Two components are called "${n.id}".`);
    byId.set(n.id, n);
  }
  const name = (n: DesignNode) => n.label ?? n.id;
  for (const n of design.nodes) {
    for (const t of targetsOf(n)) {
      const target = byId.get(t);
      if (!target) errors.push(`${name(n)} sends to "${t}", which doesn't exist.`);
      else if (target.kind === "client") errors.push(`${name(n)} can't send requests to a client.`);
    }
    if (n.kind === "client" && !(n.rps >= 0)) errors.push(`${name(n)} needs a traffic rate of 0 or more.`);
    if (n.kind === "service" && !(n.workers >= 1)) errors.push(`${name(n)} needs at least one worker.`);
    if (n.kind === "service" && n.scale && !(n.scale.min >= 1 && n.scale.max >= n.scale.min && n.scale.targetUtil > 0)) errors.push(`${name(n)} needs at least one server, and a most that isn't below its fewest.`);
    if (n.kind === "rateLimiter" && !(n.rps > 0 && n.burst >= 0)) errors.push(`${name(n)} needs a limit above 0.`);
    if (n.kind === "service" && !(n.service.meanMs >= 0)) errors.push(`${name(n)} needs a time per request of 0 or more.`);
    if (n.kind === "cdn" && !(n.keepMs > 0)) errors.push(`${name(n)} needs a time to keep copies above 0.`);
    if (n.kind === "fileStore" && !(n.gb >= 0 && n.fileKb > 0)) errors.push(`${name(n)} needs a file size above 0.`);
    if (n.kind === "llm" && !(n.requestsPerMin > 0 && n.outputPerMin > 0 && n.answerTokens > 0)) errors.push(`${name(n)} needs limits and an answer length above 0.`);
    if (n.kind === "loadBalancer" && !n.to.length) errors.push(`${name(n)} has nothing to send to.`);
    if (n.kind === "queue" && !(n.consumers >= 1)) errors.push(`${name(n)} needs at least one consumer.`);
    if (n.kind === "cache" && !(n.capacity >= 0)) errors.push(`${name(n)} needs a size of 0 or more.`);
  }
  if (!errors.length) {
    // Requests must not loop back to a component they already passed through.
    const state = new Map<string, 1 | 2>();
    const visit = (id: string, path: string[]): boolean => {
      if (state.get(id) === 2) return false;
      if (state.get(id) === 1) {
        errors.push(`Requests go round in a loop: ${[...path.slice(path.indexOf(id)), id].map((x) => name(byId.get(x)!)).join(" → ")}.`);
        return true;
      }
      state.set(id, 1);
      for (const t of targetsOf(byId.get(id)!)) if (visit(t, [...path, id])) return true;
      state.set(id, 2);
      return false;
    };
    for (const n of design.nodes) if (visit(n.id, [])) break;
  }
  if (scenario) {
    if (!(scenario.durationMs > 0)) errors.push("The run needs a length.");
    for (const f of scenario.faults ?? []) {
      if (!byId.has(f.node)) errors.push(`A failure is set on "${f.node}", which doesn't exist.`);
      if (!(f.untilMs >= f.atMs)) errors.push(`A failure on ${f.node} ends before it starts.`);
    }
  }
  return errors;
}
