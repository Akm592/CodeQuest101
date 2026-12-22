// The Design Problems. Each one is a brief, its traffic as locked users
// blocks, the machines on offer, goals, a budget and scenarios. Numbers are
// scaled down so that a submit (every scenario, three seeds) runs in a few
// seconds in a browser; the ratios and the lessons are the real ones.
//
// problems.test.ts holds every problem to its promises: an empty or naive
// design fails, and the reference passes every scenario on every seed.

import type { CallSpec, DesignNode, LbPolicy } from "../engine/types";
import { autoLayout, type CanvasDesign } from "../canvas/model";
import type { Problem } from "./types";

const HEALTH_CHECK_MS = 3000;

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
  // A cache passes writes on to the database and deletes the old copy on the way.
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
    ["Budget", "6 machines"],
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
  budget: { machines: 6 },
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
    ["Budget", "7 machines"],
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
  machines: { appServer: { workers: 8, ms: 4 }, database: { workers: 8, ms: 12 }, cache: { capacity: 1000 } },
  goals: { p99Ms: { views: 150, prices: 400 }, maxFailed: 0.001 },
  budget: { machines: 7 },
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
    "Every price change and every cache miss reaches the database, and app servers wait for it, so a busy database fills the app servers too. Give the database a partner behind its own load balancer, and size both tiers for the rush, not the average.",
  ],
  reference: () => layered(productCatalogue, { apps: 4, cache: true, dbs: 2, writesViaCache: true }),
  lesson:
    "Cache-aside with delete-on-write keeps prices correct while the cache still takes most reads. But every write empties a cached product, so heavy writes lower the hit rate: size the database for the reads that get through, and leave headroom for the rush.",
  writesClearCache: true,
};

export const PROBLEMS: Problem[] = [urlShortener, productCatalogue];

export const problemById = (id: string | null | undefined): Problem | undefined => PROBLEMS.find((p) => p.id === id);
