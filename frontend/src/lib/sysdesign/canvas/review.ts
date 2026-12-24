// The AI tutor's review of a canvas run. A canvas can be any graph, so instead
// of the guided builder's fixed tiers it sends every block: its settings,
// where it sends requests, and what the run measured there. The backend turns
// it into a fact sheet (backend/app/llm/playground_review.py).

import { FILE_MS, llmMs, SEARCH_MS, type CallSpec } from "../engine/types";
import type { AnyChallenge } from "./canvasChallenges";
import { RUN_MS } from "../playground/config";
import { MAX_QUESTION, type ReviewPayload } from "../playground/review";
import { checkCanvasGoals, diagnoseCanvas } from "./challenge";
import { asksLlm, linksOf, machineCount, type CanvasDesign } from "./model";
import type { CanvasSummary } from "./run";

export interface CanvasBlockPayload {
  id: string;
  label: string;
  kind: "client" | "loadBalancer" | "service" | "cache" | "queue";
  /**
   * The newer blocks, sent as the closest older `kind` so that a backend
   * without this field still accepts the request.
   */
  variant?: "autoScaling" | "serverless" | "rateLimiter" | "llm" | "vectorDb" | "cdn" | "fileStore";
  min_servers?: number;
  max_servers?: number;
  target_util?: number;
  start_ms?: number;
  cold_ms?: number;
  limit_rps?: number;
  burst?: number;
  /** Users: the rate during a jump in traffic. */
  jump_rps?: number;
  throttled?: number;
  avg_servers?: number;
  cold_starts?: number;
  /** LLM APIs, vector databases, and servers that ask an LLM. */
  model?: "large" | "small";
  requests_per_min?: number;
  output_per_min?: number;
  prompt_tokens?: number;
  answer_tokens?: number;
  llm_calls?: number;
  gb?: number;
  passages?: number;
  llm_served?: number;
  llm_refused?: number;
  /** Users who ask for files, CDNs and file storage. */
  asks_files?: boolean;
  keep_s?: number;
  file_kb?: number;
  sent_mb?: number;
  /** Services: ids of the blocks called through a circuit breaker, or that the answer can do without. */
  breaker_to?: string[];
  optional_to?: string[];
  breaker_stopped?: number;
  role?: "app" | "db";
  sends_to: string[];
  rps?: number;
  write_pct?: number;
  timeout_ms?: number;
  retries?: number;
  lb_policy?: string;
  workers?: number;
  ms?: number;
  capacity?: number;
  cache_policy?: string;
  fault?: "crash" | "slow";
  util?: number;
  max_queue?: number;
  hit_rate?: number;
  failed?: number;
}

export interface CanvasReviewPayload extends Omit<ReviewPayload, "design" | "results"> {
  canvas: { blocks: CanvasBlockPayload[]; machines: number };
  results: Omit<ReviewPayload["results"], "app" | "db"> & { throttled_rate?: number; partial_rate?: number };
}

const round = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const clip = (x: string, n = 60) => x.slice(0, n);

