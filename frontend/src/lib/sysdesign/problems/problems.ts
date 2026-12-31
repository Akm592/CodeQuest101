// The Design Problems. Each one is a brief, its traffic as locked users
// blocks, the machines on offer, goals, a budget and scenarios. Numbers are
// scaled down so that a submit (every scenario, three seeds) runs in a few
// seconds in a browser; the ratios and the lessons are the real ones.
//
// problems.test.ts holds every problem to its promises: an empty or naive
// design fails, and the reference passes every scenario on every seed.

import type { CallSpec, DesignNode, LbPolicy, LlmModel } from "../engine/types";
import { autoLayout, type CanvasDesign } from "../canvas/model";
import type { Problem } from "./types";

const HEALTH_CHECK_MS = 3000;
/** The photo problem's viral post. */
const VIRAL = [{ atMs: 10_000, rps: 90 }, { atMs: 20_000, rps: 30 }];

// ---------------------------------------------------------------------------
// Building blocks for reference designs (and tests): every block a learner
// could draw, with the problem's own machine specs.

type Role = "app" | "db";

export const build = (nodes: DesignNode[], roles: Record<string, Role>): CanvasDesign => {
  const design = { nodes };
  return { design, positions: autoLayout(design), faults: {}, roles };
};

/** One users block per request type, each sending to `to` (or `route[id]`), with optional retries. */
export const usersOf = (p: Problem, to: string, o: { retries?: number; route?: Record<string, string> } = {}): DesignNode[] =>
  p.requests.map((r) => ({ id: r.id, label: r.label, kind: "client", rps: r.rps, writeShare: r.op === "write" ? 1 : 0, keys: r.keys, ...(r.files ? { files: true } : {}), call: { to: o.route?.[r.id] ?? to, timeoutMs: r.timeoutMs, ...(o.retries ? { retry: { max: o.retries, baseMs: 50, capMs: 1000, jitter: true } } : {}) } }));

export const lbOf = (id: string, label: string, to: string[], policy: LbPolicy = "leastOutstanding"): DesignNode => ({ id, label, kind: "loadBalancer", policy, to, healthCheckMs: HEALTH_CHECK_MS });

