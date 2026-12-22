// Design Problems: a brief, locked traffic, and scenarios that grade a
// design the learner builds from an empty canvas. The simulator decides
// "Accepted"; nothing here asks a model.

import type { CanvasDesign } from "../canvas/model";

/** One kind of request, as its own locked users block: "Redirects", "New links". */
export interface RequestType {
  id: string;
  label: string;
  /** Requests a second in a normal run. */
  rps: number;
  /** Reads or writes: app servers route them differently (calls marked reads or writes). */
  op: "read" | "write";
  /** How long these users wait before giving up. */
  timeoutMs: number;
  /** How many distinct keys (links, products) are asked for, and how unevenly (Zipf). */
  keys: { count: number; skew: number };
  /** Shown on the block, e.g. "opening short links". */
  note: string;
}

/** The machines this problem offers. Their speed is part of the problem, like a real fleet's. */
export interface MachineSpecs {
  appServer: { workers: number; ms: number };
  database: { workers: number; ms: number };
  /** Keys one cache machine holds. */
  cache: { capacity: number };
}

/** A failure in a scenario, aimed at the learner's own blocks by role. */
export interface ScenarioFault {
  kind: "crash" | "slow";
  /** "app": app servers, "db": databases, "cache": caches. */
  target: "app" | "db" | "cache";
  /** One of them (the first by name), or all of them. */
  which: "one" | "all";
  atMs: number;
  untilMs: number;
  /** For slow: how many times slower. */
  factor?: number;
}

export interface Goals {
  /** p99 limit for each request type, by its id. */
  p99Ms: Record<string, number>;
  /** Share of all requests that may fail. */
  maxFailed: number;
}

export interface ProblemScenario {
  id: string;
  name: string;
  /** Hidden scenarios run only on Submit, and are named only afterwards. */
  hidden: boolean;
  /** One line on what happens, shown with the result. */
  what: string;
  /** Traffic for this scenario: rate changes per request type. */
  traffic?: Record<string, { rps?: number; steps?: { atMs: number; rps: number }[] }>;
  faults?: ScenarioFault[];
  /** Defaults to the problem's goals. */
  goals?: Partial<Goals>;
}

export interface Problem {
  id: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  /** The story, in plain words. */
  brief: string;
  /** Headline facts for the brief, e.g. ["Redirects at peak", "2,000/s"]. */
  facts: [string, string][];
  /** Why the numbers are small: shown under the facts. */
  scaleNote: string;
  /** Concept pages that help, by visualizer key. */
  concepts: { key: string; label: string }[];
  requests: RequestType[];
  machines: MachineSpecs;
  goals: Goals;
  budget: { machines: number };
  scenarios: ProblemScenario[];
  hints: string[];
  /** A design that passes every scenario on every seed (a test enforces it). */
  reference: () => CanvasDesign;
  /** The lesson, shown once accepted. */
  lesson: string;
  /**
   * Writes change data that reads may have cached (a price, not a new link),
   * so every write must pass through each cache that serves reads, which
   * deletes the old copy. A structure check enforces it.
   */
  writesClearCache?: boolean;
}
