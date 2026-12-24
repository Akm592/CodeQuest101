// Run a canvas design on one or more seeds and reduce the results to what the
// canvas shows: an overall line for the users, and how busy each block was.
// This works on any graph, unlike v1's evaluate.ts, which knows its four tiers.

import { runInBackground } from "../engine/background";
import type { SimResult } from "../engine/engine";
import type { Design, Scenario } from "../engine/types";
import { toScenario, type CanvasDesign } from "./model";

export interface BlockStats {
  /** Share of worker time busy (0..1). Only services have workers, so null for other blocks. */
  util: number | null;
  maxQueue: number;
  /** Requests a second that arrived here, over the whole run. */
  rps: number;
  /** Caches: share of lookups that hit. */
  hitRate: number | null;
  /** Requests that passed through here and failed, here or in a block further on, or were turned away here. */
  failed: number;
  /** Turned away by a rate limiter, here or further on. */
  throttled: number;
  /** Work in progress on average: busy workers, or copies of a function. */
  busy: number;
  /** Auto-scaling groups: servers over the run, one number a second. */
  servers?: { series: number[]; max: number; paid: number };
  /** Serverless functions: calls that waited for a new copy to start. */
  coldStarts?: number;
  /** LLM APIs: calls it answered, prompt tokens, and calls over its limit or while it was down. */
  llm?: { callsPerSec: number; inputPerSec: number; served: number; refused: number; whileDown: number; series: { served: number[]; refused: number[] } };
  /** Sent files out to users from here, in KB a second. */
  sentKb?: number;
  /** File storage: files read and stored, a second. */
  files?: { read: number; written: number };
  /** Circuit breakers on this server's calls, by the block called. */
  breakers?: Record<string, { opened: number; stopped: number }>;
  /** Calls it gave up waiting for. */
  timeouts?: number;
  /** Refused here because the block was full. */
  turnedAway: number;
}

export interface ClientSummary {
  sent: number;
  ok: number;
  throttled: number;
  /** Average time of the ones that succeeded. */
  mean: number;
  /** Answered with a part left out. */
  partial: number;
}

export interface CanvasSummary {
  sent: number;
  ok: number;
  /** Turned away on purpose by a rate limiter, as a share of requests. Not failures. */
  throttledRate: number;
  /** Answered, but with a part left out, as a share of requests. */
  partialRate: number;
  /** Each group of users on its own. */
  clients: Record<string, ClientSummary>;
  /** Share of requests that failed (timed out, turned away or errored). Requests still in flight when the run ends are not failures. */
  errorRate: number;
  /** Average time of the requests that succeeded. */
  mean: number;
  p50: number;
  p99: number;
  goodputRps: number;
  /** How the users' requests that failed ended. */
  timeouts: number;
  errors: number;
  rejected: number;
  /** Retries sent, as a share of requests. */
  retryShare: number;
  blocks: Record<string, BlockStats>;
  /** Per second over the run, summed over every group of users (p99: the worst group's). */
  series: { t: number[]; ok: number[]; failed: number[]; throttled: number[]; p99: number[]; /** Answers with a part left out: some of `ok`. */ partial?: number[] };
}

