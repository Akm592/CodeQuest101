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
  /** Caches: share of lookups that hit. */
  hitRate: number | null;
  /** Requests turned away or failed here. */
  failed: number;
}

export interface CanvasSummary {
  sent: number;
  ok: number;
  /** Share of requests that failed (timed out, turned away or errored). */
  errorRate: number;
  p50: number;
  p99: number;
  goodputRps: number;
  blocks: Record<string, BlockStats>;
}

export function summariseCanvas(r: SimResult): CanvasSummary {
  const clients = Object.values(r.clients);
  const sent = clients.reduce((a, c) => a + c.sent, 0);
  const ok = clients.reduce((a, c) => a + c.ok, 0);
  // Latency across clients: the worst client's p99 is the honest headline when there are several.
  const p99 = clients.length ? Math.max(...clients.map((c) => c.latency.p99)) : 0;
  const p50 = clients.length ? Math.max(...clients.map((c) => c.latency.p50)) : 0;
  const blocks: Record<string, BlockStats> = {};
  for (const n of Object.values(r.nodes)) {
    const lookups = n.totals.hits + n.totals.misses;
    blocks[n.id] = {
      util: n.kind === "service" ? n.utilisation : null,
      maxQueue: n.maxQueue,
      hitRate: n.kind === "cache" && lookups ? n.totals.hits / lookups : null,
      failed: n.totals.rejected + n.totals.failed,
    };
  }
  return {
    sent,
    ok,
    errorRate: sent ? 1 - ok / sent : 0,
    p50,
    p99,
    goodputRps: clients.reduce((a, c) => a + c.goodputRps, 0),
    blocks,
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
      errorRate: median(runs.map((r) => r.errorRate)),
      p50: median(runs.map((r) => r.p50)),
      p99: median(runs.map((r) => r.p99)),
      goodputRps: median(runs.map((r) => r.goodputRps)),
    },
    runs,
  };
}
