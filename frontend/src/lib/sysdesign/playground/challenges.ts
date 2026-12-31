// The v1 challenges. Each starts from a design that fails, sets goals, and
// locks the knobs that describe the problem (traffic, faults) so the learner
// changes only the design. Every challenge is checked in the tests: the start
// fails, and at least one design inside the machine and cost limits passes on the
// median of the seeds.

import { DEFAULT_CONFIG, type PlaygroundConfig } from "./config";
import type { Goals } from "./evaluate";

export type Knob =
  | "rps"
  | "writePct"
  | "timeoutMs"
  | "retries"
  | "policy"
  | "servers"
  | "workers"
  | "appMs"
  | "cache"
  | "dbWorkers"
  | "dbMs"
  | "replicas"
  | "faults";

export interface Challenge {
  id: string;
  title: string;
  /** The situation, in a sentence or two. */
  brief: string;
  start: PlaygroundConfig;
  goals: Goals;
  /** Knobs the learner can't change here. */
  locked: Knob[];
  /** Revealed one at a time, from a nudge to nearly the answer. */
  hints: string[];
  /** One design that passes, for the tests and "show a solution". */
  solution: PlaygroundConfig;
  /** What the challenge teaches, shown after passing. */
  lesson: string;
  /** Shown instead after passing with no more app servers than at the start, where the lesson is about adding them. */
  scaledUp?: string;
}

type Patch = { [K in keyof PlaygroundConfig]?: Partial<PlaygroundConfig[K]> };
export const withPatch = (base: PlaygroundConfig, p: Patch): PlaygroundConfig => ({
  users: { ...base.users, ...p.users },
  lb: { ...base.lb, ...p.lb },
  app: { ...base.app, ...p.app },
  cache: { ...base.cache, ...p.cache },
  db: { ...base.db, ...p.db },
  faults: { ...base.faults, ...p.faults },
});

const PROBLEM: Knob[] = ["rps", "writePct", "timeoutMs", "faults", "appMs", "dbMs"];

/** The number of seeds a challenge run uses; the median decides pass or fail. */
export const CHALLENGE_SEEDS = [1, 2, 3];

const scaleOut = withPatch(DEFAULT_CONFIG, { users: { rps: 300 } });
const readHeavy = withPatch(DEFAULT_CONFIG, { users: { rps: 1500, writePct: 5 }, app: { servers: 10, ms: 10 }, db: { workers: 8 } });
const crash = withPatch(DEFAULT_CONFIG, { users: { rps: 400 }, app: { servers: 5 }, faults: { crashApp: true } });
const slowDb = withPatch(DEFAULT_CONFIG, { users: { rps: 600, retries: 3, timeoutMs: 1000 }, app: { servers: 6 }, db: { workers: 8 }, faults: { slowDb: true } });
const spike = withPatch(DEFAULT_CONFIG, { users: { rps: 400 }, app: { servers: 4 }, faults: { spike: true } });