export function canvasReviewPayload(cd: CanvasDesign, s: CanvasSummary, challenge: AnyChallenge | undefined, hintsSeen: number, question?: string): CanvasReviewPayload {
  const links = linksOf(cd.design);
  const blocks = cd.design.nodes.map((n): CanvasBlockPayload => {
    const st = s.blocks[n.id];
    const b: CanvasBlockPayload = { id: clip(n.id), label: clip(n.label || n.id), kind: n.kind === "rateLimiter" ? "loadBalancer" : n.kind === "llm" || n.kind === "vectorDb" || n.kind === "fileStore" ? "service" : n.kind === "cdn" ? "cache" : n.kind, sends_to: links.filter((l) => l.source === n.id).map((l) => clip(l.target)) };
    const role = cd.roles?.[n.id];
    if (role && n.kind === "service") b.role = role;
    const call = (c: CallSpec) => {
      if (c.timeoutMs !== undefined) b.timeout_ms = Math.round(c.timeoutMs);
      b.retries = c.retry?.max ?? 0;
    };
    switch (n.kind) {
      case "client":
        b.rps = Math.round(n.rps);
        b.write_pct = Math.round((n.writeShare ?? 0) * 100);
        if (n.steps?.length) b.jump_rps = Math.round(Math.max(...n.steps.map((x) => x.rps)));
        if (n.files) b.asks_files = true;
        call(n.call);
        break;
      case "cdn":
        Object.assign(b, { variant: "cdn", capacity: 0, keep_s: Math.round(n.keepMs / 1000) });
        break;
      case "fileStore":
        Object.assign(b, { variant: "fileStore", workers: 1, ms: FILE_MS, gb: n.gb, file_kb: n.fileKb });
        break;
      case "rateLimiter":
        b.variant = "rateLimiter";
        b.limit_rps = n.rps;
        b.burst = n.burst;
        break;
      case "loadBalancer":
        b.lb_policy = n.policy;
        break;
      case "service":
        b.workers = n.workers;
        b.ms = Math.round(n.service.meanMs);
        if (n.scale) Object.assign(b, { variant: "autoScaling", min_servers: n.scale.min, max_servers: n.scale.max, target_util: round(n.scale.targetUtil), start_ms: n.scale.startMs });
        if (asksLlm(cd.design, n)) b.llm_calls = n.llmCalls ?? 1;
        if (n.calls?.some((c) => c.breaker)) b.breaker_to = n.calls.filter((c) => c.breaker).map((c) => clip(c.to));
        if (n.calls?.some((c) => c.fallback)) b.optional_to = n.calls.filter((c) => c.fallback).map((c) => clip(c.to));
        if (n.serverless) Object.assign(b, { variant: "serverless", cold_ms: n.serverless.coldMs });
        break;
      case "llm":
        Object.assign(b, { variant: "llm", workers: 1, ms: Math.round(llmMs(n)), model: n.model, requests_per_min: n.requestsPerMin, output_per_min: n.outputPerMin, prompt_tokens: n.promptTokens, answer_tokens: n.answerTokens });
        break;
      case "vectorDb":
        Object.assign(b, { variant: "vectorDb", workers: 1, ms: SEARCH_MS, gb: n.gb, passages: n.passages });
        break;
      case "cache":
        b.capacity = n.capacity;
        b.cache_policy = n.policy;
        call(n.call);
        break;
      case "queue":
        b.capacity = n.capacity;
        b.workers = n.consumers;
        call(n.call);
        break;
    }
    if (cd.faults[n.id]) b.fault = cd.faults[n.id];
    if (st) {
      if (st.util != null) b.util = round(Math.min(st.util, 1.5));
      if (st.maxQueue) b.max_queue = Math.round(st.maxQueue);
      if (st.hitRate != null) b.hit_rate = round(st.hitRate);
      if (st.throttled && n.kind !== "client") b.throttled = Math.round(st.throttled);
      if (st.servers) b.avg_servers = round(st.servers.series.reduce((x, y) => x + y, 0) / st.servers.series.length, 1);
      if (st.llm) Object.assign(b, { llm_served: st.llm.served, llm_refused: st.llm.refused });
      if (st.sentKb) b.sent_mb = Math.round((st.sentKb * RUN_MS) / 1e6);
      const stopped = Object.values(st.breakers ?? {}).reduce((a, x) => a + x.stopped, 0);
      if (stopped) b.breaker_stopped = stopped;
      if (st.coldStarts !== undefined) b.cold_starts = st.coldStarts;
      // Users: the totals already say how many failed.
      if (st.failed && n.kind !== "client") b.failed = Math.round(st.failed);
    }
    return b;
  });
  const verdict = challenge ? checkCanvasGoals(s, cd, challenge.goals) : null;
  const q = question?.trim().slice(0, MAX_QUESTION);
  const caches = Object.values(s.blocks).filter((b) => b.hitRate != null);
  return {
    canvas: { blocks, machines: machineCount(cd.design) },
    results: {
      p50_ms: round(s.p50, 1),
      p99_ms: round(s.p99, 1),
      error_rate: round(s.errorRate, 4),
      ...(s.throttledRate ? { throttled_rate: round(s.throttledRate, 4) } : {}),
      ...(s.partialRate ? { partial_rate: round(s.partialRate, 4) } : {}),
      timeouts: Math.round(s.timeouts),
      errors: Math.round(s.errors),
      rejected: Math.round(s.rejected),
      goodput_rps: round(s.goodputRps, 1),
      retry_share: round(s.retryShare),
      hit_rate: caches.length === 1 ? round(caches[0].hitRate!) : null,
    },
    ...(challenge && verdict
      ? {
          challenge: {
            id: challenge.id,
            title: challenge.title,
            brief: challenge.brief,
            passed: verdict.passed,
            checks: verdict.checks.map(({ label, ok, actual, target }) => ({ label, ok, actual, target })),
            hints_seen: Math.min(hintsSeen, challenge.hints.length),
            hints_total: challenge.hints.length,
          },
        }
      : {}),
    diagnosis: diagnoseCanvas(cd, s).slice(0, 8),
    ...(q ? { question: q } : {}),
  };
}