export const appsOf = (p: Problem, n: number, calls: CallSpec[], o: { parallel?: boolean; prefix?: string; label?: string } = {}): DesignNode[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${o.prefix ?? "app"}${i + 1}`, label: `${o.label ?? "App server"} ${i + 1}`, kind: "service", workers: p.machines.appServer.workers, service: { kind: "exp", meanMs: p.machines.appServer.ms }, calls, ...(o.parallel ? { parallel: true } : {}) }));

export const dbOf = (p: Problem, id: string, label: string): DesignNode => ({ id, label, kind: "service", workers: p.machines.database.workers, service: { kind: "exp", meanMs: p.machines.database.ms } });

export const cacheOf = (p: Problem, id: string, label: string, to: string): DesignNode => ({ id, label, kind: "cache", capacity: p.machines.cache.capacity, policy: "lru", hitMs: 1, call: { to } });

export const queueOf = (id: string, label: string, to: string, consumers: number, capacity: number): DesignNode => ({ id, label, kind: "queue", capacity, consumers, call: { to } });

export const outsideOf = (p: Problem): DesignNode[] => (p.outside ?? []).map((o) => ({ id: o.id, label: o.label, kind: "service", workers: o.workers, service: o.cv ? { kind: "lognormal", meanMs: o.ms, cv: o.cv } : { kind: "exp", meanMs: o.ms }, calls: [] }));

export const llmOf = (p: Problem, id: string, label: string, model: LlmModel, backup = ""): DesignNode => ({ id, label, kind: "llm", model, requestsPerMin: p.ai!.requestsPerMin, outputPerMin: p.ai!.outputPerMin, promptTokens: p.ai!.promptTokens, answerTokens: p.ai!.answerTokens, call: { to: backup } });

export const vectorOf = (p: Problem, id: string, label: string): DesignNode => ({ id, label, kind: "vectorDb", gb: p.ai!.gb, passages: p.ai!.passages });

export const cdnOf = (id: string, label: string, to: string, keepMs = 3_600_000): DesignNode => ({ id, label, kind: "cdn", keepMs, call: { to } });

export const filesOf = (p: Problem, id: string, label: string): DesignNode => ({ id, label, kind: "fileStore", gb: p.files!.gb, fileKb: p.files!.fileKb });

/** The call to Suggestions in the photo problem: a 1 s limit, a page that can do without it, and a circuit breaker. */
export const SUGGEST: CallSpec = { to: "suggest", timeoutMs: 1000, fallback: true, breaker: { failShare: 0.5, waitMs: 2000 } };

const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
const appRoles = (prefix: string, n: number) => Object.fromEntries(ids(prefix, n).map((id) => [id, "app" as const]));

/**
 * A layered design, for references and tests: users → load balancer → app
 * servers → (cache for reads) → database(s), with several databases behind
 * their own load balancer.
 */
export function layered(p: Problem, o: { apps: number; cache: boolean; dbs: number; policy?: LbPolicy; retries?: number; writesViaCache?: boolean }): CanvasDesign {
  const retry = o.retries ? { retry: { max: o.retries, baseMs: 20, capMs: 200, jitter: true } } : {};
  const users: DesignNode[] = p.requests.map((r) => ({ id: r.id, label: r.label, kind: "client", rps: r.rps, writeShare: r.op === "write" ? 1 : 0, keys: r.keys, call: { to: "lb", timeoutMs: r.timeoutMs, ...retry } }));
  const apps = Array.from({ length: o.apps }, (_, i) => `app${i + 1}`);
  const dbs = Array.from({ length: o.dbs }, (_, i) => `db${i + 1}`);
  const dbTarget = o.dbs > 1 ? "dblb" : "db1";
  // A cache passes writes on to the database, then deletes its old copy.
  const calls: CallSpec[] = !o.cache ? [{ to: dbTarget }] : o.writesViaCache ? [{ to: "cache1" }] : [{ to: "cache1", on: "read" }, { to: dbTarget, on: "write" }];
  const nodes: DesignNode[] = [
    ...users,
    { id: "lb", label: "Load balancer", kind: "loadBalancer", policy: o.policy ?? "leastOutstanding", to: apps, healthCheckMs: HEALTH_CHECK_MS },
    ...apps.map((id, i): DesignNode => ({ id, label: `App server ${i + 1}`, kind: "service", workers: p.machines.appServer.workers, service: { kind: "exp", meanMs: p.machines.appServer.ms }, calls })),
    ...(o.cache ? [{ id: "cache1", label: "Cache", kind: "cache", capacity: p.machines.cache.capacity, policy: "lru", hitMs: 1, call: { to: dbTarget } } as DesignNode] : []),
    ...(o.dbs > 1 ? [{ id: "dblb", label: "Database balancer", kind: "loadBalancer", policy: "leastOutstanding", to: dbs, healthCheckMs: HEALTH_CHECK_MS } as DesignNode] : []),
    ...dbs.map((id, i): DesignNode => ({ id, label: o.dbs > 1 ? `Database ${i + 1}` : "Database", kind: "service", workers: p.machines.database.workers, service: { kind: "exp", meanMs: p.machines.database.ms } })),
  ];
  const roles = Object.fromEntries([...apps.map((id) => [id, "app"] as const), ...dbs.map((id) => [id, "db"] as const)]);
  const design = { nodes };
  return { design, positions: autoLayout(design), faults: {}, roles };
}

// Designs for the newer problems, shared by their solutions, trade-offs and tests.

/** Notifications: login codes straight to the provider, sale messages through a queue. */
export const notify = (p: Problem, apps: number, consumers: number): CanvasDesign =>
  build(
    [
      ...usersOf(p, "lb"),
      lbOf("lb", "Load balancer", ids("app", apps)),
      ...appsOf(p, apps, [{ to: "db1" }, { to: "sms", on: "read" }, { to: "later", on: "write" }]),
      dbOf(p, "db1", "Database"),
      queueOf("later", "Sale queue", "sms", consumers, 5000),
      ...outsideOf(p),
    ],
    { ...appRoles("app", apps), db1: "db" },
  );

/** Live score: who sends the scores, how long a CDN keeps them, and how many app servers. */
export const score = (p: Problem, o: { by: "app" | "store" | "cdn" | "cache"; apps?: number; keepMs?: number }): CanvasDesign => {
  const n = o.apps ?? 1;
  const app = n > 1 ? "lb" : "app1";
  return build(
    [
      ...usersOf(p, app, { route: { scores: { app, store: "files1", cdn: "cdn1", cache: "cache1" }[o.by] } }),
      ...(n > 1 ? [lbOf("lb", "Load balancer", ids("app", n))] : []),
      ...(o.by === "cdn" ? [cdnOf("cdn1", "CDN", "files1", o.keepMs ?? 10_000)] : []),
      ...(o.by === "cache" ? [cacheOf(p, "cache1", "Score cache", "files1")] : []),
      filesOf(p, "files1", "File storage"),
      ...appsOf(p, n, [{ to: "db1" }, ...(o.by === "app" ? [{ to: "files1" }] : [])]),
      dbOf(p, "db1", "Database"),
    ],
    { ...appRoles("app", n), db1: "db" },
  );
};

/** Webhooks: a queue for each partner. */
export const hooks = (p: Problem, apps: number, consumers: number, capacity = 3000): CanvasDesign =>
  build(
    [
      ...usersOf(p, "lb"),
      lbOf("lb", "Load balancer", ids("app", apps)),
      ...appsOf(p, apps, [{ to: "db1" }, ...p.outside!.map((o) => ({ to: `${o.id}Q` }))]),
      dbOf(p, "db1", "Database"),
      ...p.outside!.map((o) => queueOf(`${o.id}Q`, o.label.replace("partner", "queue"), o.id, consumers, capacity)),
      ...outsideOf(p),
    ],
    { ...appRoles("app", apps), db1: "db" },
  );

/** Webhooks: one queue, whose sender calls every partner for each message. */
export const oneHook = (p: Problem, apps: number, consumers: number, o: { parallel?: boolean; call?: Partial<CallSpec> } = {}): CanvasDesign =>
  build(
    [
      ...usersOf(p, "lb"),
      lbOf("lb", "Load balancer", ids("app", apps)),
      ...appsOf(p, apps, [{ to: "db1" }, { to: "allQ" }]),
      dbOf(p, "db1", "Database"),
      queueOf("allQ", "Partner queue", "send1", consumers, 5000),
      ...appsOf(p, 1, p.outside!.map((x) => ({ to: x.id, ...o.call })), { prefix: "send", label: "Sender", parallel: o.parallel }),
      ...outsideOf(p),
    ],
    { ...appRoles("app", apps), send1: "app", db1: "db" },
  );

/** Driver locations: each half of the city with its own app servers and database, and whatever sits in front of the database. */
export const cells = (p: Problem, apps: number, retries: number, front: (half: string, db: string) => { calls: CallSpec[]; nodes: DesignNode[] } = (_, db) => ({ calls: [{ to: db }], nodes: [] })): CanvasDesign => {
  const halves = [["north", "North"], ["south", "South"]].map(([id, name]) => ({ id, name, db: `${id}Db`, ...front(id, `${id}Db`) }));
  return build(
    [
      ...usersOf(p, "", { retries, route: { northLoc: "northLb", northNear: "northLb", southLoc: "southLb", southNear: "southLb" } }),
      ...halves.flatMap((h) => [lbOf(`${h.id}Lb`, `${h.name} load balancer`, ids(h.id, apps), "roundRobin"), ...appsOf(p, apps, h.calls, { prefix: h.id, label: `${h.name} server` }), ...h.nodes, dbOf(p, h.db, `${h.name} database`)]),
    ],
    Object.fromEntries(halves.flatMap((h) => [...ids(h.id, apps).map((id) => [id, "app" as const]), [h.db, "db" as const]])),
  );
};

const urlShortener: Problem = {
  id: "url-shortener",
  title: "URL shortener",
  difficulty: "easy",
  brief:
    "People paste a long link and get a short one, like cq.link/a7Xk2. Anyone who opens the short link is sent to the long one. Opening links is far more common than making them, and a few popular links get most of the visits.",
  facts: [
    ["Redirects at peak", "2,000/s"],
    ["New links at peak", "20/s"],
    ["Links people open", "100,000"],
    ["Budget", "$850 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. Real shorteners serve far more, but the 100 : 1 ratio of reads to writes is typical.",
  concepts: [
    { key: "caching", label: "Caching" },
    { key: "loadBalancing", label: "Load balancing" },
  ],
  requests: [
    { id: "redirects", label: "Redirects", rps: 2000, op: "read", timeoutMs: 1000, keys: { count: 100_000, skew: 1 }, note: "opening short links" },
    { id: "newLinks", label: "New links", rps: 20, op: "write", timeoutMs: 2000, keys: { count: 100_000, skew: 1 }, note: "making short links" },
  ],
  machines: { appServer: { workers: 8, ms: 3 }, database: { workers: 8, ms: 6 }, cache: { capacity: 2000 } },
  goals: { p99Ms: { redirects: 100, newLinks: 300 }, maxFailed: 0.001 },
  budget: { monthly: 850 },
  scenarios: [
    { id: "normal", name: "A normal hour", hidden: false, what: "1,000 redirects and 10 new links a second.", traffic: { redirects: { rps: 1000 }, newLinks: { rps: 10 } } },
    { id: "peak", name: "Evening peak", hidden: false, what: "2,000 redirects and 20 new links a second." },
    { id: "spike", name: "A link goes viral", hidden: true, what: "Redirects jump to 3,000 a second from 10 s to 15 s.", traffic: { redirects: { steps: [{ atMs: 10_000, rps: 3000 }, { atMs: 15_000, rps: 2000 }] } } },
    { id: "crash", name: "An app server crashes", hidden: true, what: "One app server is down from 10 s to 20 s. Health checks take 3 s to notice.", faults: [{ kind: "crash", target: "app", which: "one", atMs: 10_000, untilMs: 20_000 }], goals: { maxFailed: 0.01 } },
    { id: "bulk", name: "A bulk import", hidden: true, what: "New links jump to 100 a second for the whole run.", traffic: { newLinks: { rps: 100 } } },
  ],
  hints: [
    "Run the evening peak and look for the block marked Bottleneck. What does every redirect ask it for?",
    "Most redirects are for a few popular links. A cache in front of the database answers those without asking it.",
    "When an app server crashes, the users' requests to it fail until the health check notices. Let the users retry once, and spread requests with round robin, so a retry lands on a healthy server.",
  ],
  reference: () => layered(urlShortener, { apps: 4, cache: true, dbs: 1, policy: "roundRobin", retries: 1 }),
  lesson:
    "Read-heavy systems are mostly a caching problem: a small cache holding the popular links takes most of the load off the database. Then design for failure: health checks remove a dead server, and a retry sends the unlucky requests to a healthy one.",
  editorial: {
    approach:
      "Redirects outnumber new links 100 to 1, and a few links get most of the visits. So redirects ask a cache first and only misses reach the database, while new links go straight to the database. Then make the design survive a crashed app server: take turns between servers and let users retry once.",
    numbers: [
      ["One database", "8 queries at once ÷ 6 ms each ≈ 1,333 a second, but peak traffic is 2,020 a second. It can't answer every redirect itself."],
      ["The cache", "2,000 entries hold the 2% most popular of 100,000 links. Popularity is very uneven, so in the simulator that small share answered about 57% of redirects, leaving the database about 870 misses plus 20 new links a second."],
      ["One app server", "A worker is busy for its own 3 ms, about 2 ms at the cache, and on the 43% of redirects that miss, about 7 ms more waiting for the database: about 3 + 2 + 3 = 8 ms on average. So 8 workers ÷ 8 ms ≈ 1,000 a second per server."],
      ["How many", "The 3,000-a-second spike needs at least three on paper, but three would run flat out and their lines grow: in the simulator three failed the spike and the crash. Four pass: about half busy at the evening peak, and about 90% busy during the spike."],
    ],
    design: [
      "Users → a load balancer → four app servers.",
      "App servers send redirects (reads) to the cache, which asks the database on a miss, and new links (writes) straight to the database.",
      "The load balancer takes turns (round robin), and users retry once after a failure.",
    ],
    scenarios: {
      spike: "Redirects jump to 3,000 a second for 5 s. It tests that the app servers have headroom beyond the evening peak.",
      crash: "One app server is down for 10 s, and the load balancer needs 3 s to notice. Without a retry, every request it gets in those 3 s fails, more than the 1% allowed. The policy matters too: a crashed server answers at once with an error, so it looks like the least busy server and a least-busy balancer sends it more than its share. Round robin sends it only its quarter, and the retry lands on a healthy server.",
      bulk: "New links jump to 100 a second. Writes skip the cache, so this tests that the database has room for them on top of the cache misses.",
    },
    mistakes: [
      "No cache: the database runs out of room at the evening peak and requests time out.",
      "No retries: the crash scenario fails, because requests sent to the dead server before the health check have nowhere else to go.",
      "Least busy (or best of two) instead of round robin: the crashed server looks idle and attracts traffic. In the simulator, even with a retry, about 6% of requests failed with least busy and about 3% with best of two, against the 1% allowed.",
      "Too few app servers: three pass the evening peak but fail the viral spike, and two can't even keep up with the evening peak.",
    ],
    beyond: [
      "Users retry new links as well as redirects. A redirect is safe to repeat, but a retried \"create link\" can make two short links. Real services send an idempotency key with each create, so a repeat returns the first answer.",
      "Short codes must be unique: generate them from a counter or a random ID and check for clashes, rather than hashing the long link and hoping.",
      "Real shorteners also put a CDN in front, so the most popular redirects never reach your servers at all.",
    ],
  },
};

const productCatalogue: Problem = {
  id: "product-catalogue",
  title: "Product catalogue for a sale",
  difficulty: "easy",
  brief:
    "An online shop's product pages during a sale. Shoppers view products, and the shop keeps changing prices. A price change must reach the database, and shoppers mustn't keep seeing an old price, so a write clears that product from the cache.",
  facts: [
    ["Product views", "1,200/s"],
    ["Price changes", "60/s"],
    ["Products", "20,000"],
    ["Budget", "$850 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. The shape (many reads, steady writes that clear the cache) is the real one.",
  concepts: [
    { key: "caching", label: "Caching" },
    { key: "loadBalancing", label: "Load balancing" },
  ],
  requests: [
    { id: "views", label: "Product views", rps: 1200, op: "read", timeoutMs: 1000, keys: { count: 20_000, skew: 1.1 }, note: "opening product pages" },
    { id: "prices", label: "Price changes", rps: 60, op: "write", timeoutMs: 2000, keys: { count: 20_000, skew: 1.1 }, note: "the shop updating prices" },
  ],
  machines: { appServer: { workers: 8, ms: 4 }, database: { workers: 12, ms: 12 }, cache: { capacity: 1000 } },
  goals: { p99Ms: { views: 150, prices: 400 }, maxFailed: 0.001 },
  budget: { monthly: 850 },
  scenarios: [
    { id: "before", name: "Before the sale", hidden: false, what: "600 views and 30 price changes a second.", traffic: { views: { rps: 600 }, prices: { rps: 30 } } },
    { id: "sale", name: "The sale is on", hidden: false, what: "1,200 views and 60 price changes a second." },
    { id: "rush", name: "Sale rush", hidden: true, what: "Views double to 2,400 a second from 10 s onwards.", traffic: { views: { steps: [{ atMs: 10_000, rps: 2400 }] } } },
    { id: "reprice", name: "Prices change everywhere", hidden: true, what: "Price changes jump to 300 a second, clearing popular products from the cache.", traffic: { prices: { rps: 300 } } },
    { id: "slowdb", name: "The database slows down", hidden: true, what: "Every database runs twice as slow from 10 s to 20 s.", faults: [{ kind: "slow", target: "db", which: "all", atMs: 10_000, untilMs: 20_000, factor: 2 }], goals: { p99Ms: { views: 300 } } },
  ],
  hints: [
    "Run the sale and find the bottleneck. How many product views does the database answer a second?",
    "Popular products are viewed again and again. Cache them for reads; price changes still go to the database and clear the cached copy.",
    "Every price change and every cache miss reaches the database, and app servers wait for it, so a busy database fills the app servers too. Size the app servers for the rush, not the average, and send price changes through the cache so they clear the old copy.",
  ],
  reference: () => layered(productCatalogue, { apps: 4, cache: true, dbs: 1, writesViaCache: true }),
  lesson:
    "Cache-aside with delete-on-write keeps prices fresh while the cache still takes most reads: write the database first, then delete the cached copy, and let a short expiry catch anything that slips through. Every write empties a cached product, so heavy writes lower the hit rate: size the database for the reads that get through, and leave headroom for the rush.",
  writesClearCache: true,
  editorial: {
    approach:
      "Product views are read again and again, so a cache answers most of them. A price change is written to the database first, then the cache deletes its old copy, so the next view fetches the new price. Then size the app servers for the rush, not the average.",
    numbers: [
      ["One database", "12 queries at once ÷ 12 ms each = 1,000 a second, below the 1,260 a second of the sale. Without a cache it falls over."],
      ["The cache", "In the simulator it answered about 69% of views at the sale. When prices change everywhere, every write deletes a product, and that drops to about 56%."],
      ["One app server", "A worker is busy for its own 4 ms, about 2 ms at the cache, and on the 31% of views that miss, about 13 ms more for the database: about 4 + 2 + 4 = 10 ms on average. So 8 workers ÷ 10 ms ≈ 800 a second per server."],
      ["How many", "The rush brings about 2,460 requests a second, so three servers would run flat out: in the simulator they passed both samples but failed the rush. Four pass every scenario, at about 80% busy in the rush."],
    ],
    design: [
      "Users → a load balancer → four app servers → one cache → one database.",
      "Both views and price changes go through the cache: a view is answered from it or fetched on a miss, and a price change goes on to the database, then deletes that product from the cache.",
    ],
    scenarios: {
      rush: "Views double to 2,400 a second. It tests that the app servers, which wait on the cache and database, have room for the peak.",
      reprice: "Price changes jump to 300 a second. Each one deletes a product from the cache, so more views miss and the database gets more reads as well as the writes.",
      slowdb: "The database is twice as slow for 10 s. App servers wait longer for every miss and write, so this tests the headroom on both tiers.",
    },
    mistakes: [
      "Sending price changes straight to the database: the cache keeps serving the old price. The structure check rejects it.",
      "Two databases behind a load balancer: writes would land on either one, which needs sharding or replication. Send every write to one database.",
      "Sizing the app servers for the sale instead of the rush.",
      "Deleting the cached copy before writing the database: in the gap, a view can miss, read the old price and put it back in the cache, where it stays until the next change.",
    ],
    beyond: [
      "Even writing first leaves a small race: a view that read the database just before the write can store the old price just after the delete. Real caches give every entry a short expiry (say a minute), so a stale price can't outlive it.",
      "The simulator passes writes through the cache block. In real code the app server writes the database, then tells the cache to delete the key: the same order, two calls.",
      "For prices shown at checkout, read the database rather than the cache: the price someone pays must be the current one.",
    ],
  },
};

const signupEmails: Problem = {
  id: "signup-emails",
  title: "Sign-up emails",
  difficulty: "easy",
  brief:
    "A new app sends a welcome email to everyone who signs up. Saving the new account is quick, but the email provider takes a while to answer and sometimes slows right down. People signing up shouldn't wait for the email, and no email may be lost.",
  facts: [
    ["Sign-ups at peak", "150/s"],
    ["Email provider", "about 150 ms per email"],
    ["Emails lost", "none allowed"],
    ["Budget", "$900 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. Real apps send far more, but a slow outside provider is the usual shape.",
  concepts: [{ key: "loadBalancing", label: "Load balancing" }],
  requests: [{ id: "signups", label: "Sign-ups", rps: 150, op: "write", timeoutMs: 2000, keys: { count: 100_000, skew: 0 }, note: "creating accounts" }],
  outside: [{ id: "email", label: "Email provider", workers: 50, ms: 150, note: "a company you pay to send your email" }],
  mustReach: { signups: ["email"] },
  waitForSave: ["signups"],
  machines: { appServer: { workers: 16, ms: 5 }, database: { workers: 8, ms: 10 }, cache: { capacity: 1000 } },
  goals: { p99Ms: { signups: 200 }, maxFailed: 0.001, queue: { what: "Emails", maxLost: 0, maxWaitingAtEnd: 50 } },
  budget: { monthly: 900 },
  scenarios: [
    { id: "normal", name: "A normal hour", hidden: false, what: "100 sign-ups a second.", traffic: { signups: { rps: 100 } } },
    { id: "peak", name: "Evening peak", hidden: false, what: "150 sign-ups a second." },
    { id: "slow", name: "The email provider slows down", hidden: true, what: "The email provider is 3× slower from 10 s to 20 s.", faults: [{ kind: "slow", target: "outside", node: "email", which: "all", atMs: 10_000, untilMs: 20_000, factor: 3 }] },
    { id: "launch", name: "Launch-day burst", hidden: true, what: "Sign-ups jump to 400 a second from 10 s to 15 s.", traffic: { signups: { steps: [{ atMs: 10_000, rps: 400 }, { atMs: 15_000, rps: 150 }] } } },
  ],
  hints: [
    "Run the peak and look at the sign-ups' p99. What are they waiting for?",
    "The new user doesn't need the email before the page answers. Put the email on a queue and let the queue's consumers talk to the provider.",
    "When the provider slows, emails pile up in the queue. Give it enough consumers to catch up before the run ends, and room to hold the backlog.",
  ],
  reference: () =>
    build(
      [...usersOf(signupEmails, "lb"), lbOf("lb", "Load balancer", ids("app", 2)), ...appsOf(signupEmails, 2, [{ to: "db1" }, { to: "mail" }]), dbOf(signupEmails, "db1", "Database"), queueOf("mail", "Email queue", "email", 48, 3000), ...outsideOf(signupEmails)],
      { ...appRoles("app", 2), db1: "db" },
    ),
  lesson:
    "Work the user doesn't need to wait for belongs on a queue: the sign-up answers as soon as the account is saved, and the email goes out moments later. The queue also soaks up bursts and slow spells, as long as it has the consumers to catch up and the room to hold what's waiting.",
  editorial: {
    approach:
      "The new user needs their account saved, not their email sent. So the app server saves the account, puts the email on a queue (about a millisecond) and answers. The queue's consumers send emails at the provider's pace, and the queue holds what's waiting when the provider slows.",
    numbers: [
      ["Sending inline", "Waiting for the provider adds 150 ms on average, and its slowest answers take far longer: in the simulator the slowest 1% of sign-ups took about 700 ms, past the 200 ms limit."],
      ["Consumers needed", "Each consumer sends one email at a time: 150 ms each is about 6.7 a second. 150 sign-ups a second keep at least 23 consumers busy; fewer and the queue never catches up."],
      ["The slowdown", "At 450 ms an email, 48 consumers send about 107 a second, so about 43 a second pile up for 10 s (roughly 430). Back at full speed they send about 320 a second and clear it in a couple of seconds."],
      ["The provider's limit", "It handles 50 emails at once. Consumers beyond 50 would just wait there."],
    ],
    design: [
      "Users → a load balancer → two app servers. One would keep up (about 890 sign-ups a second); the second is there so one server isn't a single point of failure.",
      "Each app server calls the database (save the account), then the email queue.",
      "The email queue has 48 consumers and room for 3,000 messages, and sends to the email provider.",
    ],
    scenarios: {
      slow: "The provider is 3× slower for 10 s. Sign-ups don't notice, but emails pile up: the queue needs enough consumers to clear them before the run ends.",
      launch: "Sign-ups jump to 400 a second for 5 s. The queue absorbs the burst, then drains it.",
    },
    mistakes: [
      "Calling the provider from the app server: every sign-up waits for the email.",
      "Too few consumers: with 16 the queue keeps growing at the evening peak, and with 32 it is still clearing the slowdown's backlog when the run ends.",
      "A queue too small for the backlog: once it is full, new emails are turned away and those sign-ups fail.",
    ],
    beyond: [
      "Saving the account and queuing the email are two steps: if the server crashes between them, the account exists and the email is lost. The usual fix is a transactional outbox: write the email into an outbox table in the same database transaction as the account, and let a separate worker move it to the queue.",
      "Queues deliver at least once, so a consumer that crashes after sending but before acknowledging will send the email again. Give each email an ID the provider (or your own records) can use to skip repeats.",
      "A message that keeps failing, such as a bad address, shouldn't block the rest: after a few attempts it goes to a dead-letter queue for someone to look at.",
    ],
  },
};

const loginSessions: Problem = {
  id: "login-sessions",
  title: "Login sessions",
  difficulty: "easy",
  brief:
    "Every page load on a busy site checks the visitor's session to see who they are. Logging in creates a new session. Sessions are read far more often than they're made, so they live in a cache, but the site must keep working when the cache crashes.",
  facts: [
    ["Page loads at peak", "1,500/s"],
    ["Logins at peak", "30/s"],
    ["Active sessions", "3,000"],
    ["Budget", "$1,550 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. The lesson, that the database must survive a cold cache, holds at any size.",
  concepts: [
    { key: "caching", label: "Caching" },
    { key: "loadBalancing", label: "Load balancing" },
  ],
  requests: [
    { id: "pages", label: "Page loads", rps: 1500, op: "read", timeoutMs: 1000, keys: { count: 3000, skew: 0.6 }, note: "checking a session" },
    { id: "logins", label: "Logins", rps: 30, op: "write", timeoutMs: 2000, keys: { count: 3000, skew: 0.6 }, note: "creating a session" },
  ],
  machines: { appServer: { workers: 16, ms: 3 }, database: { workers: 8, ms: 8 }, cache: { capacity: 3000 } },
  goals: { p99Ms: { pages: 35, logins: 300 }, maxFailed: 0.001 },
  budget: { monthly: 1550 },
  scenarios: [
    { id: "morning", name: "A quiet morning", hidden: false, what: "800 page loads and 15 logins a second.", traffic: { pages: { rps: 800 }, logins: { rps: 15 } } },
    { id: "peak", name: "Evening peak", hidden: false, what: "1,500 page loads and 30 logins a second." },
    { id: "cachecrash", name: "The cache tier goes down", hidden: true, what: "A bad deploy takes every cache down from 10 s to 20 s; they come back empty.", faults: [{ kind: "crash", target: "cache", which: "all", atMs: 10_000, untilMs: 20_000 }], goals: { maxFailed: 0.005, p99Ms: { pages: 400 } } },
    { id: "logins", name: "Everyone logs in", hidden: true, what: "Logins jump to 200 a second for the whole run, after a forced log-out.", traffic: { logins: { rps: 200 } } },
  ],
  hints: [
    "Run the peak and find the bottleneck. How many page loads a second can one database answer?",
    "Most page loads ask for a session that was used a moment ago. A cache answers those without the database.",
    "If the cache crashes, every page load goes to the database at once. Plan for it: databases that only serve reads can share that load, while logins still write to one.",
  ],
  reference: () =>
    build(
      [
        ...usersOf(loginSessions, "lb"),
        lbOf("lb", "Load balancer", ids("app", 3)),
        ...appsOf(loginSessions, 3, [{ to: "cache1", on: "read" }, { to: "db1", on: "write" }]),
        cacheOf(loginSessions, "cache1", "Session cache", "dblb"),
        lbOf("dblb", "Database balancer", ["db1", "db2"]),
        dbOf(loginSessions, "db1", "Primary database"),
        dbOf(loginSessions, "db2", "Read replica"),
      ],
      { ...appRoles("app", 3), db1: "db", db2: "db" },
    ),
  lesson:
    "A cache makes the normal day cheap, but the database has to survive the day the cache is gone: every read lands on it at once, and an empty cache takes time to fill. Read replicas share that load while every write still goes to one primary.",
  editorial: {
    approach:
      "The cache holds every active session, so nearly every page load is answered in about a millisecond. The hard part is the day the cache tier goes down: every page load hits the databases at once. A read replica beside the primary shares that load, while logins still write to the primary only.",
    numbers: [
      ["One database", "8 queries at once ÷ 8 ms each = 1,000 a second. Peak is 1,500 page loads a second, so one database can't take them all when the cache is gone."],
      ["Primary + one replica", "Two databases answer up to 2,000 a second, so 1,500 leaves each about 75% busy."],
      ["Without a cache", "Every page load waits for a database. In the simulator the slowest 1% took about 45 ms, past the 35 ms limit."],
    ],
    design: [
      "Users → a load balancer → three app servers. Two would pass every scenario here; the third is there so that losing one still leaves two.",
      "Page loads (reads) go to the session cache; on a miss it asks a database balancer over the primary and a read replica.",
      "Logins (writes) go straight to the primary. A login makes a new session rather than changing one, so there's no old copy to clear.",
    ],
    scenarios: {
      cachecrash: "Every cache is down for 10 s and comes back empty. All 1,500 page loads a second reach the databases until it refills.",
      logins: "Logins jump to 200 a second for the whole run. It tests that the primary has room for writes as well as its share of reads.",
    },
    mistakes: [
      "A cache in front of one database: fine on a normal day, but in the simulator over a third of requests failed while the cache was down.",
      "A second cache instead of a replica: the scenario takes the whole cache tier down, as a bad deploy would, so a second cache fails with the first.",
      "Spreading logins over both databases: writes must go to one primary.",
    ],
    beyond: [
      "A read replica runs slightly behind the primary. Straight after logging in, a page load can miss the cache, ask the replica before the new session has reached it, and show the user as logged out. Real systems write the new session into the cache at login, or read a just-written session from the primary.",
      "Logging out, or revoking a stolen session, must delete it from the cache too, or it keeps working until it expires there.",
      "When the cache comes back empty, thousands of page loads miss at once. Real caches warm up gradually or let only one request per key fetch from the database while the others wait for it.",
    ],
  },
};

const autocomplete: Problem = {
  id: "search-autocomplete",
  title: "Search autocomplete",
  difficulty: "medium",
  brief:
    "As people type in a search box, the site suggests ways to finish the query. Suggestions must feel instant, so the slowest 1% has a tight limit. A few prefixes (\"how to\", \"weather\") are typed far more than the rest.",
  facts: [
    ["Suggestions at peak", "2,400/s"],
    ["Slowest 1% (p99)", "under 60 ms"],
    ["Prefixes people type", "50,000"],
    ["Budget", "$850 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. Real autocomplete serves far more, with the same tight limit on its slowest answers.",
  concepts: [
    { key: "loadBalancing", label: "Load balancing" },
    { key: "caching", label: "Caching" },
  ],
  requests: [{ id: "suggest", label: "Suggestions", rps: 2400, op: "read", timeoutMs: 300, keys: { count: 50_000, skew: 1.1 }, note: "a keystroke in the search box" }],
  machines: { appServer: { workers: 8, ms: 3 }, database: { workers: 16, ms: 8 }, cache: { capacity: 2000 } },
  goals: { p99Ms: { suggest: 60 }, maxFailed: 0.001 },
  budget: { monthly: 850 },
  lbDefault: "roundRobin",
  scenarios: [
    { id: "normal", name: "A normal hour", hidden: false, what: "1,200 suggestions a second.", traffic: { suggest: { rps: 1200 } } },
    { id: "peak", name: "Evening peak", hidden: false, what: "2,400 suggestions a second." },
    { id: "slowapp", name: "One server slows down", hidden: true, what: "One app server is 5× slower from 10 s to 20 s (a noisy neighbour on its host).", faults: [{ kind: "slow", target: "app", which: "one", atMs: 10_000, untilMs: 20_000, factor: 5 }] },
    { id: "trend", name: "Something is trending", hidden: true, what: "Suggestions jump to 3,600 a second from 10 s to 15 s.", traffic: { suggest: { steps: [{ atMs: 10_000, rps: 3600 }, { atMs: 15_000, rps: 2400 }] } } },
  ],
  hints: [
    "Run the peak and check the bottleneck. Could the search index answer every keystroke on its own?",
    "A few prefixes are typed again and again. A cache answers those in about a millisecond.",
    "When one server slows down, a load balancer taking turns keeps sending it the same share, and its line grows. Which policy sends work to whichever server is free?",
  ],
  reference: () =>
    build([...usersOf(autocomplete, "lb"), lbOf("lb", "Load balancer", ids("app", 4), "leastOutstanding"), ...appsOf(autocomplete, 4, [{ to: "cache1" }]), cacheOf(autocomplete, "cache1", "Cache", "db1"), dbOf(autocomplete, "db1", "Search index")], { ...appRoles("app", 4), db1: "db" }),
  lesson:
    "When the limit is on the slowest answers, averages hide the problem. One slow server gets its full share from a load balancer that takes turns, and its queue sets your p99; sending each request to the least busy server routes around it. A cache in front keeps the common prefixes fast.",
  editorial: {
    approach:
      "Answer common prefixes from a cache and the rest from the search index. Then watch the slowest answers: when one app server slows down, a load balancer taking turns keeps sending it its full share, and its waiting line sets your p99. Sending each request to the least busy server routes around it.",
    numbers: [
      ["The search index", "16 at once ÷ 8 ms each = 2,000 a second, below the 2,400 a second at peak."],
      ["The cache", "In the simulator it answered about 75% of suggestions, leaving the index about 600 a second at the peak."],
      ["One app server", "Its own 3 ms, about 2 ms at the cache, and on the 25% that miss, about 9 ms more for the index: about 3 + 2 + 2 = 7 ms on average. So 8 workers ÷ 7 ms ≈ 1,100 a second per server."],
      ["How many", "The 3,600-a-second trend needs more than three running flat out: in the simulator three failed it and four passed."],
      ["The slow server", "5× slower, its own work takes 15 ms, about 19 ms with the cache and the misses, so it manages about 420 a second. Taking turns sends it a quarter of 2,400 = 600 a second: its line grows until requests time out."],
    ],
    design: [
      "Users → a load balancer set to least busy → four app servers → one cache → the search index.",
    ],
    scenarios: {
      slowapp: "One app server is 5× slower for 10 s. With round robin, about 11% of requests failed in the simulator; least busy sends the slow server only what it can take.",
      trend: "Suggestions jump to 3,600 a second for 5 s. It tests app server headroom.",
    },
    mistakes: [
      "Keeping round robin, the policy a new load balancer starts with here: it passes both samples, then fails the slow server.",
      "No cache: the search index can't keep up at the peak, and nearly every request times out.",
      "Three app servers: they pass the samples but not the trend.",
    ],
    beyond: [
      "Real autocomplete precomputes the top suggestions for every prefix (often in a trie) instead of searching on each keystroke, and refreshes them in the background.",
      "The browser waits a moment after each keystroke before asking (debouncing) and cancels requests for prefixes the user has typed past, which cuts the traffic a lot.",
      "For tight tail limits, some systems send a second copy of a slow request to another server and take whichever answers first (hedged requests). The simulator doesn't model that.",
    ],
  },
};

const productPage: Problem = {
  id: "product-page",
  title: "Product page",
  difficulty: "medium",
  brief:
    "A shop's product page shows details from your database plus the live price, the stock level and the reviews, each from another team's service. The page can only answer once all four are back. Price and stock change by the second; reviews hardly change.",
  facts: [
    ["Page views at peak", "500/s"],
    ["Services called", "price, stock, reviews"],
    ["Slowest 1% (p99)", "under 250 ms"],
    ["Budget", "$1,350 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. Pages built from several services' answers are how most large shops work.",
  concepts: [
    { key: "caching", label: "Caching" },
    { key: "loadBalancing", label: "Load balancing" },
  ],
  requests: [{ id: "views", label: "Page views", rps: 500, op: "read", timeoutMs: 1500, keys: { count: 20_000, skew: 1 }, note: "opening a product page" }],
  outside: [
    { id: "price", label: "Price service", workers: 32, ms: 20, note: "the pricing team's service; prices change by the second" },
    { id: "stock", label: "Stock service", workers: 32, ms: 30, note: "the warehouse team's service; stock changes by the second" },
    { id: "reviews", label: "Reviews service", workers: 24, ms: 60, note: "the reviews team's service; slow, and reviews hardly change" },
  ],
  mustReach: { views: ["price", "stock", "reviews"] },
  freshOnly: ["price", "stock"],
  machines: { appServer: { workers: 16, ms: 4 }, database: { workers: 16, ms: 5 }, cache: { capacity: 2000 } },
  goals: { p99Ms: { views: 250 }, maxFailed: 0.001 },
  budget: { monthly: 1350 },
  scenarios: [
    { id: "normal", name: "A normal hour", hidden: false, what: "250 page views a second.", traffic: { views: { rps: 250 } } },
    { id: "peak", name: "Evening peak", hidden: false, what: "500 page views a second." },
    { id: "slowreviews", name: "Reviews slow down", hidden: true, what: "The reviews service is twice as slow from 10 s to 20 s.", faults: [{ kind: "slow", target: "outside", node: "reviews", which: "all", atMs: 10_000, untilMs: 20_000, factor: 2 }], goals: { p99Ms: { views: 600 } } },
    { id: "sale", name: "A flash sale", hidden: true, what: "Page views double to 1,000 a second from 10 s to 15 s.", traffic: { views: { steps: [{ atMs: 10_000, rps: 1000 }, { atMs: 15_000, rps: 500 }] } } },
  ],
  hints: [
    "Run the peak. Your server calls four places one after another: how long does a page take if you add their times up?",
    "The four answers don't depend on each other. Select an app server and set its calls to happen all at once: the page then waits only for the slowest.",
    "The reviews service can't keep up with every page view on its own, and reviews hardly change. A cache in front of it answers most of them.",
  ],
  reference: () =>
    build(
      [
        ...usersOf(productPage, "lb"),
        lbOf("lb", "Load balancer", ids("app", 4)),
        ...appsOf(productPage, 4, [{ to: "db1" }, { to: "price" }, { to: "stock" }, { to: "rcache" }], { parallel: true }),
        dbOf(productPage, "db1", "Product database"),
        cacheOf(productPage, "rcache", "Reviews cache", "reviews"),
        ...outsideOf(productPage),
      ],
      { ...appRoles("app", 4), db1: "db" },
    ),
  lesson:
    "A page that waits on several services is as slow as their sum if you call them in turn, and only as slow as the slowest if you call them at once. Cache what changes slowly, like reviews, and read what changes by the second, like price and stock, fresh.",
  editorial: {
    approach:
      "The four answers don't depend on each other, so the app server asks for them all at once and waits only for the slowest. Reviews hardly change and their service is slow and small, so a cache sits in front of it. Price and stock change by the second, so they're read fresh. Then size the app servers, which hold a worker until the slowest answer is back.",
    numbers: [
      ["One after another", "About 4 + 5 + 20 + 30 ms on average, plus 60 ms for reviews on the third of views that miss the cache, plus the trips between them. In the simulator the slowest 1% took about 290 ms, past the 250 ms limit."],
      ["The reviews service", "24 at once ÷ 60 ms each = 400 a second, below the 500 page views a second at peak. In the simulator the cache answered about two thirds of views, leaving the service about 170 a second."],
      ["One app server", "Each holds a worker for its own 4 ms plus the slowest of the four calls: about 55 ms on average in the simulator. So 16 workers ÷ 55 ms ≈ 290 pages a second per server."],
      ["How many", "Two cover the 500-a-second peak, but not the 1,000-a-second sale: in the simulator two failed the reviews slowdown and the sale, three failed the sale, and four passed everything."],
    ],
    design: [
      "Users → a load balancer → four app servers, each set to make its calls all at once.",
      "Each app server calls the product database, the price service, the stock service and a reviews cache, which asks the reviews service on a miss.",
    ],
    scenarios: {
      slowreviews: "Reviews are twice as slow for 10 s. Cache misses take longer, so app servers hold their workers longer: it tests their headroom.",
      sale: "Page views double to 1,000 a second for 5 s. It tests the app servers and the stock service's room.",
    },
    mistakes: [
      "Calling the services one after another: the page waits for the sum of their times.",
      "No reviews cache: the reviews service can't keep up, and most pages time out.",
      "Caching price or stock: shoppers would see old prices and stock. The structure check rejects it.",
    ],
    beyond: [
      "In the simulator, one failed call fails the whole page. Real pages give each call its own short timeout and show the page without the part that's missing: a product page without reviews is better than no page.",
      "Calling services at once means the page is as slow as the slowest of them, so one service's bad moment hits every page. Teams agree on time limits for each service and watch the slowest 1%, not the average.",
      "Real shops often do cache price and stock for a second or two. Here they are read fresh so the lesson stays clear: cache what changes slowly.",
    ],
  },
};

const flashSale: Problem = {
  id: "flash-sale-orders",
  title: "Flash-sale orders",
  difficulty: "medium",
  brief:
    "A shop's flash sale opens at a set time. Shoppers place orders and check on orders they've placed, and both need the database. When the sale opens, orders arrive twenty times faster than usual for a few seconds, far more than the database can write. Every order must be saved, but the shopper only needs to hear \"order received\" straight away: the order can be written moments later. Checking an order must stay fast throughout.",
  facts: [
    ["Order checks", "600/s"],
    ["Orders", "100/s, 2,000/s as the sale opens"],
    ["Orders lost", "none allowed"],
    ["Budget", "$650 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. Real sales see far more, but a burst many times the database's speed is the usual shape.",
  concepts: [{ key: "loadBalancing", label: "Load balancing" }],
  requests: [
    { id: "checks", label: "Order checks", rps: 600, op: "read", timeoutMs: 1000, keys: { count: 1_000_000, skew: 0 }, note: "shoppers checking an order" },
    { id: "orders", label: "Orders", rps: 100, op: "write", timeoutMs: 2000, keys: { count: 1_000_000, skew: 0 }, note: "placing an order" },
  ],
  machines: { appServer: { workers: 16, ms: 4 }, database: { workers: 16, ms: 10 }, cache: { capacity: 1000 } },
  goals: { p99Ms: { checks: 100, orders: 100 }, maxFailed: 0.001, queue: { what: "Orders", maxLost: 0, maxWaitingAtEnd: 100 } },
  budget: { monthly: 650 },
  scenarios: [
    { id: "before", name: "Before the sale", hidden: false, what: "300 order checks and 30 orders a second.", traffic: { checks: { rps: 300 }, orders: { rps: 30 } } },
    { id: "sale", name: "During the sale", hidden: false, what: "600 order checks and 100 orders a second." },
    { id: "opens", name: "The sale opens", hidden: true, what: "Orders jump to 2,000 a second from 10 s to 15 s.", traffic: { orders: { steps: [{ atMs: 10_000, rps: 2000 }, { atMs: 15_000, rps: 100 }] } } },
    { id: "long", name: "A longer opening", hidden: true, what: "Orders run at 1,200 a second from 10 s to 25 s.", traffic: { orders: { steps: [{ atMs: 10_000, rps: 1200 }, { atMs: 25_000, rps: 100 }] } } },
  ],
  hints: [
    "Add up what the database does during the sale: order checks plus orders. Now imagine orders at 2,000 a second.",
    "The shopper doesn't need the order written before hearing \"received\". Put orders on a queue: it answers at once, and its consumers write them to the database.",
    "Consumers decide how hard the queue hits the database. Too few and the backlog never clears; too many and order checks wait behind the writes. Give the queue room for the whole backlog too.",
  ],
  reference: () =>
    build(
      [...usersOf(flashSale, "lb"), lbOf("lb", "Load balancer", ids("app", 2)), ...appsOf(flashSale, 2, [{ to: "db1", on: "read" }, { to: "orderq", on: "write" }]), queueOf("orderq", "Order queue", "db1", 16, 10_000), dbOf(flashSale, "db1", "Database")],
      { ...appRoles("app", 2), db1: "db" },
    ),
  lesson:
    "A queue turns a burst you can't handle into a steady stream you can: it answers at once and lets the database work through the backlog at its own pace. The number of consumers is the dial: enough to clear the backlog in time, few enough to leave the database room for everything else.",
  editorial: {
    approach:
      "The shopper needs to hear \"received\", not to have the order written. So app servers put orders on a queue, which answers in about a millisecond, and the queue's consumers write them to the database at a pace it can take. Order checks go straight to the database, which keeps room for them because the consumers never flood it.",
    numbers: [
      ["The database", "16 queries at once ÷ 10 ms each = 1,600 a second. Order checks use about 600 of that. When the sale opens, 2,000 orders a second on top is far more than it has: written directly, 29% of all requests failed in the simulator."],
      ["Consumers", "Each consumer writes one order at a time: 10 ms at the database plus the trip there and back, so about 85 a second. Beside the checks the database has room for about 1,000 orders a second, so it takes about 12 consumers to use it. With 16 the database is full while the backlog lasts, but only a few writes are ever in line, so checks wait a few milliseconds longer at most."],
      ["The backlog", "When the sale opens, 10,000 orders arrive in 5 s while about 1,000 a second are written, so thousands wait in the queue. It needs room for them: the default 1,000 and even 3,000 turned orders away in the simulator; 10,000 is plenty."],
      ["In the simulator", "With 10 consumers or fewer, orders were still waiting at the end of the longer opening; 16 to 24 passed everything; with 32 or more the writes flooded the database and order checks' slowest 1% passed 200 ms."],
    ],
    design: [
      "Users → a load balancer → two app servers. One can't take the opening burst on its own.",
      "Order checks (reads) go straight to the database. Orders (writes) go to the order queue.",
      "The order queue has 16 consumers and room for 10,000 orders, and writes them to the database.",
    ],
    scenarios: {
      opens: "Orders jump to 2,000 a second for 5 s. It tests that orders go through a queue big enough for the backlog, and that the consumers don't flood the database.",
      long: "Orders run at 1,200 a second for 15 s. The backlog grows the whole time, so it tests that the consumers write fast enough to clear it before the run ends.",
    },
    mistakes: [
      "Writing orders straight to the database: fine during the sale, but when it opens the database falls behind and requests time out.",
      "The queue's default size of 1,000: it fills when the sale opens and turns orders away.",
      "Too few consumers: with 10 or fewer, the longer opening's backlog is still there at the end.",
      "Too many consumers: with 32 or more, writes fill the database and order checks slow down, holding up the app servers too.",
      "One app server: it can't take 2,000 orders a second on top of the checks.",
    ],
    beyond: [
      "A shopper who checks an order straight after placing it may not find it yet: it's still in the queue. Real shops show \"processing\" for orders they've accepted but not yet written.",
      "A flash sale has limited stock. Taking an order must reserve an item atomically (one row update or a counter in a fast store), or two shoppers buy the last one.",
      "Queues deliver at least once, so a consumer may write the same order twice after a crash. Give each order an ID and write it so a repeat does nothing.",
    ],
  },
};

const foodDelivery: Problem = {
  id: "food-delivery",
  title: "Food delivery orders",
  difficulty: "medium",
  brief:
    "Customers browse restaurants and menus, and place orders. An order is saved, then paid through an outside payment provider, and it's confirmed only once the payment goes through, so the customer waits for that answer. The provider usually takes a fraction of a second but sometimes slows to a crawl. When it does, orders can't be paid, but browsing must keep working.",
  facts: [
    ["Browsing at peak", "1,200/s"],
    ["Orders at peak", "60/s"],
    ["Payment provider", "about 200 ms per payment"],
    ["Budget", "$900 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. Apps of this kind serve far more, but one slow outside service is the usual shape.",
  concepts: [{ key: "loadBalancing", label: "Load balancing" }],
  requests: [
    { id: "browse", label: "Browsing", rps: 1200, op: "read", timeoutMs: 1000, keys: { count: 20_000, skew: 1 }, note: "looking at restaurants and menus" },
    { id: "orders", label: "Orders", rps: 60, op: "write", timeoutMs: 5000, keys: { count: 1_000_000, skew: 0 }, note: "placing and paying for an order" },
  ],
  outside: [{ id: "pay", label: "Payment provider", workers: 64, ms: 200, note: "a payment company's service; sometimes it slows right down" }],
  mustReach: { orders: ["pay"] },
  waitFor: ["pay"],
  machines: { appServer: { workers: 16, ms: 4 }, database: { workers: 16, ms: 6 }, cache: { capacity: 2000 } },
  goals: { p99Ms: { browse: 100, orders: 1500 }, maxFailed: 0.001 },
  budget: { monthly: 900 },
  scenarios: [
    { id: "lunch", name: "Lunchtime", hidden: false, what: "600 people browsing and 30 orders a second.", traffic: { browse: { rps: 600 }, orders: { rps: 30 } } },
    { id: "dinner", name: "Dinner peak", hidden: false, what: "1,200 people browsing and 60 orders a second." },
    { id: "slowpay", name: "Payments crawl", hidden: true, what: "The payment provider is 20× slower from 10 s to 20 s. Orders may fail (up to 5% of all requests), but browsing must stay fast.", faults: [{ kind: "slow", target: "outside", node: "pay", which: "all", atMs: 10_000, untilMs: 20_000, factor: 20 }], goals: { maxFailed: 0.05, p99Ms: { browse: 100, orders: 20_000 } } },
    { id: "rush", name: "A browsing rush", hidden: true, what: "Browsing doubles to 2,400 a second from 10 s to 15 s.", traffic: { browse: { steps: [{ atMs: 10_000, rps: 2400 }, { atMs: 15_000, rps: 1200 }] } } },
  ],
  hints: [
    "Run the dinner peak and compare how long an order holds an app server's worker with how long a browse does.",
    "Now imagine each payment taking 4 seconds. Orders hold workers far longer, and browsing waits behind them in the same line.",
    "Give orders their own app servers behind their own load balancer, so a slow payment can only use up order workers. Connect each users block to its own load balancer.",
  ],
  reference: () =>
    build(
      [
        ...usersOf(foodDelivery, "", { route: { browse: "browselb", orders: "orderlb" } }),
        lbOf("browselb", "Browsing load balancer", ids("app", 2)),
        lbOf("orderlb", "Order load balancer", ["ord1"]),
        ...appsOf(foodDelivery, 2, [{ to: "db1" }]),
        ...appsOf(foodDelivery, 1, [{ to: "db1" }, { to: "pay" }], { prefix: "ord", label: "Order server" }),
        dbOf(foodDelivery, "db1", "Database"),
        ...outsideOf(foodDelivery),
      ],
      { ...appRoles("app", 2), ord1: "app", db1: "db" },
    ),
  lesson:
    "Keep work that waits on something slow apart from work that doesn't. With separate pools of servers (bulkheads, like a ship's watertight compartments), a slow payment provider fills only the order servers, and browsing never notices.",
  editorial: {
    approach:
      "An app server's workers wait for whatever they call. A browse holds one for a few milliseconds; an order holds one for the whole payment. When payments crawl, orders hold every worker in a shared pool and browsing queues behind them. So give orders their own app server and load balancer: a slow provider can then only use up order workers.",
    numbers: [
      ["A browse", "About 4 ms on the app server plus about 6 ms at the database: one app server's 16 workers handle well over 1,000 a second."],
      ["An order", "Saving it, then about 200 ms for the payment. 60 orders a second keep about 12 workers busy, most of one server."],
      ["When payments crawl", "At 20× slower, a payment takes about 4 s. 60 orders a second would need 240 workers waiting at once, more than four app servers have. In a shared pool, browsing waits behind them: in the simulator 67% of all requests failed with four shared servers."],
      ["Time limits don't save a shared pool", "With a time limit on the payment call (500 ms with a retry, or 1 s) a shared pool still failed in the simulator: 22% to 49% of requests, and browsing's slowest 1% passed 900 ms. The workers spend the slowdown waiting out time limits."],
    ],
    design: [
      "Browsing users → a browsing load balancer → two app servers → the database. Two keep browsing fast in the rush.",
      "Order users → an order load balancer → one order server, which saves the order in the database and then calls the payment provider.",
      "No cache is needed: the database answers browsing in a few milliseconds.",
    ],
    scenarios: {
      slowpay: "The payment provider is 20× slower for 10 s. Orders time out (about 3% of all requests in the simulator) but browsing must keep its 100 ms limit. It tests that orders have their own servers.",
      rush: "Browsing doubles to 2,400 a second for 5 s. It tests that the browsing servers have room: one alone falls behind.",
    },
    mistakes: [
      "One pool of app servers for both: it passes both samples, then browsing fails with the payments.",
      "A shorter time limit on the payment call instead of separate servers: browsing still fails, as the numbers above show.",
      "Putting payments on a queue to answer at once: the customer would be told the order is placed before knowing it's paid. The structure check rejects it.",
    ],
    beyond: [
      "Real apps also stop calling a provider that's failing (a circuit breaker) and tell the customer at once, instead of making each order wait for its time limit.",
      "Retrying a payment can charge twice. Payment providers accept an idempotency key with each charge, so a retry returns the first result.",
      "Many apps offer a second payment provider and switch to it when the first is slow, or let the customer pick another method.",
    ],
  },
};

const tatkalBooking: Problem = {
  id: "tatkal-booking",
  title: "Tatkal-style ticket booking",
  difficulty: "hard",
  brief:
    "Tickets for tomorrow's trains go on sale at 10:00 sharp, and for those first seconds far more people try to book than the booking servers can handle. No design within the budget serves everyone. The people who get through must be booked quickly, and the rest should hear \"try again\" at once, not wait until their app gives up.",
  facts: [
    ["Bookings, busy morning", "1,500/s"],
    ["At 10:00", "10,000/s for 10 s"],
    ["One booking server", "about 640 bookings/s"],
    ["Budget", "$1,050 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. Real ticket rushes are bigger, but demand many times capacity for a few seconds is the real shape.",
  concepts: [{ key: "loadBalancing", label: "Load balancing" }],
  requests: [{ id: "book", label: "Bookings", rps: 1500, op: "write", timeoutMs: 3000, keys: { count: 100_000, skew: 0 }, note: "trying to book a ticket" }],
  waitForSave: ["book"],
  machines: { appServer: { workers: 16, ms: 20 }, database: { workers: 32, ms: 4 }, cache: { capacity: 1000 } },
  goals: { p99Ms: { book: 300 }, maxFailed: 0.001 },
  budget: { monthly: 1050 },
  scenarios: [
    { id: "quiet", name: "A quiet morning", hidden: false, what: "300 bookings a second.", traffic: { book: { rps: 300 } } },
    { id: "busy", name: "A busy morning", hidden: false, what: "1,500 bookings a second." },
    { id: "rush", name: "The 10:00 rush", hidden: true, what: "Bookings jump to 10,000 a second from 10 s to 20 s. Up to 75% of requests may be turned away, but those served must be quick (p99 under 500 ms).", traffic: { book: { steps: [{ atMs: 10_000, rps: 10_000 }, { atMs: 20_000, rps: 1500 }] } }, goals: { maxFailed: 0.75, p99Ms: { book: 500 } } },
    { id: "rushslow", name: "The rush, with a slow server", hidden: true, what: "The 10:00 rush, with one booking server 4× slower throughout it. The same limits apply.", traffic: { book: { steps: [{ atMs: 10_000, rps: 10_000 }, { atMs: 20_000, rps: 1500 }] } }, faults: [{ kind: "slow", target: "app", which: "one", atMs: 10_000, untilMs: 20_000, factor: 4 }], goals: { maxFailed: 0.75, p99Ms: { book: 500 } } },
  ],
  hints: [
    "One booking server handles about 640 bookings a second. At 10,000 a second, where do the rest wait, and for how long?",
    "A request that waits 3 seconds and then fails is worse than one turned away at once: the server still does its work after the user has gone. Select an app server and give its waiting line a limit.",
    "Size the limit in time: a server that finishes about 640 a second clears 30 waiting in about 50 ms. Leave room for a server that slows down.",
  ],
  reference: () =>
    build(
      [...usersOf(tatkalBooking, "lb"), lbOf("lb", "Load balancer", ids("app", 3)), ...appsOf(tatkalBooking, 3, [{ to: "db1" }], { label: "Booking server" }).map((n) => ({ ...n, queueCap: 30 }) as DesignNode), dbOf(tatkalBooking, "db1", "Database")],
      { ...appRoles("app", 3), db1: "db" },
    ),
  lesson:
    "When demand is beyond any design, decide who gets served. A short waiting line with fast rejections keeps servers doing useful work; an endless one makes everyone wait and time out, while the servers work for people who have already gone.",
  editorial: {
    approach:
      "Three booking servers handle about 1,900 bookings a second; at 10:00, 10,000 arrive. Most can't be served by any design within the budget, so the question is how they fail. Give each server's waiting line a short limit: beyond it, a request is turned away at once, and those let in are served in milliseconds.",
    numbers: [
      ["One booking server", "A worker is busy for its own 20 ms plus about 5 ms waiting for the database, so 16 workers ÷ 25 ms = 640 bookings a second. Two servers manage about 1,280, short of the busy morning's 1,500, and failed the sample in the simulator; three run at about 80%."],
      ["The rush", "10,000 a second against about 1,900: roughly four in five must be turned away while it lasts. Over the whole run that's about 64% of requests, under the 75% allowed."],
      ["With no limit", "The line grows by about 8,000 a second. Everyone waits past 3 s and gives up, and the servers keep working on requests nobody is waiting for. In the simulator 86% failed and the slowest 1% of those served took almost 3 s."],
      ["Sizing the limit", "A server clears its line at about 640 a second, so a limit of 30 means about 50 ms of waiting, and about 160 ms on a server 4× slower. In the simulator limits up to 50 passed both rush scenarios; 100 passed the first but not the slow server (672 ms); 300 or more failed both."],
    ],
    design: [
      "Users → a load balancer → three booking servers → the database.",
      "Each booking server turns requests away once 30 are waiting.",
    ],
    scenarios: {
      rush: "Bookings jump to 10,000 a second for 10 s. It tests that the servers turn the excess away at once instead of letting everyone wait.",
      rushslow: "The same rush with one server 4× slower. Its line drains four times more slowly, so it tests that the limit is small enough even for a slow server.",
    },
    mistakes: [
      "No waiting-line limit: it passes both samples, then almost every booking in the rush times out.",
      "A limit that's too big: 300 waiting at 640 a second is almost half a second of waiting, too slow even with every server healthy.",
      "Two booking servers: they can't keep up with the busy morning.",
    ],
    beyond: [
      "Real booking sites often put people in a virtual waiting room before the rush and let them in at the rate the servers can take, so being turned away doesn't send everyone straight back.",
      "Two people mustn't get the same seat. Booking must take a seat atomically, for example by locking the row or decrementing a counter in one step, and that store becomes the real bottleneck.",
      "People turned away try again. Clients should wait a random, growing time before each retry, and sites limit how often each account may try, which also slows down booking bots.",
    ],
  },
};

const BANK_RETRY = { timeoutMs: 150, retry: { max: 2, baseMs: 50, capMs: 1000, jitter: true, budget: 0.1 } } as const;

const paymentSwitch: Problem = {
  id: "payment-switch",
  title: "UPI-style payment switch",
  difficulty: "hard",
  brief:
    "A payment switch sits between payment apps and banks. Each payment asks the payer's bank to take the money out, then the payee's bank to put it in, and the switch records it. Banks usually answer in tens of milliseconds, but a few answers take far longer, and now and then a bank slows right down for a few seconds. The switch must keep payments quick without burying a struggling bank in retries.",
  facts: [
    ["Payments at peak", "600/s"],
    ["Payer's bank", "room for about 1,000/s"],
    ["Slowest 1% (p99)", "under 400 ms"],
    ["Budget", "$3,050 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. Real switches handle far more, between many banks; the shape of slow tails and slow banks is the real one.",
  concepts: [{ key: "loadBalancing", label: "Load balancing" }],
  requests: [{ id: "pay", label: "Payments", rps: 600, op: "write", timeoutMs: 2000, keys: { count: 1_000_000, skew: 0 }, note: "one person paying another" }],
  outside: [
    { id: "payer", label: "Payer's bank", workers: 40, ms: 40, cv: 3, note: "most answers are quick, but about 1 in 50 takes over 300 ms" },
    { id: "payee", label: "Payee's bank", workers: 48, ms: 30, cv: 3, note: "the same uneven answer times, with more room" },
  ],
  mustReach: { pay: ["payer", "payee"] },
  waitFor: ["payer", "payee"],
  machines: { appServer: { workers: 64, ms: 2 }, database: { workers: 16, ms: 4 }, cache: { capacity: 1000 } },
  goals: { p99Ms: { pay: 400 }, maxFailed: 0.001 },
  budget: { monthly: 3050 },
  scenarios: [
    { id: "normal", name: "A normal hour", hidden: false, what: "300 payments a second.", traffic: { pay: { rps: 300 } } },
    { id: "peak", name: "Evening peak", hidden: false, what: "600 payments a second." },
    { id: "payerslow", name: "The payer's bank slows down", hidden: true, what: "The payer's bank is 3× slower from 10 s to 15 s. Payments it can't answer may fail (up to 35% of the run), but the switch must recover when the bank does.", faults: [{ kind: "slow", target: "outside", node: "payer", which: "all", atMs: 10_000, untilMs: 15_000, factor: 3 }], goals: { maxFailed: 0.35, p99Ms: { pay: 1500 } } },
    { id: "payeeslow", name: "The payee's bank slows down", hidden: true, what: "The payee's bank is 4× slower from 10 s to 15 s. The same limits apply.", faults: [{ kind: "slow", target: "outside", node: "payee", which: "all", atMs: 10_000, untilMs: 15_000, factor: 4 }], goals: { maxFailed: 0.35, p99Ms: { pay: 1500 } } },
  ],
  hints: [
    "Run the peak. Without a time limit, the banks' slowest answers set your slowest 1%. Select the line from an app server to a bank.",
    "Give each bank call a short time limit and retry it: a second try is usually quick. Check how many retries it takes to stay under 0.1% failed.",
    "When a bank slows down, every call times out and every retry adds to its load, so it may never catch up. A retry budget lets retries be only a share of the traffic.",
  ],
  reference: () =>
    build(
      [...usersOf(paymentSwitch, "lb"), lbOf("lb", "Load balancer", ids("app", 2)), ...appsOf(paymentSwitch, 2, [{ to: "payer", ...BANK_RETRY }, { to: "payee", ...BANK_RETRY }, { to: "db1" }], { label: "Switch server" }), dbOf(paymentSwitch, "db1", "Payment records"), ...outsideOf(paymentSwitch)],
      { ...appRoles("app", 2), db1: "db" },
    ),
  lesson:
    "Retries rescue the slow tail but can sink a struggling service. When everything times out, each retry is more load on the one machine already behind, and it may stay behind even after the cause has gone: a metastable failure. Time limits keep payments quick; a retry budget stops retries becoming the outage.",
  editorial: {
    approach:
      "Each bank call gets a short time limit: a slow answer is abandoned and asked again, and the second try is usually quick. That keeps the slowest 1% low. But when a bank slows down, every call times out and is retried, piling more work on that bank. A retry budget lets retries be at most about a tenth of the traffic, so the bank catches up as soon as it recovers.",
    numbers: [
      ["The banks' slow tail", "A bank answers in about 40 ms on average, but about 1 answer in 20 takes over 150 ms and 1 in 50 over 300 ms. Waiting for every answer, the slowest 1% of payments took about 600 ms in the simulator, past the 400 ms limit."],
      ["Time limit and retries", "At a 150 ms limit, about 5% of calls are retried. With one retry, 0.4% of payments still failed (both tries slow); with two, almost none did (0.02%). A 100 ms limit retried too many and 0.5% failed."],
      ["The payer's bank's room", "40 at once ÷ 40 ms = 1,000 a second, against 600 payments plus retries. At 3× slower it manages about 330 a second: every call times out."],
      ["Without a budget", "Each payment then tries the bank three times, so the bank is asked for up to 1,800 a second. It falls far behind and stays there after it recovers: in the simulator 73% of the run's payments failed. With a 10% budget, 29% failed, roughly the slowdown alone, and the switch recovered at once."],
    ],
    design: [
      "Users → a load balancer → two switch servers. One alone has too few workers when a bank slows: they all wait on it.",
      "Each switch server calls the payer's bank, then the payee's bank, then records the payment.",
      "Each bank call has a 150 ms time limit, two retries, and a 10% retry budget.",
    ],
    scenarios: {
      payerslow: "The payer's bank is 3× slower for 5 s. It tests that retries stop growing when everything is failing, so the bank recovers when it speeds up again.",
      payeeslow: "The payee's bank is 4× slower for 5 s. It has more room, but plain retries still overwhelm it: the slowest 1% passed 1.9 s in the simulator.",
    },
    mistakes: [
      "No time limit on the bank calls: the slow tail sets the slowest 1%.",
      "A time limit with one retry: rare double-slow answers fail 0.4% of payments, more than the 0.1% allowed.",
      "Retries without a budget: they pass both samples, then turn a 5-second slowdown into an outage.",
      "One switch server: when a bank slows, all its workers wait on that bank.",
    ],
    beyond: [
      "Retrying a debit is only safe if the bank recognises the repeat. Real switches give every payment a unique transaction ID that each bank uses to ignore duplicates.",
      "After a time limit the payment's real outcome is unknown: the bank may have taken the money. Real systems check the status with the bank, and reverse a debit if the credit never happens, rather than just reporting failure.",
      "Real switches also watch each bank's success rate and stop sending to one that's failing (a circuit breaker), telling users at once that the bank is down.",
    ],
  },
};

const supportChatbot: Problem = {
  id: "support-chatbot",
  title: "Support chatbot",
  difficulty: "hard",
  brief:
    "A shop answers customer questions with an AI agent. For each chat, an app server searches the shop's documents, then asks an LLM three times: to plan, to write and to check the answer. During a sale, four times as many people ask at once. The LLM is run by someone else, who limits how much you can use it each minute and charges for every token.",
  facts: [
    ["Chats in a sale", "8/s"],
    ["LLM calls for each chat", "3"],
    ["LLM plan, for each model", "200,000 output tokens a minute"],
    ["Budget", "$140,000 a month"],
  ],
  scaleNote: "Prices are example list prices. Model speeds, and 3 in 10 questions being repeats, are example numbers too. The limit is held second by second, as LLM providers may do.",
  concepts: [
    { key: "caching", label: "Caching" },
    { key: "aiAgents", label: "AI agents" },
  ],
  requests: [{ id: "chats", label: "Chats", rps: 2, op: "read", timeoutMs: 60_000, keys: { count: 10_000, skew: 1 }, note: "customers asking a question" }],
  machines: { appServer: { workers: 4, ms: 20 }, database: { workers: 16, ms: 10 }, cache: { capacity: 1000 } },
  ai: { llmCalls: 3, requestsPerMin: 1000, outputPerMin: 200_000, promptTokens: 600, answerTokens: 300, gb: 2, passages: 3 },
  goals: { p99Ms: {}, meanMs: { chats: 14_000 }, maxFailed: 0.01, minLargeShare: 0.5, maxRunCost: 140_000 },
  budget: {},
  scenarios: [
    { id: "normal", name: "A normal hour", hidden: false, what: "2 chats a second." },
    { id: "sale", name: "The sale", hidden: false, what: "2 chats a second, jumping to 8 from 10 s to 20 s.", traffic: { chats: { steps: [{ atMs: 10_000, rps: 8 }, { atMs: 20_000, rps: 2 }] } } },
    { id: "outage", name: "The large model is down", hidden: true, what: "2 chats a second. Every LLM API using the large model takes no new calls from 10 s to 20 s. The share on the large model isn't checked here.", faults: [{ kind: "crash", target: "largeModel", which: "all", atMs: 10_000, untilMs: 20_000 }], goals: { minLargeShare: undefined } },
  ],
  hints: [
    "Run the sale and look for the block marked Bottleneck. How many calls a second do 200,000 output tokens a minute allow, at 300 tokens an answer?",
    "3 in 10 questions have been asked before. A cache between the app server and the LLM API answers those without using the limit, or any money.",
    "Connect the LLM API to a second one. It then takes the calls the first refuses. Which model should it be, if the large one can go down?",
  ],
  reference: () =>
    build(
      [
        ...usersOf(supportChatbot, "app1"),
        ...appsOf(supportChatbot, 1, [{ to: "docs" }, { to: "cache1" }], { label: "Chat app" }).map((n) => ({ ...n, llmCalls: 3 }) as DesignNode),
        vectorOf(supportChatbot, "docs", "Document search"),
        cacheOf(supportChatbot, "cache1", "Answer cache", "llm1"),
        llmOf(supportChatbot, "llm1", "LLM API", "large", "llm2"),
        llmOf(supportChatbot, "llm2", "Backup LLM", "small"),
      ],
      appRoles("app", 1),
    ),
  lesson:
    "With an LLM in the path, your servers are rarely the bottleneck: the provider's limit is, and tokens are most of the bill. Ask it less, by caching repeat answers, and give it a backup on a different model, so a busy minute or an outage means a simpler answer instead of none.",
  editorial: {
    approach:
      "The LLM's limit decides how many chats get an answer, so more servers don't help. A cache in front of it answers repeat questions, which cuts both the calls and the bill. A backup on the small model then takes the calls the large one refuses in the sale, or can't take when it is down.",
    numbers: [
      ["What the limit allows", "200,000 output tokens a minute ÷ 300 tokens an answer ÷ 60 ≈ 11 calls a second. At 3 calls each, that's under 4 chats a second."],
      ["What the sale needs", "8 chats × 3 calls = 24 calls a second, more than twice the limit. With 3 in 10 answered by the cache, about 17 are left: still too many for one model, but within the 22 that two allow."],
      ["What one call costs", "The prompt is 600 tokens plus 3 passages of about 300, so 1,500 in. On the large model that's 1,500 × $2 + 300 × $10, for a million of each = $0.006. On the small one it's $0.0003."],
      ["The monthly bill", "About 4 chats a second on average is 10.5 million a month, or 31.5 million LLM calls. With a backup but no cache, the simulator put that at about $149,000. Answering repeats from the cache brings it to about $133,000."],
    ],
    design: [
      "Customers → a chat app on one small app server. It is free to work on other chats while it waits for the LLM, so one is enough.",
      "The chat app searches the documents, then sends its LLM calls through the cache to the large model.",
      "The large model's one line goes to a second LLM API on the small model: its backup.",
      "Another answer that passes: a round-robin load balancer that splits the calls evenly between the two models, with three retries. It costs about $73,000, but the small model then writes half of everything, even on a quiet day.",
    ],
    scenarios: {
      outage: "The large model takes no new calls for 10 s. It tests that the backup is a different model: a second large one goes down with the first.",
    },
    mistakes: [
      "One LLM API on its own: in the sale it refuses calls, and only about 72% of chats got an answer in the simulator. Four app servers did no better.",
      "A backup but no cache: nearly every chat is answered, but slowly (17 s on average in a normal hour) and for about $149,000.",
      "A cache but no backup: some runs of the sale lose a few chats, and only about 55% were answered when the large model went down.",
      "A second large model as the backup: it passes both samples, then goes down with the first.",
      "The small model first: quick and cheap, but in the sale only about 1 call in 10 reached the large model.",
    ],
    beyond: [
      "Only cache answers that are the same for everyone. \"Where is my order?\" must never be answered from someone else's chat.",
      "Real chat apps show words as they are written, so people start reading after a second or two instead of waiting for the full answer.",
      "Test the small model on real questions before relying on it as a backup, and send it only the kinds it answers well.",
      "An agent can keep calling the LLM in a loop. Real systems cap the steps and the tokens one chat may use.",
    ],
  },
};

const photoSharing: Problem = {
  id: "photo-sharing",
  title: "Photo sharing app",
  difficulty: "medium",
  brief:
    "People open pages and look at photos. A photo is a big file, so sending them is most of the work and most of the bill, and when a post goes viral three times as many are viewed at once. Each page is made for one person, and asks a Suggestions service what to show next. Another team runs it, and now and then it turns very slow.",
  facts: [
    ["Photos in a viral post", "90/s"],
    ["Page loads", "20/s"],
    ["Each photo", "200 KB"],
    ["Budget", "$2,900 a month"],
  ],
  scaleNote: "Prices are example prices based on AWS. Answer times, about 20 ms from a CDN and 100 ms from file storage, are example numbers. So is how popular each of the 10,000 photos is.",
  concepts: [
    { key: "caching", label: "Caching" },
    { key: "youtube", label: "How YouTube sends video" },
  ],
  requests: [
    { id: "photos", label: "Photo views", rps: 30, op: "read", timeoutMs: 2000, keys: { count: 10_000, skew: 1 }, note: "people looking at photos", files: true },
    { id: "pages", label: "Page loads", rps: 20, op: "read", timeoutMs: 2000, keys: { count: 10_000, skew: 1 }, note: "people opening a page" },
  ],
  machines: { appServer: { workers: 8, ms: 20 }, database: { workers: 16, ms: 10 }, cache: { capacity: 1000 } },
  outside: [{ id: "suggest", label: "Suggestions", workers: 16, ms: 30, note: "another team's service that picks what to show next. A page still works without it" }],
  mustReach: { pages: ["suggest"] },
  files: { gb: 500, fileKb: 200, what: "photo", maxKeepMs: 3_600_000, optional: ["suggest"] },
  goals: { p99Ms: {}, meanMs: { photos: 60 }, maxFailed: 0.01, minAnswered: { photos: 0.99, pages: 0.99 }, minWhole: { pages: 0.95 }, maxRunCost: 2900 },
  budget: {},
  scenarios: [
    { id: "normal", name: "A normal day", hidden: false, what: "30 photos and 20 pages a second." },
    { id: "viral", name: "A viral post", hidden: false, what: "Photo views jump from 30 to 90 a second from 10 s to 20 s.", traffic: { photos: { steps: VIRAL } } },
    { id: "slow", name: "Suggestions turns slow", hidden: true, what: "Suggestions is 100 times slower from 10 s to 20 s. Pages may leave it out here.", faults: [{ kind: "slow", target: "outside", node: "suggest", which: "one", atMs: 10_000, untilMs: 20_000, factor: 100 }], goals: { minWhole: undefined } },
    { id: "both", name: "Viral, while Suggestions is slow", hidden: true, what: "Photo views jump to 90 a second while Suggestions is 100 times slower. Pages may leave it out here.", traffic: { photos: { steps: VIRAL } }, faults: [{ kind: "slow", target: "outside", node: "suggest", which: "one", atMs: 10_000, untilMs: 20_000, factor: 100 }], goals: { minWhole: undefined } },
  ],
  hints: [
    "Passing a photo along keeps an app server's worker busy the whole time. Do photos need to touch your server at all?",
    "Put a CDN in front of file storage and send photo views to it. How long may it keep a copy, if a changed photo must show within an hour?",
    "Click the line to Suggestions. A page can be answered without it, and a circuit breaker stops the page waiting for something that keeps failing.",
  ],
  reference: () =>
    build(
      [
        ...usersOf(photoSharing, "", { route: { photos: "cdn1", pages: "app1" } }),
        cdnOf("cdn1", "CDN", "files1"),
        filesOf(photoSharing, "files1", "File storage"),
        ...appsOf(photoSharing, 1, [{ to: "db1" }, SUGGEST], { label: "App server" }),
        dbOf(photoSharing, "db1", "Database"),
        ...outsideOf(photoSharing),
      ],
      { ...appRoles("app", 1), db1: "db" },
    ),
  lesson:
    "Keep big files away from your servers. A CDN in front of file storage costs about the same as sending the files yourself, and is several times faster, but a changed file can look old for as long as you let it keep copies. And a part the page can do without should never be able to stop the page.",
  editorial: {
    approach:
      "Photos never touch the app server: they go to a CDN, which fetches the ones it doesn't have from file storage. That leaves one small group of workers free to make pages. The call to Suggestions gets a time limit, a circuit breaker, and permission to fail: when it turns slow, pages go out without it.",
    numbers: [
      ["What passing photos along costs", "Reading a photo takes about 100 ms and the server's own work 20 ms, so each photo holds a worker for 120 ms. At 90 photos a second that is about 11 workers, and one server has 8."],
      ["What the CDN answers", "It keeps each copy for an hour, and popular photos are asked for many times in an hour. In the simulator it answered more than 9 in 10 photo views itself, so the average photo took about 29 ms."],
      ["The bill", "The run with the viral post averages about 50 photos a second. Kept up all month, that is about 131 million photos of 200 KB: about 26,000 GB. A CDN charges $0.085 for each GB and $1 for a million requests, so about $2,400. Your own server would pay $0.09 for each GB, about the same."],
      ["What a slow service costs", "Without a breaker, every page waits the full 1 s limit. 20 pages a second × 1 s is 20 workers doing nothing but waiting, and one server has 8."],
    ],
    design: [
      "Photo views → a CDN that keeps copies for 1 hour → file storage.",
      "Page loads → one app server → the database, then Suggestions.",
      "The line to Suggestions has a 1 s time limit and a circuit breaker, and the page is answered without it if the call fails.",
      "Another answer that passes: no breaker, but a time limit of 200 ms. Pages then wait only a little. But a struggling Suggestions still gets every call, and a short limit also cuts off answers that were only a bit slow.",
    ],
    scenarios: {
      slow: "Suggestions takes seconds instead of 30 ms. It tests that pages stop waiting for it, and go out without it.",
      both: "Both problems at once. It tests that photos and pages don't share workers: if they do, one problem becomes the other's.",
    },
    mistakes: [
      "Sending photos through one app server: in the viral post only about 4 in 10 photo views and page loads were answered in the simulator.",
      "Adding app servers instead: photos still take about 125 ms, and past two servers it costs more than the budget.",
      "Sending photo views straight to file storage: nothing fails, but every photo takes about 100 ms.",
      "A CDN that keeps copies for 10 seconds: it has to fetch too many photos again, and the average is about 80 ms.",
      "A CDN that keeps copies for a day: the fastest, but a changed photo can look old for a day.",
      "Leaving Suggestions out when it fails, but with no breaker: every page still waits a full second first, and about 1 in 3 failed.",
    ],
    beyond: [
      "Many sites never change a file. A new version gets a new name, so the CDN can keep copies for a year and nobody sees an old one.",
      "CDNs can be told to drop a copy early (a purge). It takes a little while to reach every place, and it is one more thing to get right.",
      "Private photos need links that stop working after a while (signed links), or anyone with the address can see them.",
      "Real sites store each photo in several sizes, so that a phone doesn't download one made for a big screen.",
      "At this size, companies ask for a lower price for each GB. The list price is only where the talk starts.",
    ],
  },
};

const SALE = [{ atMs: 8000, rps: 700 }, { atMs: 12_000, rps: 100 }];

const notifications: Problem = {
  id: "notifications",
  title: "Notifications",
  difficulty: "easy",
  brief:
    "A shop sends two kinds of text message through one message provider. Someone logging in waits for their code. A sale message can arrive a little later. When a big sale starts, thousands of sale messages go out at once, and login codes must not get stuck behind them. A login code only looks up a phone number, so it counts as a read. A sale message is saved first, so it counts as a write.",
  facts: [
    ["Login codes", "40/s"],
    ["Sale messages", "100/s, and 700/s when a sale starts"],
    ["Message provider", "40 at once, about 100 ms each"],
    ["Budget", "$700 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. The provider's price for each message isn't counted, because it's the same for every design.",
  concepts: [{ key: "loadBalancing", label: "Load balancing" }],
  requests: [
    { id: "codes", label: "Login codes", rps: 40, op: "read", timeoutMs: 5000, keys: { count: 100_000, skew: 0 }, note: "people waiting to log in" },
    { id: "sale", label: "Sale messages", rps: 100, op: "write", timeoutMs: 5000, keys: { count: 100_000, skew: 0 }, note: "news about offers" },
  ],
  outside: [{ id: "sms", label: "Message provider", workers: 40, ms: 100, note: "a company you pay to send text messages" }],
  mustReach: { codes: ["sms"], sale: ["sms"] },
  waitForSave: ["sale"],
  machines: { appServer: { workers: 16, ms: 5 }, database: { workers: 16, ms: 5 }, cache: { capacity: 1000 } },
  goals: { p99Ms: { codes: 700, sale: 300 }, maxFailed: 0.001, queue: { what: "Messages", maxLost: 0, maxWaitingAtEnd: 50 } },
  budget: { monthly: 700 },
  scenarios: [
    { id: "normal", name: "A normal hour", hidden: false, what: "40 login codes and 100 sale messages a second." },
    { id: "sale", name: "The sale starts", hidden: false, what: "Sale messages jump to 700 a second from 8 s to 12 s.", traffic: { sale: { steps: SALE } } },
    { id: "slow", name: "The provider slows down", hidden: true, what: "The message provider is 2× slower from 8 s to 13 s. The slowest login codes may take up to 1 s here.", faults: [{ kind: "slow", target: "outside", node: "sms", which: "all", atMs: 8000, untilMs: 13_000, factor: 2 }], goals: { p99Ms: { codes: 1000 } } },
    { id: "logins", name: "Everyone logs in for the sale", hidden: true, what: "Login codes double to 80 a second, and sale messages jump to 700 a second from 8 s to 12 s.", traffic: { codes: { rps: 80 }, sale: { steps: SALE } } },
  ],
  hints: [
    "Run the sale and look at the login codes. What are they standing in line behind?",
    "A sale message can wait. Put sale messages (writes) on a queue, and send login codes (reads) straight to the provider.",
    "The queue's consumers share the provider's 40 places with login codes. Leave some places free, but keep enough consumers to finish the sale messages before the run ends.",
  ],
  reference: () => notify(notifications, 2, 28),
  lesson:
    "When urgent and ordinary work share something with limited room, give the ordinary work a queue and limit how much of it runs at once. The number of consumers is that limit: too many and the urgent work waits, too few and the ordinary work never finishes.",
  editorial: {
    approach:
      "Sale messages are saved and put on a queue. Login codes skip the queue and go straight to the provider. The queue has 28 consumers, so sale messages can never take more than 28 of the provider's 40 places, however many are waiting. The other 12 are always there for login codes.",
    numbers: [
      ["The provider's room", "40 at once ÷ 100 ms each = 400 messages a second. When the sale starts, 740 a second arrive."],
      ["Sending everything directly", "In the simulator about 1 in 6 login codes failed when the sale started, and the average code that arrived took about 1.4 s."],
      ["Room for login codes", "40 codes a second × 100 ms = about 4 places in use, and 8 when logins double. 28 consumers leave 12."],
      ["Clearing the sale", "The jump sends 2,800 messages in 4 s. 28 consumers send about 280 a second, so about 1,700 are left waiting. After that 100 a second still arrive, so the line shrinks by about 180 a second and is empty about 9 s later."],
    ],
    design: [
      "Users → a load balancer → two app servers.",
      "Each app server asks the database first. Then login codes (reads) go straight to the provider, and sale messages (writes) go to the queue.",
      "The queue has 28 consumers and room for 5,000 messages, and sends to the same provider.",
    ],
    scenarios: {
      slow: "The provider is 2× slower for 5 s. Login codes get slower with it, but don't have to wait behind sale messages.",
      logins: "Login codes double during the sale. It tests that enough of the provider's places are left free, and that one app server isn't doing all the waiting.",
    },
    mistakes: [
      "Sending both kinds straight to the provider: sale messages fill its line, and login codes wait at the back.",
      "Putting both kinds on one queue: a login code then waits behind every sale message that came first.",
      "200 consumers: the queue no longer holds anything back. The line just moves to the provider, and login codes stand in it.",
      "16 consumers: login codes are quick, but about 1,200 sale messages are still waiting when the run ends.",
    ],
    beyond: [
      "Many providers sell separate lanes, or you can use a second provider just for login codes. Then a sale can't touch them at all.",
      "Real systems also limit how many messages one person gets, and let people turn sale messages off.",
      "A queue may deliver a message twice. Give each one an ID, so that nobody gets the same sale message two times.",
      "A login code that arrives after five minutes is useless. Give it a time limit and drop it, rather than send it late.",
    ],
  },
};

const WICKET = [{ atMs: 10_000, rps: 1600 }, { atMs: 15_000, rps: 400 }];

const liveScore: Problem = {
  id: "live-score",
  title: "Live cricket score",
  difficulty: "medium",
  brief:
    "Fans keep checking the score of a few matches, and when a wicket falls four times as many check at once. A small job already writes each match's score to file storage as a tiny file. Fans accept a score that is up to 10 seconds old. They also post comments, which must be saved in a database.",
  facts: [
    ["Score checks", "400/s, and 1,600/s at a wicket"],
    ["Comments", "40/s"],
    ["Each score file", "5 KB"],
    ["Budget", "$2,700 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser: real matches draw far more. Prices are example prices based on AWS. Answer times, about 20 ms from a CDN and 100 ms from file storage, are example numbers.",
  concepts: [{ key: "caching", label: "Caching" }],
  requests: [
    { id: "scores", label: "Score checks", rps: 400, op: "read", timeoutMs: 2000, keys: { count: 50, skew: 1 }, note: "fans checking 50 matches", files: true },
    { id: "comments", label: "Comments", rps: 40, op: "write", timeoutMs: 2000, keys: { count: 100_000, skew: 0 }, note: "fans posting comments" },
  ],
  waitForSave: ["comments"],
  machines: { appServer: { workers: 8, ms: 10 }, database: { workers: 16, ms: 10 }, cache: { capacity: 1000 } },
  files: { gb: 1, fileKb: 5, what: "score", maxKeepMs: 10_000, optional: [] },
  goals: { p99Ms: {}, meanMs: { scores: 40, comments: 100 }, maxFailed: 0.01, minAnswered: { scores: 0.99, comments: 0.99 }, maxRunCost: 2700 },
  budget: {},
  scenarios: [
    { id: "normal", name: "A quiet over", hidden: false, what: "400 score checks and 40 comments a second." },
    { id: "wicket", name: "A wicket falls", hidden: false, what: "Score checks jump from 400 to 1,600 a second from 10 s to 15 s.", traffic: { scores: { steps: WICKET } } },
    { id: "both", name: "Everyone has an opinion", hidden: true, what: "At the wicket, comments jump from 40 to 240 a second too.", traffic: { scores: { steps: WICKET }, comments: { steps: [{ atMs: 10_000, rps: 240 }, { atMs: 15_000, rps: 40 }] } } },
    { id: "slowdb", name: "The database slows down", hidden: true, what: "The database is 5× slower from 10 s to 15 s, while a wicket falls. Scores must not notice.", traffic: { scores: { steps: WICKET } }, faults: [{ kind: "slow", target: "db", which: "all", atMs: 10_000, untilMs: 15_000, factor: 5 }] },
  ],
  hints: [
    "Every fan of a match gets the same score. How many times does the same answer need to be made?",
    "Put a CDN in front of file storage and send score checks to it. Comments go to an app server and a database.",
    "Click the CDN. How long may it keep a copy, if a score may be at most 10 seconds old?",
  ],
  reference: () => score(liveScore, { by: "cdn" }),
  lesson:
    "Ask how old an answer may be before you ask how to make it fast. Allowing 10 seconds means one copy can serve thousands of fans. And the more often something is asked for, the shorter you can keep a copy and still have it ready.",
  editorial: {
    approach:
      "The score is the same for everyone, so it goes to a CDN that keeps each copy for 10 seconds. Only the first fan after that waits for file storage. Four times the fans then means almost no extra work behind the CDN. Comments are different: each one is new and must be saved, so they go through an app server to the database.",
    numbers: [
      ["Through your own servers", "Reading a file takes about 100 ms and the server's own work 10 ms, so each check holds a worker for about 110 ms. 1,600 a second would need about 176 workers: 22 servers."],
      ["With the CDN", "50 matches × one fetch every 10 s is about 5 fetches a second from file storage at most, however many fans there are. The average check took about 23 ms in the simulator."],
      ["10 seconds or 1 hour", "An hour gives about 21 ms instead of 23. That saves almost nothing here, and the score could be an hour old."],
      ["The bill", "The run with the wicket averages about 600 checks a second. Kept up all month, that is about 1.6 billion. A CDN charges about $1 for a million requests ($1,580) and $0.085 for each GB ($670)."],
    ],
    design: [
      "Score checks → a CDN that keeps copies for 10 seconds → file storage.",
      "Comments → one app server → the database.",
      "The two share nothing, so a busy or slow comment section can't stop the score.",
    ],
    scenarios: {
      both: "Comments jump at the same moment as score checks. It tests that one doesn't take the other's workers.",
      slowdb: "The database is 5× slower for 5 s during a wicket. Comments slow down a little; scores must not.",
    },
    mistakes: [
      "Sending score checks through app servers: even four servers answered only about 1 in 20 in the simulator.",
      "Sending them straight to file storage: nothing fails, and it's cheaper, but every check takes about 100 ms.",
      "A CDN that keeps copies for an hour: 2 ms faster, and the score can be an hour old.",
      "An ordinary cache in front of file storage: it keeps a copy until it needs the room, so the score might never change.",
    ],
    beyond: [
      "When a copy runs out, many fans can ask for it in the same instant. Good CDNs send one request on and let the others wait for it (request collapsing).",
      "Instead of fans asking again and again, a server can push each new score over an open connection. It is fresher, but every fan then holds a connection.",
      "The app can hide the delay: show \"updated 6 seconds ago\", so that nobody thinks the page is broken.",
      "A score for a bet is different. Ten seconds is far too old when money depends on it.",
    ],
  },
};

const PARTNERS = ["stock", "accounts", "delivery"];

const webhooks: Problem = {
  id: "webhook-delivery",
  title: "Webhook delivery",
  difficulty: "medium",
  brief:
    "Each time an order is placed, three partner companies must be told: Stock, Accounts and Delivery. You tell each one by calling their server (a webhook). You don't run those servers. One day Accounts becomes very slow. Buyers shouldn't notice, and Stock and Delivery must still hear about every order on time.",
  facts: [
    ["Orders", "80/s, and 300/s in a rush"],
    ["Each partner", "40 calls at once, about 80 ms each"],
    ["Messages lost", "none allowed"],
    ["Budget", "$900 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. Partners' answer times are example numbers. Queues charge for each message, which isn't counted in this budget.",
  concepts: [{ key: "loadBalancing", label: "Load balancing" }],
  requests: [{ id: "orders", label: "Orders", rps: 80, op: "write", timeoutMs: 2000, keys: { count: 100_000, skew: 0 }, note: "people buying something" }],
  outside: [
    { id: "stock", label: "Stock partner", workers: 40, ms: 80, note: "keeps count of what is left" },
    { id: "accounts", label: "Accounts partner", workers: 40, ms: 80, note: "keeps the books, and sometimes gets very slow" },
    { id: "delivery", label: "Delivery partner", workers: 40, ms: 80, note: "sends out the parcel" },
  ],
  mustReach: { orders: PARTNERS },
  waitForSave: ["orders"],
  machines: { appServer: { workers: 16, ms: 5 }, database: { workers: 16, ms: 5 }, cache: { capacity: 1000 } },
  goals: { p99Ms: { orders: 200 }, maxFailed: 0.001, queue: { what: "Messages", maxLost: 0, maxWaitingAtEnd: 50 } },
  budget: { monthly: 900 },
  scenarios: [
    { id: "normal", name: "A normal hour", hidden: false, what: "80 orders a second." },
    { id: "slow", name: "Accounts slows down", hidden: false, what: "Accounts is 20× slower from 8 s to 14 s, then recovers. Every message must get through.", faults: [{ kind: "slow", target: "outside", node: "accounts", which: "all", atMs: 8000, untilMs: 14_000, factor: 20 }] },
    { id: "stuck", name: "Accounts stays slow", hidden: true, what: "Accounts is 20× slower from 8 s until the end. Its messages may wait, but Stock and Delivery must hear about every order.", faults: [{ kind: "slow", target: "outside", node: "accounts", which: "all", atMs: 8000, untilMs: 30_000, factor: 20 }], goals: { queue: { what: "Messages", maxLost: 0, maxWaitingAtEnd: 5000 }, minDelivered: { stock: 0.98, delivery: 0.98 } } },
    { id: "rush", name: "A rush of orders", hidden: true, what: "Orders jump to 300 a second from 8 s to 13 s.", traffic: { orders: { steps: [{ atMs: 8000, rps: 300 }, { atMs: 13_000, rps: 80 }] } } },
  ],
  hints: [
    "The buyer doesn't need to wait for three other companies. What must be finished before you say “order placed”?",
    "With one queue for everyone, a message is only finished when all three partners have answered. What happens to the rest when one of them is slow?",
    "Give each partner its own queue. Then a slow partner fills only its own. Check that each has enough consumers to catch up, and enough room.",
  ],
  reference: () => hooks(webhooks, 2, 16),
  lesson:
    "Don't let one slow receiver decide how fast everyone else is served. A queue for each receiver keeps its trouble to itself: the others carry on, and the slow one's messages wait safely until it recovers.",
  editorial: {
    approach:
      "The order is saved, then one message goes on each of three queues, and the buyer gets an answer. Each queue has its own consumers and calls one partner. When Accounts slows down, only the Accounts queue grows.",
    numbers: [
      ["Calling partners directly", "Three calls one after another add about 240 ms, and the slowest 1% of orders took about 700 ms in the simulator. The limit is 200 ms."],
      ["Consumers needed", "80 orders a second × 80 ms = about 7 consumers busy for each partner. 16 can send about 200 a second."],
      ["The slowdown", "At 1.6 s a call, 16 consumers send about 10 a second, so about 70 a second pile up: about 420 after 6 s. Afterwards the line shrinks by about 120 a second and is empty in about 4 s."],
      ["Room in the queue", "If Accounts never recovers, about 1,450 messages were waiting at the end of the run. A queue for 1,000 would have been full, and orders would have failed."],
    ],
    design: [
      "Users → a load balancer → two app servers.",
      "Each app server saves the order in the database, then puts a message on each of the three queues.",
      "Each queue has 16 consumers and room for 3,000 messages, and calls its own partner.",
    ],
    scenarios: {
      stuck: "Accounts never recovers during the run. It tests that Stock and Delivery still hear about every order, and that the Accounts queue has room for what waits.",
      rush: "Orders jump to 300 a second for 5 s. All three queues must catch up before the run ends.",
    },
    mistakes: [
      "Calling the partners before answering the buyer: every order waits for three other companies, and when one is slow, orders fail.",
      "One queue and one sender for all partners: when Accounts is slow, each message holds its place until Accounts answers, so Stock and Delivery hear late too.",
      "The same, but with a time limit on each call: a message that Accounts didn't answer is sent again to all three, and after three tries it is lost.",
      "8 consumers for each partner: fine on a normal day, but they can't catch up after a slowdown.",
      "A queue with room for 1,000: it fills up while Accounts is slow, and then orders fail.",
    ],
    beyond: [
      "Saving the order and queuing its messages are separate steps. If the server stops between them, a partner never hears about that order. The usual fix is a transactional outbox: see Sign-up emails.",
      "Partners must expect the same message twice, because a reply can get lost. Send an ID with each one, so that they can ignore a repeat.",
      "Messages can arrive out of order after a retry. Send the time of the event too, or let the partner ask you for the latest state.",
      "Sign each message, so that the partner can check it really came from you.",
      "Don't try forever. Wait longer between tries, and after a day or so stop, tell the partner, and let them ask for what they missed.",
      "With thousands of partners you can't give each its own queue by hand. Real systems share queues and move a slow partner to a separate one.",
    ],
  },
};

const REGIONS = [["north", "North"], ["south", "South"]] as const;

const driverLocations: Problem = {
  id: "driver-locations",
  title: "Driver locations",
  difficulty: "hard",
  brief:
    "Every driver's phone sends its location again and again, and riders search for drivers near them. A search must use the latest locations, because a car that was here a minute ago is no use. In the evening that is too much work for one database. The city has two halves, North and South, and a rider only needs drivers from their own half.",
  facts: [
    ["Locations", "500/s in each half"],
    ["Searches", "150/s in each half"],
    ["One database", "about 1,070 requests a second"],
    ["Budget", "$1,300 a month"],
  ],
  scaleNote: "Scaled down so the simulator runs in your browser. Real apps have far more drivers and split a map into many more parts, for the same reason.",
  concepts: [
    { key: "consistentHashing", label: "Consistent hashing" },
    { key: "loadBalancing", label: "Load balancing" },
  ],
  requests: REGIONS.flatMap(([id, name]): Problem["requests"] => [
    { id: `${id}Loc`, label: `${name} locations`, rps: 500, op: "write", timeoutMs: 2000, keys: { count: 5000, skew: 0 }, note: "drivers' phones saying where they are" },
    { id: `${id}Near`, label: `${name} searches`, rps: 150, op: "read", timeoutMs: 2000, keys: { count: 5000, skew: 0 }, note: "riders looking for a driver" },
  ]),
  regions: { northLoc: "North", northNear: "North", southLoc: "South", southNear: "South" },
  waitForSave: ["northLoc", "southLoc"],
  writesClearCache: true,
  lbDefault: "roundRobin",
  machines: { appServer: { workers: 16, ms: 5 }, database: { workers: 16, ms: 15 }, cache: { capacity: 1000 } },
  goals: { p99Ms: { northLoc: 200, northNear: 150, southLoc: 200, southNear: 150 }, maxFailed: 0.001 },
  budget: { monthly: 1300 },
  scenarios: [
    { id: "normal", name: "A quiet afternoon", hidden: false, what: "Half the evening's traffic: 250 locations and 75 searches a second in each half.", traffic: { northLoc: { rps: 250 }, northNear: { rps: 75 }, southLoc: { rps: 250 }, southNear: { rps: 75 } } },
    { id: "evening", name: "The evening rush", hidden: false, what: "500 locations and 150 searches a second in each half." },
    { id: "stadium", name: "A match ends in the North", hidden: true, what: "Searches in the North jump from 150 to 400 a second from 10 s to 15 s.", traffic: { northNear: { steps: [{ atMs: 10_000, rps: 400 }, { atMs: 15_000, rps: 150 }] } } },
    { id: "crash", name: "An app server crashes", hidden: true, what: "One app server is down from 10 s to 20 s. Health checks take 3 s to notice.", faults: [{ kind: "crash", target: "app", which: "one", atMs: 10_000, untilMs: 20_000 }], goals: { maxFailed: 0.02 } },
  ],
  hints: [
    "Run the evening rush. Add up every location and search in both halves. Can one database do that?",
    "A second database can't just share the work: a search must read the one the driver's location was saved in. How could you decide which driver goes where?",
    "Give each half of the city its own load balancer, app servers and database. Then plan for a crashed app server: how many does each half need, and what should a phone do when a request fails?",
  ],
  reference: () => cells(driverLocations, 2, 1),
  lesson:
    "When there is too much writing for one database, split the data so that each part has its own. Choose a split that keeps together what is asked for together: here, a rider and the drivers near them. A bonus is that trouble in one half stays in that half.",
  editorial: {
    approach:
      "Locations are nearly all writes, and every search needs the newest ones, so neither a cache nor a read copy helps much. Instead the city is split. North has its own app servers and database, and so does South. Each database sees half the work, and a search still finds every driver in its half, up to date.",
    numbers: [
      ["One database", "16 requests at once ÷ 15 ms = about 1,070 a second. The evening needs 2 × (500 + 150) = 1,300. In the simulator about 3 in 4 requests failed."],
      ["One half", "650 a second is about 61% of a database. When the match ends it is 900 a second, about 84%."],
      ["App servers", "Each request holds a worker for about 20 ms, so one server with 16 handles about 780 a second. That is enough for a normal evening, but not for the 900 when a match ends. So each half needs two."],
      ["The crash", "Until the health check notices, half of North's requests fail at first. With one retry, about 3% of North's failed over the whole run, and none of South's."],
    ],
    design: [
      "North's locations and searches → North's load balancer → two app servers → North's database.",
      "The same again for South. Nothing is shared.",
      "Every phone tries once more when a request fails, and the load balancers take turns, so that the second try lands on the other server.",
    ],
    scenarios: {
      stadium: "Searches in the North more than double for 5 s. It tests that each half has some room to spare.",
      crash: "One app server is down for 10 s. It tests a second server in each half, and a retry.",
    },
    mistakes: [
      "One database for the whole city: fine in the afternoon, and overwhelmed every evening.",
      "Two databases behind one load balancer: each location is saved in one or the other, so a search finds only about half the drivers.",
      "A cache for searches that locations don't pass through: riders see cars where they used to be.",
      "A queue in front of the database for locations: the line hides the problem for a while, and riders see old locations while it waits.",
      "One app server in each half: when a match ends, or a server crashes, that half is in trouble.",
    ],
    beyond: [
      "Real systems use many small areas, not two halves, and look up which database holds each one. Uber, for example, has published H3, which divides the map into hexagons.",
      "A rider near the border needs drivers from both sides, so a real search asks the neighbouring areas too.",
      "Areas aren't equally busy. A stadium may need a database of its own for one evening, so parts must be easy to move.",
      "The latest location is often kept only in memory. If it is lost, the driver's phone sends a new one a few seconds later. The history can be saved separately, and more slowly.",
      "Here each half also has its own app servers. In many real systems the app servers are shared, and pick the right database for each request.",
    ],
  },
};

export const PROBLEMS: Problem[] = [urlShortener, productCatalogue, signupEmails, loginSessions, autocomplete, productPage, flashSale, foodDelivery, tatkalBooking, paymentSwitch, supportChatbot, photoSharing, notifications, liveScore, webhooks, driverLocations];

export const problemById = (id: string | null | undefined): Problem | undefined => PROBLEMS.find((p) => p.id === id);
