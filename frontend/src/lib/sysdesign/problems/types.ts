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
  /** These users ask for files, which live in file storage and not in a database. */
  files?: true;
}

/** The machines this problem offers. Their speed is part of the problem, like a real fleet's. */
export interface MachineSpecs {
  appServer: { workers: number; ms: number };
  database: { workers: number; ms: number };
  /** Keys one cache machine holds. */
  cache: { capacity: number };
}

/**
 * A service the design calls but doesn't own: an email provider, a bank, a
 * reviews service run by another team. It is on the canvas from the start,
 * can't be deleted or upgraded, and doesn't count towards the budget.
 */
export interface OutsideService {
  id: string;
  label: string;
  workers: number;
  ms: number;
  /**
   * How uneven its answer times are (standard deviation over the mean). Leave
   * out for the usual spread; set it for a service whose slowest answers take
   * far longer than its typical one, like a bank's.
   */
  cv?: number;
  /** One line for the brief: who runs it and why it's slow. */
  note: string;
}

/** A failure in a scenario, aimed at the learner's own blocks by role, or at one outside service. */
export interface ScenarioFault {
  kind: "crash" | "slow";
  /** "app": app servers, "db": databases, "cache": caches, "largeModel": every LLM API using the large model, "outside": the outside service named by `node`. */
  target: "app" | "db" | "cache" | "largeModel" | "outside";
  /** For "outside": the outside service's id. */
  node?: string;
  /** One of them (the busiest, the first by name when several are as busy), or all of them. */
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
  /** Limit on the average time of each request type, by its id: for answers that take seconds. */
  meanMs?: Record<string, number>;
  /** Least share of each request type that must be answered, by its id. Then `maxFailed`, over all of them together, isn't checked. */
  minAnswered?: Record<string, number>;
  /** Least share of each request type answered in full, with no part left out. */
  minWhole?: Record<string, number>;
  /** Least share of requests that each outside service must have handled by the end of the run, by its id: a slow partner mustn't hold up the others. */
  minDelivered?: Record<string, number>;
  /** Least share of LLM calls that the large model must answer. */
  minLargeShare?: number;
  /** Dollars a month, usage included, at this scenario's planned traffic. */
  maxRunCost?: number;
  /**
   * For problems with work done later through a queue: messages given up on
   * (after every attempt failed) may not exceed `maxLost`, and at most
   * `maxWaitingAtEnd` may still be waiting when the run ends, so the queue
   * really catches up rather than hiding a backlog.
   */
  queue?: { maxLost: number; maxWaitingAtEnd: number; what: string };
}

/** The worked solution, shown once unlocked, with the reference design to load onto the canvas. */
export interface Editorial {
  /** The idea in two or three sentences. */
  approach: string;
  /** The capacity sums behind the design, as [what, working]. */
  numbers: [string, string][];
  /** Why each part of the design is there. */
  design: string[];
  /** What each hidden scenario tests, by scenario id. */
  scenarios: Record<string, string>;
  /** Answers that look right but fail, and why. */
  mistakes: string[];
  /** What a real system also needs that the simulator doesn't model: what an interviewer would ask next. */
  beyond: string[];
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
  /** Dollars a month before usage, so a learner knows without a run whether a design fits. Left out when usage counts too (goals.maxRunCost). */
  budget: { monthly?: number };
  /** An AI problem: it offers LLM APIs and vector databases, with these settings fixed. Chats must reach both, and no database is needed. */
  ai?: { llmCalls: number; requestsPerMin: number; outputPerMin: number; promptTokens: number; answerTokens: number; gb: number; passages: number };
  /** A problem about files: it offers a CDN, file storage and circuit breakers. Everyone who asks for a file must be able to get it from file storage. */
  files?: {
    gb: number;
    fileKb: number;
    /** What a file is, in a word: "photo", "score". */
    what: string;
    /** A changed file must show within this long. */
    maxKeepMs: number;
    /** Services an answer can do without, by id. */
    optional: string[];
  };
  scenarios: ProblemScenario[];
  hints: string[];
  /** A design that passes every scenario on every seed (a test enforces it). */
  reference: () => CanvasDesign;
  /** The lesson, shown once accepted. */
  lesson: string;
  editorial: Editorial;
  /** Services on the canvas from the start that the design must use but can't change. */
  outside?: OutsideService[];
  /** Outside services whose answers change too fast to cache: no cache may sit in front of them. */
  freshOnly?: string[];
  /** Outside services whose answer the user waits for (a payment): no queue may sit in front of them. */
  waitFor?: string[];
  /** Writes the user must hear are saved, by request id: no queue may answer for the database. */
  waitForSave?: string[];
  /** Request types that must reach these outside services, by request id: sign-ups must send an email. */
  mustReach?: Record<string, string[]>;
  /**
   * Data split by region: which region each request type belongs to, by request
   * id. Each region may have its own primary database, and must read from the
   * one it writes to.
   */
  regions?: Record<string, string>;
  /** The policy a new load balancer starts with. Default: least busy. */
  lbDefault?: "roundRobin" | "random" | "leastOutstanding" | "powerOfTwo";
  /**
   * Writes change data that reads may have cached (a price, not a new link),
   * so every write must pass through each cache that serves reads, which
   * deletes the old copy. A structure check enforces it.
   */
  writesClearCache?: boolean;
}
