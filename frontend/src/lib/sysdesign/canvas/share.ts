// Share links for a canvas design: URL-safe base64 JSON. Anything read from a
// link is untrusted, so it is checked block by block and every number is
// clamped to the same ranges as the settings panel before it reaches the
// simulator (a link asking for a million requests a second would freeze the page).

import type { Policy } from "../cache";
import type { CallSpec, DesignNode, LbPolicy } from "../engine/types";
import { LIMITS } from "../playground/config";
import { jumpPeak, jumpSteps, jumpTimes, KEEP_TIMES, type BlockFault, type CanvasDesign, type XY } from "./model";

export const MAX_BLOCKS = 40;

/** Ranges for the settings the canvas exposes beyond v1's knobs. */
export const CANVAS_LIMITS = {
  ...LIMITS,
  workers: [1, 64, 1],
  serviceMs: [1, 500, 1],
  queueCapacity: [10, 10_000, 10],
  consumers: [1, 64, 1],
  hitMs: [0, 20, 1],
  queueCap: [0, 1000, 10],
  retryBudget: [0.05, 1, 0.05],
  groupServers: [1, 20, 1],
  targetUtil: [0.4, 0.9, 0.05],
  startMs: [1000, 10_000, 1000],
  functionCalls: [10, 1000, 10],
  coldMs: [100, 2000, 100],
  limitRps: [10, 5000, 10],
  burst: [0, 1000, 10],
  llmCalls: [1, 10, 1],
  requestsPerMin: [100, 4000, 100],
  outputPerMin: [50_000, 2_000_000, 50_000],
  promptTokens: [100, 4000, 100],
  answerTokens: [50, 1000, 50],
  vectorGb: [1, 50, 1],
  passages: [1, 10, 1],
  storedGb: [100, 5000, 100],
  fileKb: [10, 5000, 10],
  breakerShare: [0.1, 0.9, 0.1],
  breakerWaitMs: [1000, 10_000, 1000],
  /** Beside an LLM: chats are few, and each takes many seconds. */
  chatRps: [1, 500, 1],
  chatTimeoutMs: [1000, 60_000, 1000],
} as const;

const toB64 = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64 = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

export function encodeCanvas(cd: CanvasDesign): string {
  const positions = Object.fromEntries(Object.entries(cd.positions).map(([id, p]) => [id, { x: Math.round(p.x), y: Math.round(p.y) }]));
  return toB64(JSON.stringify({ v: 1, d: cd.design, p: positions, f: cd.faults }));
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, [lo, hi]: readonly [number, number, number], fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);
const str = (v: unknown, max = 40) => (typeof v === "string" ? v.slice(0, max) : undefined);
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const LB_POLICIES: LbPolicy[] = ["roundRobin", "random", "leastOutstanding", "powerOfTwo"];
const CACHE_POLICIES: Policy[] = ["lru", "lfu", "fifo"];

function call(v: unknown): CallSpec {
  const c = isObj(v) ? v : {};
  const to = typeof c.to === "string" && (c.to === "" || ID.test(c.to)) ? c.to : "";
  const out: CallSpec = { to };
  if (c.timeoutMs !== undefined) out.timeoutMs = num(c.timeoutMs, [LIMITS.timeoutMs[0], CANVAS_LIMITS.chatTimeoutMs[1], 0], 2000);
  if (isObj(c.retry)) {
    out.retry = { max: Math.round(num(c.retry.max, LIMITS.retries, 0)), baseMs: 50, capMs: 1000, jitter: true };
    if (c.retry.budget !== undefined) out.retry.budget = num(c.retry.budget, CANVAS_LIMITS.retryBudget, 0.1);
  }
  if (c.on === "read" || c.on === "write") out.on = c.on;
  if (isObj(c.breaker)) out.breaker = { failShare: num(c.breaker.failShare, CANVAS_LIMITS.breakerShare, 0.5), waitMs: num(c.breaker.waitMs, CANVAS_LIMITS.breakerWaitMs, 2000) };
  if (c.fallback === true) out.fallback = true;
  return out;
}