export function summariseCanvas(r: SimResult): CanvasSummary {
  const clients = Object.values(r.clients);
  const sent = clients.reduce((a, c) => a + c.sent, 0);
  const ok = clients.reduce((a, c) => a + c.ok, 0);
  // Latency across clients: the worst client's p99 is the honest headline when there are several.
  const p99 = clients.length ? Math.max(...clients.map((c) => c.latency.p99)) : 0;
  const p50 = clients.length ? Math.max(...clients.map((c) => c.latency.p50)) : 0;
  const sum = (f: (c: (typeof clients)[number]) => number) => clients.reduce((a, c) => a + f(c), 0);
  const retries = clients.reduce((a, c) => a + (r.nodes[c.id]?.totals.retries ?? 0), 0);
  const perBucket = (f: (c: (typeof clients)[number]) => number[]) => r.times.map((_, i) => clients.reduce((a, c) => a + (f(c)[i] ?? 0), 0));
  const blocks: Record<string, BlockStats> = {};
  for (const n of Object.values(r.nodes)) {
    const lookups = n.totals.hits + n.totals.misses;
    blocks[n.id] = {
      util: n.kind === "service" ? n.utilisation : null,
      maxQueue: n.maxQueue,
      rps: n.totals.arrivals / (r.durationMs / 1000),
      hitRate: (n.kind === "cache" || n.kind === "cdn") && lookups ? n.totals.hits / lookups : null,
      failed: n.totals.rejected + n.totals.failed,
      turnedAway: n.totals.rejected,
      ...(n.totals.timeouts ? { timeouts: n.totals.timeouts } : {}),
      throttled: n.throttled ?? 0,
      busy: n.series.busy.reduce((a, b) => a + b, 0) / Math.max(1, n.series.busy.length),
      ...(n.servers ? { servers: n.servers } : {}),
      ...(n.sentKb ? { sentKb: n.sentKb / (r.durationMs / 1000) } : {}),
      ...(n.kind === "fileStore" ? { files: { read: n.totals.hits / (r.durationMs / 1000), written: n.totals.misses / (r.durationMs / 1000) } } : {}),
      ...(n.breakers ? { breakers: n.breakers } : {}),
      ...(n.coldStarts !== undefined ? { coldStarts: n.coldStarts } : {}),
      ...(n.llm ? { llm: { callsPerSec: n.llm.served / (r.durationMs / 1000), inputPerSec: n.llm.inputTokens / (r.durationMs / 1000), served: n.llm.served, refused: n.llm.refused, whileDown: n.llm.whileDown, series: n.llm.series } } : {}),
    };
  }
  return {
    sent,
    ok,
    throttledRate: sent ? sum((c) => c.throttled ?? 0) / sent : 0,
    partialRate: sent ? sum((c) => c.partial ?? 0) / sent : 0,
    clients: Object.fromEntries(clients.map((c) => [c.id, { sent: c.sent, ok: c.ok, throttled: c.throttled ?? 0, mean: c.latency.mean, partial: c.partial ?? 0 }])),
    errorRate: sent ? sum((c) => c.failed.timeout + c.failed.error + c.failed.rejected) / sent : 0,
    mean: ok ? sum((c) => c.latency.mean * c.latency.count) / ok : 0,
    p50,
    p99,
    goodputRps: clients.reduce((a, c) => a + c.goodputRps, 0),
    timeouts: sum((c) => c.failed.timeout),
    errors: sum((c) => c.failed.error),
    rejected: sum((c) => c.failed.rejected),
    retryShare: sent ? retries / sent : 0,
    blocks,
    series: {
      t: r.times.map((t) => t / 1000),
      ok: perBucket((c) => c.series.ok),
      failed: perBucket((c) => c.series.failed),
      throttled: perBucket((c) => c.throttledSeries ?? []),
      p99: r.times.map((_, i) => Math.max(0, ...clients.map((c) => c.series.p99[i] ?? 0))),
      ...(clients.some((c) => c.partialSeries) ? { partial: perBucket((c) => c.partialSeries ?? []) } : {}),
    },
  };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

export interface CanvasRun {
  /** Headline numbers are the median over the seeds; block stats come from the first seed. */
  summary: CanvasSummary;
  runs: CanvasSummary[];
}

export async function runCanvas(
  cd: CanvasDesign,
  seeds: number[],
  run: (d: Design, s: Scenario) => Promise<SimResult> = runInBackground,
  onProgress?: (done: number) => void,
): Promise<CanvasRun> {
  const runs: CanvasSummary[] = [];
  for (const seed of seeds) {
    runs.push(summariseCanvas(await run(cd.design, toScenario(cd, seed))));
    onProgress?.(runs.length);
  }
  const first = runs[0];
  return {
    summary: {
      ...first,
      clients: Object.fromEntries(Object.keys(first.clients).map((id) => [id, { sent: median(runs.map((r) => r.clients[id].sent)), ok: median(runs.map((r) => r.clients[id].ok)), throttled: median(runs.map((r) => r.clients[id].throttled)), mean: median(runs.map((r) => r.clients[id].mean)), partial: median(runs.map((r) => r.clients[id].partial)) }])),
      errorRate: median(runs.map((r) => r.errorRate)),
      throttledRate: median(runs.map((r) => r.throttledRate)),
      partialRate: median(runs.map((r) => r.partialRate)),
      mean: median(runs.map((r) => r.mean)),
      p50: median(runs.map((r) => r.p50)),
      p99: median(runs.map((r) => r.p99)),
      goodputRps: median(runs.map((r) => r.goodputRps)),
    },
    runs,
  };
}
