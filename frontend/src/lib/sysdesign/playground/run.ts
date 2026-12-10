// Run a playground design on several seeds (in the Web Worker when there is
// one) and reduce the results to what the page shows.

import { runInBackground } from "../engine/background";
import type { SimResult } from "../engine/engine";
import { clampConfig, toDesign, toScenario, type PlaygroundConfig } from "./config";
import { medianSummary, summarise, timeline, type RunSummary, type Timeline } from "./evaluate";

export interface PlaygroundRun {
  /** The median over the seeds; pass or fail is decided on this. */
  summary: RunSummary;
  /** One run's timeline, for the charts. */
  timeline: Timeline;
  /** Each seed's own summary, to show how much runs vary. */
  runs: RunSummary[];
}

export async function runPlayground(
  c: PlaygroundConfig,
  seeds: number[],
  run: (d: ReturnType<typeof toDesign>, s: ReturnType<typeof toScenario>) => Promise<SimResult> = runInBackground,
  onProgress?: (done: number) => void,
): Promise<PlaygroundRun> {
  const design = toDesign(c);
  const results: SimResult[] = [];
  // One after another: the worker runs them in order anyway, and this keeps memory low.
  for (const seed of seeds) {
    results.push(await run(design, toScenario(c, seed)));
    onProgress?.(results.length);
  }
  const runs = results.map((r) => summarise(r, c));
  return { summary: medianSummary(runs), timeline: timeline(results[0]), runs };
}

// --- Share links: the design as URL-safe base64 JSON, clamped on the way in.

const toB64 = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64 = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

export function encodeConfig(c: PlaygroundConfig, challenge?: string): string {
  return toB64(JSON.stringify({ v: 1, c, ...(challenge ? { ch: challenge } : {}) }));
}

export function decodeConfig(text: string): { config: PlaygroundConfig; challenge?: string } | null {
  try {
    const raw = JSON.parse(fromB64(text));
    if (!raw || raw.v !== 1 || typeof raw.c !== "object") return null;
    return { config: clampConfig(raw.c), ...(typeof raw.ch === "string" ? { challenge: raw.ch } : {}) };
  } catch {
    return null;
  }
}