export const CHALLENGES: Challenge[] = [
  {
    id: "scale-out",
    title: "One server isn't enough",
    brief: "300 requests a second hit a single app server that handles about 130. Requests pile up and users give up.",
    start: scaleOut,
    goals: { p99Ms: 200, maxErrorRate: 0.001, maxServers: 5, maxMonthly: 400 },
    locked: PROBLEM,
    hints: [
      "Look at the app servers' line: how busy are they, and how many requests are waiting?",
      "A request holds a worker for about 30 ms: 20 ms of the server's own work, then about 10 ms waiting for the database. One server with 4 workers handles 4 ÷ 0.03 ≈ 130 requests a second.",
      "Two servers handle about 260 a second, so 300 still overloads them. Three handle about 390, which leaves room so the queue stays short.",
    ],
    solution: withPatch(scaleOut, { app: { servers: 3 } }),
    lesson: "Scaling out: when one machine can't keep up, add copies behind a load balancer. Size for about 70% busy, not 100%, because waiting grows sharply near the limit.",
    scaledUp: "Scaling up: you made the server bigger instead of adding more. It works here, but costs more than three small servers would, and if that one server fails, everything stops. Adding copies behind a load balancer (scaling out) avoids both.",
  },
  {
    id: "read-heavy",
    title: "The database is the bottleneck",
    brief: "1,500 requests a second, 95% of them reads. Ten app servers are plenty, but every read goes to one database that runs 8 queries at a time.",
    start: readHeavy,
    goals: { p99Ms: 150, maxErrorRate: 0.001, maxServers: 13, maxMonthly: 1000 },
    locked: [...PROBLEM, "servers", "workers", "dbWorkers"],
    hints: [
      "The app servers look busy, but most of that is waiting for the database. Which tier is at 100%?",
      "You can't add app servers here. Can some reads avoid the database altogether, or go somewhere else?",
      "Turn on a cache (one machine), or add read replicas (one machine each) to spread the reads.",
    ],
    solution: withPatch(readHeavy, { cache: { enabled: true } }),
    lesson: "Reads usually dwarf writes. A cache answers the popular keys from memory, and read replicas share the rest. Both take load off the one primary that must handle every write.",
  },
  {
    id: "crash",
    title: "Survive a crash",
    brief: "App server 1 crashes at 10 s and comes back at 20 s. The health check takes 3 s to notice. Keep failures at 1% or less.",
    start: crash,
    goals: { p99Ms: 200, maxErrorRate: 0.01, maxServers: 6, maxMonthly: 450 },
    locked: PROBLEM,
    hints: [
      "Before the health check notices, the dead server answers instantly with an error. To “least busy” it looks like the idlest server of all.",
      "Try a policy that doesn't prefer the server with the fewest requests in progress.",
      "Round robin sends the crashed server only its fair share. One retry then sends that request to a different, healthy server.",
    ],
    solution: withPatch(crash, { lb: { policy: "roundRobin" }, users: { retries: 1 } }),
    lesson: "A crashed server that fails fast looks idle, so least-busy balancing sends it more traffic (a “black hole”). Pair health checks with retries, and count errors as load or eject servers that fail often.",
  },
  {
    id: "slow-db",
    title: "The database slows down",
    brief: "From 10 s to 20 s the database runs 3× slower. Users give up after 1 s and retry up to 3 times, so the struggling database gets even more work.",
    start: slowDb,
    goals: { p99Ms: 500, maxErrorRate: 0.01, maxServers: 9, maxMonthly: 800 },
    locked: [...PROBLEM, "servers", "workers"],
    hints: [
      "Watch the retries: every timed-out request comes back up to 3 more times, so a slow database gets more work, not less.",
      "Fewer retries alone won't save it: the database still can't keep up. Give it less to do.",
      "A cache (1 machine) or 2 read replicas take most reads off the primary, so it copes even when it's slow.",
    ],
    solution: withPatch(slowDb, { cache: { enabled: true } }),
    lesson: "Spare capacity is what absorbs a slowdown. Retries help with brief, random failures but multiply the load during an overload; production systems cap them with a retry budget.",
  },
  {
    id: "spike",
    title: "Handle a traffic spike",
    brief: "Traffic doubles from 400 to 800 requests a second between 10 s and 15 s, as when a sale starts. Four servers are fine normally but not for the spike.",
    start: spike,
    goals: { p99Ms: 200, maxErrorRate: 0.001, maxServers: 8, maxMonthly: 650 },
    locked: PROBLEM,
    hints: [
      "Size for the peak, not the average: what does 800 requests a second need?",
      "Each server handles about 130 a second, waiting for the database included. At 800, four servers are 100% busy and the queue keeps growing.",
      "Six servers survive but the p99 goes over 200 ms; seven keep it low.",
    ],
    solution: withPatch(spike, { app: { servers: 7 } }),
    lesson: "Capacity planning is about the peak. Autoscaling helps but takes minutes to add machines, so keep headroom for spikes that come faster than that.",
  },
];

/** What to say after passing with this many app servers. Both builders use it. */
export const lessonFor = (ch: Pick<Challenge, "lesson"> & Partial<Pick<Challenge, "scaledUp" | "start">>, appServers: number): string =>
  ch.scaledUp && ch.start && appServers <= ch.start.app.servers ? ch.scaledUp : ch.lesson;

export const challengeById = (id: string) => CHALLENGES.find((c) => c.id === id);

/** Apply the learner's change, keeping the challenge's locked knobs as they started. */
export function enforceLocks(next: PlaygroundConfig, ch: Challenge | undefined): PlaygroundConfig {
  if (!ch) return next;
  const s = ch.start;
  const l = new Set(ch.locked);
  return {
    users: {
      rps: l.has("rps") ? s.users.rps : next.users.rps,
      writePct: l.has("writePct") ? s.users.writePct : next.users.writePct,
      timeoutMs: l.has("timeoutMs") ? s.users.timeoutMs : next.users.timeoutMs,
      retries: l.has("retries") ? s.users.retries : next.users.retries,
    },
    lb: l.has("policy") ? s.lb : next.lb,
    app: {
      servers: l.has("servers") ? s.app.servers : next.app.servers,
      workers: l.has("workers") ? s.app.workers : next.app.workers,
      ms: l.has("appMs") ? s.app.ms : next.app.ms,
    },
    cache: l.has("cache") ? s.cache : next.cache,
    db: {
      workers: l.has("dbWorkers") ? s.db.workers : next.db.workers,
      ms: l.has("dbMs") ? s.db.ms : next.db.ms,
      replicas: l.has("replicas") ? s.db.replicas : next.db.replicas,
    },
    faults: l.has("faults") ? s.faults : next.faults,
  };
}