function block(v: unknown): DesignNode | null {
  if (!isObj(v) || typeof v.id !== "string" || !ID.test(v.id)) return null;
  const base = { id: v.id, ...(str(v.label) ? { label: str(v.label) } : {}) };
  const L = CANVAS_LIMITS;
  switch (v.kind) {
    case "client": {
      const rps = num(v.rps, [L.chatRps[0], L.rps[1], 0], 200);
      // Only the traffic jump the settings offer; any other change over time is a challenge's own.
      const steps = Array.isArray(v.steps) && v.steps.every((s) => isObj(s) && Number.isFinite(s.atMs) && Number.isFinite(s.rps)) ? (v.steps as { atMs: number; rps: number }[]) : undefined;
      const jump = jumpPeak(steps) === null ? undefined : jumpSteps(rps, jumpTimes(rps, steps));
      return { ...base, kind: "client", rps, ...(jump ? { steps: jump } : {}), writeShare: num(v.writeShare, [0, 0.5, 0], 0.1), keys: { count: 10_000, skew: 1 }, ...(v.files === true ? { files: true } : {}), call: call(v.call) };
    }
    case "loadBalancer":
      return { ...base, kind: "loadBalancer", policy: LB_POLICIES.includes(v.policy as LbPolicy) ? (v.policy as LbPolicy) : "leastOutstanding", to: Array.isArray(v.to) ? v.to.filter((t): t is string => typeof t === "string" && ID.test(t)) : [], healthCheckMs: 3000 };
    case "service": {
      const ms = isObj(v.service) ? num(v.service.meanMs, L.serviceMs, 20) : 20;
      const fn = isObj(v.serverless) ? { serverless: { coldMs: num(v.serverless.coldMs, L.coldMs, 400) } } : null;
      const min = isObj(v.scale) ? Math.round(num(v.scale.min, L.groupServers, 2)) : 1;
      const group =
        !fn && isObj(v.scale) ? { scale: { min, max: Math.max(min, Math.round(num(v.scale.max, L.groupServers, 6))), targetUtil: num(v.scale.targetUtil, L.targetUtil, 0.7), startMs: num(v.scale.startMs, L.startMs, 4000) } } : null;
      return {
        ...base,
        kind: "service",
        workers: Math.round(fn ? num(v.workers, L.functionCalls, 100) : num(v.workers, L.workers, 4)),
        service: { kind: "exp", meanMs: ms },
        calls: Array.isArray(v.calls) ? v.calls.slice(0, 8).map(call) : [],
        ...(v.parallel === true ? { parallel: true } : {}),
        ...(v.queueCap !== undefined ? { queueCap: Math.round(num(v.queueCap, L.queueCap, 100)) } : {}),
        ...(fn ?? group ?? {}),
        ...(v.llmCalls !== undefined ? { llmCalls: Math.round(num(v.llmCalls, L.llmCalls, 1)) } : {}),
      };
    }
    case "cache":
      return { ...base, kind: "cache", capacity: Math.round(num(v.capacity, L.cacheSize, 1000)), policy: CACHE_POLICIES.includes(v.policy as Policy) ? (v.policy as Policy) : "lru", hitMs: num(v.hitMs, L.hitMs, 1), call: call(v.call) };
    case "queue":
      return { ...base, kind: "queue", capacity: Math.round(num(v.capacity, L.queueCapacity, 1000)), consumers: Math.round(num(v.consumers, L.consumers, 4)), call: call(v.call) };
    case "rateLimiter":
      return { ...base, kind: "rateLimiter", rps: Math.round(num(v.rps, L.limitRps, 500)), burst: Math.round(num(v.burst, L.burst, 200)), call: call(v.call) };
    case "llm":
      return {
        ...base,
        kind: "llm",
        model: v.model === "small" ? "small" : "large",
        requestsPerMin: Math.round(num(v.requestsPerMin, L.requestsPerMin, 1000)),
        outputPerMin: Math.round(num(v.outputPerMin, L.outputPerMin, 200_000)),
        promptTokens: Math.round(num(v.promptTokens, L.promptTokens, 600)),
        answerTokens: Math.round(num(v.answerTokens, L.answerTokens, 300)),
        call: call(v.call),
      };
    case "vectorDb":
      return { ...base, kind: "vectorDb", gb: Math.round(num(v.gb, L.vectorGb, 2)), passages: Math.round(num(v.passages, L.passages, 3)) };
    case "cdn":
      return { ...base, kind: "cdn", keepMs: KEEP_TIMES.find((k) => k.ms === v.keepMs)?.ms ?? 3_600_000, call: call(v.call) };
    case "fileStore":
      return { ...base, kind: "fileStore", gb: Math.round(num(v.gb, L.storedGb, 500)), fileKb: Math.round(num(v.fileKb, L.fileKb, 200)) };
    default:
      return null;
  }
}

export function decodeCanvas(text: string): CanvasDesign | null {
  try {
    const raw = JSON.parse(fromB64(text));
    if (!isObj(raw) || raw.v !== 1 || !isObj(raw.d) || !Array.isArray(raw.d.nodes)) return null;
    const nodes = raw.d.nodes.slice(0, MAX_BLOCKS).map(block).filter((n): n is DesignNode => !!n);
    const ids = new Set(nodes.map((n) => n.id));
    const positions: Record<string, XY> = {};
    if (isObj(raw.p)) for (const [id, p] of Object.entries(raw.p)) if (ids.has(id) && isObj(p)) positions[id] = { x: num(p.x, [-1e5, 1e5, 1], 0), y: num(p.y, [-1e5, 1e5, 1], 0) };
    const faults: Record<string, BlockFault> = {};
    if (isObj(raw.f)) for (const [id, f] of Object.entries(raw.f)) if (ids.has(id) && (f === "crash" || f === "slow")) faults[id] = f;
    return { design: { nodes }, positions, faults };
  } catch {
    return null;
  }
}
