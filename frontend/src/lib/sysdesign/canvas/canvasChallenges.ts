// Challenges only the canvas can play: they need blocks the guided builder
// doesn't have (auto-scaling groups, rate limiters). Numbered after the guided
// builder's own. Like those, each is checked in the tests: the start fails,
// and a design inside the limits passes on the median of the seeds.

import type { DesignNode } from "../engine/types";
import { CHALLENGES, type Challenge, type Knob } from "../playground/challenges";
import { HEALTH_CHECK_MS } from "../playground/config";
import type { Goals } from "../playground/evaluate";
import { autoLayout, jumpSteps, type CanvasDesign, type Preset } from "./model";

/** At least this share of requests must get an answer: everybody's, or one group of users'. */
export interface AnsweredGoal {
  share: number;
  /** A users block, by id, and what to call it. */
  users?: string;
  label?: string;
}

export interface CanvasGoals extends Goals {
  answered?: AnsweredGoal[];
  /** At most this many dollars a month for the servers that really ran, usage included. */
  maxRunCost?: number;
}

export interface CanvasChallenge extends Pick<Challenge, "id" | "title" | "brief" | "hints" | "lesson"> {
  design: { start: CanvasDesign; solution: CanvasDesign };
  /** What every server of each kind does per request, and how many it takes at once to begin with. */
  specs: Record<"app" | "db", { workers: number; ms: number }>;
  goals: CanvasGoals;
  /** How long an auto-scaling group's new servers take to start here, if that is part of the problem. */
  startMs?: number;
  locked: Knob[];
  /** Palette blocks that can't be added, besides users. */
  noAdd: Preset[];
}

export type AnyChallenge = Challenge | CanvasChallenge;

const APP = { workers: 4, ms: 20 };

const users = (id: string, label: string, rps: number, writeShare: number, to: string, jump = 1): DesignNode => {
  const steps = jumpSteps(rps, jump);
  return { id, label, kind: "client", rps, ...(steps ? { steps } : {}), writeShare, keys: { count: 10_000, skew: 1 }, call: { to, timeoutMs: 2000 } };
};
const server = (id: string, label: string, spec: { workers: number; ms: number }, to?: string): DesignNode => ({ id, label, kind: "service", workers: spec.workers, service: { kind: "exp", meanMs: spec.ms }, calls: to ? [{ to }] : [] });

const lbOf = (id: string, label: string, to: string[]): DesignNode => ({ id, label, kind: "loadBalancer", policy: "leastOutstanding", to, healthCheckMs: HEALTH_CHECK_MS });

const canvas = (nodes: DesignNode[]): CanvasDesign => {
  const roles: Record<string, "app" | "db"> = {};
  for (const n of nodes) if (n.kind === "service") roles[n.id] = n.id === "primary" ? "db" : "app";
  return { design: { nodes }, positions: autoLayout({ nodes }), faults: {}, roles };
};

// ---- 6. Traffic that comes and goes ----

const payDb = { workers: 16, ms: 5 };
const payUsers = users("users", "Users", 300, 0.1, "lb", 4);
const payStart = canvas([payUsers, lbOf("lb", "Load balancer", ["app1", "app2"]), server("app1", "App server 1", APP, "primary"), server("app2", "App server 2", APP, "primary"), server("primary", "Database", payDb)]);
const group: DesignNode = { ...(server("group", "App server group", APP, "primary") as Extract<DesignNode, { kind: "service" }>), scale: { min: 3, max: 8, targetUtil: 0.7, startMs: 2000 } };
const paySolution = canvas([payUsers, lbOf("lb", "Load balancer", ["group"]), group, server("primary", "Database", payDb)]);

// ---- 7. One caller that sends far too much ----

const weakDb = { workers: 4, ms: 10 };
const apps = ["app1", "app2", "app3"];
const protect = (greedyTo: string, extra: DesignNode[]): CanvasDesign => {
  const cd = canvas([
    users("users", "Users", 100, 0.2, "lb"),
    users("greedy", "Greedy app", 1000, 0.5, greedyTo),
    ...extra,
    lbOf("lb", "Load balancer", apps),
    ...apps.map((id, i) => server(id, `App server ${i + 1}`, APP, "primary")),
    server("primary", "Database", weakDb),
  ]);
  // Below the line from the users, which goes past it.
  for (const n of extra) cd.positions[n.id] = { x: cd.positions[n.id].x, y: cd.positions.greedy.y + 60 };
  return cd;
};

export const CANVAS_CHALLENGES: CanvasChallenge[] = [
  {
    id: "pay-for-use",
    title: "Pay only for the servers you need",
    brief: "Traffic jumps from 300 to 1,200 requests a second between 10 s and 20 s, then falls back. Two servers are too few for the jump, and enough servers for the jump, kept all month, cost too much.",
    design: { start: payStart, solution: paySolution },
    specs: { app: APP, db: payDb },
    goals: { answered: [{ share: 0.95 }], maxRunCost: 655 },
    startMs: 2000,
    locked: ["rps", "writePct", "timeoutMs", "faults", "appMs", "dbMs", "dbWorkers"],
    noAdd: ["database"],
    hints: [
      "Count the servers the jump needs, then look at the price of keeping them all month.",
      "An auto-scaling group adds servers when they get busy and lets them go when it's quiet. Put one after the load balancer in place of the app servers, and connect it to the database.",
      "New servers take 2 seconds to start, and requests pile up while you wait. Set the most servers a little higher than the jump needs, so the group can clear that line too: try 3 to 8.",
    ],
    lesson: "Auto-scaling pays for busy hours only when they are busy. It is never instant, so keep a little room to spare: enough to last until the new servers are ready, and enough servers to catch up afterwards.",
  },
  {
    id: "weak-database",
    title: "Protect a weak database",
    brief: "Users send 100 requests a second. One greedy app sends 1,000 more, far beyond what the database can take, so everyone's requests fail. The database can't be made bigger or copied.",
    design: { start: protect("lb", []), solution: protect("limiter", [{ id: "limiter", label: "Rate limiter", kind: "rateLimiter", rps: 150, burst: 50, call: { to: "lb" } }]) },
    specs: { app: APP, db: weakDb },
    goals: { answered: [{ share: 0.99, users: "users", label: "Users answered" }, { share: 0.1, users: "greedy", label: "Greedy app answered" }], maxErrorRate: 0.01, p99Ms: 300, maxMonthly: 450 },
    locked: ["rps", "writePct", "timeoutMs", "faults", "appMs", "dbMs", "dbWorkers"],
    noAdd: ["database"],
    hints: [
      "The database runs 4 queries at a time, 10 ms each: at most 400 a second. How much is arriving?",
      "More app servers only push more work at the database. Turn the extra requests away before they reach it.",
      "Put a rate limiter between the greedy app and the load balancer, not in front of the users. Let about 150 a second through.",
    ],
    lesson: "A rate limit on each caller keeps one of them from using up what everybody shares. A quick “too many requests” costs almost nothing, while a request that waits and then times out still uses the database.",
  },
];

export const ALL_CHALLENGES: AnyChallenge[] = [...CHALLENGES, ...CANVAS_CHALLENGES];

export const anyChallengeById = (id: string): AnyChallenge | undefined => ALL_CHALLENGES.find((c) => c.id === id);
