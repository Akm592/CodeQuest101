import { describe, expect, it } from "vitest";

import { runSimulation } from "../engine/engine";
import type { CallSpec, Design, DesignNode, Scenario } from "../engine/types";
import { validateCanvas } from "../canvas/model";
import type { CanvasDesign } from "../canvas/model";
import { enforceProblem, gradeDesign, makeProblemNode, missingForProblem, problemCost, problemLocks, problemStart, PROBLEM_SEEDS, runScenario, scenarioFor, structureProblems } from "./grade";
import { appsOf, build, cacheOf, cdnOf, cells, dbOf, filesOf, hooks, layered, lbOf, llmOf, notify, oneHook, outsideOf, PROBLEMS, problemById, queueOf, score, SUGGEST, usersOf, vectorOf } from "./problems";
import { TRADEOFFS } from "./tradeoffs";
import type { Problem } from "./types";

const run = (d: Design, s: Scenario) => Promise.resolve(runSimulation(d, s));

// ---------------------------------------------------------------------------
// Traps: designs that look reasonable but fail, each with the scenarios it
// must fail (median of the seeds). They pin the claims the worked solutions
// make ("three app servers fail the rush"), so a recalibration can't quietly
// turn one of them false. The first trap of each problem fails a sample.

interface Trap {
  name: string;
  design: (p: Problem) => CanvasDesign;
  fails: string[];
  structure?: string;
}

const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
const apps = (n: number, extra: Record<string, "app" | "db"> = {}) => ({ ...Object.fromEntries(ids("app", n).map((id) => [id, "app" as const])), ...extra });
const front = (p: Problem, n: number, policy?: "roundRobin") => [...usersOf(p, "lb"), lbOf("lb", "Load balancer", ids("app", n), policy)];

const flash = (p: Problem, n: number, consumers: number, capacity = 10_000) =>
  build([...front(p, n), ...appsOf(p, n, [{ to: "db1", on: "read" }, { to: "q", on: "write" }]), queueOf("q", "Order queue", "db1", consumers, capacity), dbOf(p, "db1", "Database")], apps(n, { db1: "db" }));
const foodShared = (p: Problem, n: number, pay: Partial<CallSpec> = {}) =>
  build([...front(p, n), ...appsOf(p, n, [{ to: "db1" }, { to: "pay", on: "write", ...pay }]), dbOf(p, "db1", "Database"), ...outsideOf(p)], apps(n, { db1: "db" }));
const foodSplit = (p: Problem, browse: number) =>
  build([...usersOf(p, "", { route: { browse: "blb", orders: "olb" } }), lbOf("blb", "Browsing", ids("app", browse)), lbOf("olb", "Orders", ["ord1"]), ...appsOf(p, browse, [{ to: "db1" }]), ...appsOf(p, 1, [{ to: "db1" }, { to: "pay" }], { prefix: "ord" }), dbOf(p, "db1", "Database"), ...outsideOf(p)], { ...apps(browse), ord1: "app", db1: "db" });
const tatkal = (p: Problem, n: number, cap?: number) =>
  build([...front(p, n), ...appsOf(p, n, [{ to: "db1" }]).map((a) => (cap === undefined ? a : ({ ...a, queueCap: cap } as DesignNode))), dbOf(p, "db1", "Database")], apps(n, { db1: "db" }));
const upi = (p: Problem, n: number, bank: Partial<CallSpec>) =>
  build([...front(p, n), ...appsOf(p, n, [{ to: "payer", ...bank }, { to: "payee", ...bank }, { to: "db1" }]), dbOf(p, "db1", "Payment records"), ...outsideOf(p)], apps(n, { db1: "db" }));

/** A chatbot whose app servers search the documents, then ask `to`. */
const chat = (p: Problem, to: string, nodes: DesignNode[], n = 1, call: Partial<CallSpec> = {}) =>
  build([...(n > 1 ? front(p, n) : usersOf(p, "app1")), ...appsOf(p, n, [{ to: "docs" }, { to, ...call }]), vectorOf(p, "docs", "Document search"), ...nodes], apps(n));
const answers = (p: Problem, to = "llm1") => cacheOf(p, "c", "Answer cache", to);

/** The photo app with its photos sent by `by`, its photo path or its call to Suggestions changed. */
const photoApp = (p: Problem, o: { n?: number; by?: "app" | "store" | "cdn" | "cache"; keepMs?: number; suggest?: CallSpec; db?: Partial<CallSpec>; pages?: string; extra?: DesignNode[] } = {}) => {
  const n = o.n ?? 1;
  const app = n > 1 ? "lb" : "app1";
  const by = o.by ?? "cdn";
  const viaApp = by === "app" || by === "cache";
  return build(
    [
      ...usersOf(p, app, { route: { photos: viaApp ? app : by === "store" ? "files1" : "cdn1", pages: o.pages ?? app } }),
      ...(n > 1 ? [lbOf("lb", "Load balancer", ids("app", n))] : []),
      ...(by === "cdn" ? [cdnOf("cdn1", "CDN", "files1", o.keepMs)] : []),
      ...(by === "cache" ? [cacheOf(p, "c", "Photo cache", "files1")] : []),
      filesOf(p, "files1", "File storage"),
      ...appsOf(p, n, [{ to: "db1", ...o.db }, o.suggest ?? SUGGEST, ...(viaApp ? [{ to: by === "cache" ? "c" : "files1" }] : [])]),
      dbOf(p, "db1", "Database"),
      ...(o.extra ?? []),
      ...outsideOf(p),
    ],
    apps(n, { db1: "db" }),
  );
};
const { breaker: _breaker, ...NO_BREAKER } = SUGGEST;
const { fallback: _fallback, ...MUST_HAVE } = SUGGEST;

const TRAPS: Record<string, Trap[]> = {
  "photo-sharing": [
    { name: "photos through one app server", design: (p) => photoApp(p, { by: "app" }), fails: ["viral", "both"] },
    { name: "photos through three app servers", design: (p) => photoApp(p, { by: "app", n: 3 }), fails: ["normal", "viral"] },
    { name: "photos straight from file storage", design: (p) => photoApp(p, { by: "store" }), fails: ["normal"] },
    { name: "copies kept for 10 seconds", design: (p) => photoApp(p, { keepMs: 10_000 }), fails: ["normal"] },
    { name: "copies kept for a day", design: (p) => photoApp(p, { keepMs: 86_400_000 }), fails: [], structure: "must show within 1 hour" },
    { name: "a photo cache that never lets go", design: (p) => photoApp(p, { by: "cache" }), fails: ["normal"], structure: "a changed photo could stay old" },
    { name: "no circuit breaker", design: (p) => photoApp(p, { suggest: NO_BREAKER }), fails: ["slow", "both"] },
    { name: "a breaker, but pages that need Suggestions", design: (p) => photoApp(p, { suggest: MUST_HAVE }), fails: ["slow"] },
    { name: "pages kept by the CDN", design: (p) => photoApp(p, { pages: "cdn2", extra: [cdnOf("cdn2", "Page CDN", "app1")] }), fails: [], structure: "each page is made for one person" },
    { name: "pages that go out without the database", design: (p) => photoApp(p, { db: { fallback: true } }), fails: [], structure: "the answer can't do without it" },
  ],
  "url-shortener": [
    { name: "no cache", design: (p) => layered(p, { apps: 4, cache: false, dbs: 1 }), fails: ["peak"] },
    { name: "no retries", design: (p) => layered(p, { apps: 4, cache: true, dbs: 1, policy: "roundRobin" }), fails: ["crash"] },
    { name: "two app servers", design: (p) => layered(p, { apps: 2, cache: true, dbs: 1, policy: "roundRobin", retries: 1 }), fails: ["peak", "spike"] },
    { name: "three app servers", design: (p) => layered(p, { apps: 3, cache: true, dbs: 1, policy: "roundRobin", retries: 1 }), fails: ["spike", "crash"] },
    { name: "least busy, with a retry", design: (p) => layered(p, { apps: 4, cache: true, dbs: 1, policy: "leastOutstanding", retries: 1 }), fails: ["crash"] },
    { name: "best of two, with a retry", design: (p) => layered(p, { apps: 4, cache: true, dbs: 1, policy: "powerOfTwo", retries: 1 }), fails: ["crash"] },
  ],
  "product-catalogue": [
    { name: "no cache", design: (p) => layered(p, { apps: 4, cache: false, dbs: 1 }), fails: ["sale"] },
    { name: "three app servers", design: (p) => layered(p, { apps: 3, cache: true, dbs: 1, writesViaCache: true }), fails: ["rush"] },
    { name: "price changes that skip the cache", design: (p) => layered(p, { apps: 4, cache: true, dbs: 1 }), fails: [], structure: "don't pass through Cache" },
    { name: "writes spread over two databases", design: (p) => layered(p, { apps: 4, cache: true, dbs: 2, writesViaCache: true }), fails: [], structure: "Send every write to one database" },
  ],
  "signup-emails": [
    { name: "the email sent inline", design: (p) => build([...front(p, 2), ...appsOf(p, 2, [{ to: "db1" }, { to: "email" }]), dbOf(p, "db1", "Database"), ...outsideOf(p)], apps(2, { db1: "db" })), fails: ["normal", "peak"] },
    { name: "16 consumers", design: (p) => build([...front(p, 2), ...appsOf(p, 2, [{ to: "db1" }, { to: "q" }]), dbOf(p, "db1", "Database"), queueOf("q", "Email queue", "email", 16, 1000), ...outsideOf(p)], apps(2, { db1: "db" })), fails: ["peak"] },
    { name: "32 consumers", design: (p) => build([...front(p, 2), ...appsOf(p, 2, [{ to: "db1" }, { to: "q" }]), dbOf(p, "db1", "Database"), queueOf("q", "Email queue", "email", 32, 1000), ...outsideOf(p)], apps(2, { db1: "db" })), fails: ["slow", "launch"] },
    { name: "no email at all", design: (p) => build([...front(p, 2), ...appsOf(p, 2, [{ to: "db1" }]), dbOf(p, "db1", "Database"), ...outsideOf(p)], apps(2, { db1: "db" })), fails: [], structure: "never reach Email provider" },
  ],
  "login-sessions": [
    { name: "no cache, two databases", design: (p) => build([...front(p, 3), ...appsOf(p, 3, [{ to: "dblb", on: "read" }, { to: "db1", on: "write" }]), lbOf("dblb", "Database balancer", ["db1", "db2"]), dbOf(p, "db1", "Primary"), dbOf(p, "db2", "Replica")], apps(3, { db1: "db", db2: "db" })), fails: ["peak"] },
    { name: "a cache and one database", design: (p) => build([...front(p, 3), ...appsOf(p, 3, [{ to: "cache1", on: "read" }, { to: "db1", on: "write" }]), cacheOf(p, "cache1", "Cache", "db1"), dbOf(p, "db1", "Database")], apps(3, { db1: "db" })), fails: ["cachecrash"] },
    { name: "two caches", design: (p) => build([...front(p, 3), ...appsOf(p, 3, [{ to: "clb", on: "read" }, { to: "db1", on: "write" }]), lbOf("clb", "Cache balancer", ["c1", "c2"]), cacheOf(p, "c1", "Cache 1", "db1"), cacheOf(p, "c2", "Cache 2", "db1"), dbOf(p, "db1", "Database")], apps(3, { db1: "db" })), fails: ["cachecrash"] },
  ],
  "search-autocomplete": [
    { name: "no cache", design: (p) => build([...front(p, 4), ...appsOf(p, 4, [{ to: "db1" }]), dbOf(p, "db1", "Search index")], apps(4, { db1: "db" })), fails: ["peak"] },
    { name: "round robin", design: (p) => build([...front(p, 4, "roundRobin"), ...appsOf(p, 4, [{ to: "c" }]), cacheOf(p, "c", "Cache", "db1"), dbOf(p, "db1", "Search index")], apps(4, { db1: "db" })), fails: ["slowapp"] },
    { name: "three app servers", design: (p) => build([...front(p, 3), ...appsOf(p, 3, [{ to: "c" }]), cacheOf(p, "c", "Cache", "db1"), dbOf(p, "db1", "Search index")], apps(3, { db1: "db" })), fails: ["trend"] },
  ],
  "product-page": [
    { name: "calls one after another", design: (p) => build([...front(p, 4), ...appsOf(p, 4, [{ to: "db1" }, { to: "price" }, { to: "stock" }, { to: "rc" }]), dbOf(p, "db1", "Product database"), cacheOf(p, "rc", "Reviews cache", "reviews"), ...outsideOf(p)], apps(4, { db1: "db" })), fails: ["normal", "peak"] },
    { name: "no reviews cache", design: (p) => build([...front(p, 4), ...appsOf(p, 4, [{ to: "db1" }, { to: "price" }, { to: "stock" }, { to: "reviews" }], { parallel: true }), dbOf(p, "db1", "Product database"), ...outsideOf(p)], apps(4, { db1: "db" })), fails: ["peak"] },
    { name: "three app servers", design: (p) => build([...front(p, 3), ...appsOf(p, 3, [{ to: "db1" }, { to: "price" }, { to: "stock" }, { to: "rc" }], { parallel: true }), dbOf(p, "db1", "Product database"), cacheOf(p, "rc", "Reviews cache", "reviews"), ...outsideOf(p)], apps(3, { db1: "db" })), fails: ["sale"] },
    { name: "two app servers", design: (p) => build([...front(p, 2), ...appsOf(p, 2, [{ to: "db1" }, { to: "price" }, { to: "stock" }, { to: "rc" }], { parallel: true }), dbOf(p, "db1", "Product database"), cacheOf(p, "rc", "Reviews cache", "reviews"), ...outsideOf(p)], apps(2, { db1: "db" })), fails: ["slowreviews", "sale"] },
    { name: "a cache in front of stock", design: (p) => build([...front(p, 4), ...appsOf(p, 4, [{ to: "db1" }, { to: "price" }, { to: "sc" }, { to: "rc" }], { parallel: true }), dbOf(p, "db1", "Product database"), cacheOf(p, "sc", "Stock cache", "stock"), cacheOf(p, "rc", "Reviews cache", "reviews"), ...outsideOf(p)], apps(4, { db1: "db" })), fails: [], structure: "sits in front of Stock service" },
  ],
  "flash-sale-orders": [
    { name: "one consumer", design: (p) => flash(p, 2, 1), fails: ["sale"] },
    { name: "orders written straight to the database", design: (p) => build([...front(p, 2), ...appsOf(p, 2, [{ to: "db1" }]), dbOf(p, "db1", "Database")], apps(2, { db1: "db" })), fails: ["opens"] },
    { name: "the queue's default size of 1,000", design: (p) => flash(p, 2, 16, 1000), fails: ["opens"] },
    { name: "a queue of 3,000", design: (p) => flash(p, 2, 16, 3000), fails: ["opens"] },
    { name: "10 consumers", design: (p) => flash(p, 2, 10), fails: ["long"] },
    { name: "32 consumers", design: (p) => flash(p, 2, 32), fails: ["opens"] },
    { name: "one app server", design: (p) => flash(p, 1, 16), fails: ["opens"] },
  ],
  "food-delivery": [
    { name: "one app server for everything", design: (p) => foodShared(p, 1), fails: ["dinner"] },
    { name: "one shared pool of four", design: (p) => foodShared(p, 4), fails: ["slowpay"] },
    { name: "a shared pool with a 500 ms payment limit and a retry", design: (p) => foodShared(p, 4, { timeoutMs: 500, retry: { max: 1, baseMs: 50, capMs: 1000, jitter: true } }), fails: ["slowpay"] },
    { name: "a shared pool with a 1 s payment limit", design: (p) => foodShared(p, 4, { timeoutMs: 1000 }), fails: ["slowpay"] },
    { name: "one browsing server", design: (p) => foodSplit(p, 1), fails: ["rush"] },
    { name: "payments through a queue", design: (p) => build([...usersOf(p, "", { route: { browse: "blb", orders: "olb" } }), lbOf("blb", "Browsing", ids("app", 2)), lbOf("olb", "Orders", ["ord1"]), ...appsOf(p, 2, [{ to: "db1" }]), ...appsOf(p, 1, [{ to: "db1" }, { to: "q" }], { prefix: "ord" }), queueOf("q", "Payment queue", "pay", 64, 5000), dbOf(p, "db1", "Database"), ...outsideOf(p)], { ...apps(2), ord1: "app", db1: "db" }), fails: [], structure: "sits in front of Payment provider" },
  ],
  "tatkal-booking": [
    { name: "two booking servers", design: (p) => tatkal(p, 2, 30), fails: ["busy"] },
    { name: "no waiting-line limit", design: (p) => tatkal(p, 3), fails: ["rush", "rushslow"] },
    { name: "a limit of 100", design: (p) => tatkal(p, 3, 100), fails: ["rushslow"] },
    { name: "a limit of 300", design: (p) => tatkal(p, 3, 300), fails: ["rush", "rushslow"] },
  ],
  "payment-switch": [
    { name: "no time limit on the bank calls", design: (p) => upi(p, 2, {}), fails: ["peak"] },
    { name: "a time limit with one retry", design: (p) => upi(p, 2, { timeoutMs: 150, retry: { max: 1, baseMs: 50, capMs: 1000, jitter: true, budget: 0.1 } }), fails: ["peak"] },
    { name: "a 100 ms time limit", design: (p) => upi(p, 2, { timeoutMs: 100, retry: { max: 2, baseMs: 50, capMs: 1000, jitter: true, budget: 0.1 } }), fails: ["peak"] },
    { name: "retries without a budget", design: (p) => upi(p, 2, { timeoutMs: 150, retry: { max: 2, baseMs: 50, capMs: 1000, jitter: true } }), fails: ["payerslow", "payeeslow"] },
    { name: "one switch server", design: (p) => upi(p, 1, { timeoutMs: 150, retry: { max: 2, baseMs: 50, capMs: 1000, jitter: true, budget: 0.1 } }), fails: ["payerslow", "payeeslow"] },
  ],
};

TRAPS["support-chatbot"] = [
  { name: "one LLM API and no cache", design: (p) => chat(p, "llm1", [llmOf(p, "llm1", "LLM API", "large")]), fails: ["sale", "outage"] },
  { name: "four app servers", design: (p) => chat(p, "llm1", [llmOf(p, "llm1", "LLM API", "large")], 4), fails: ["sale", "outage"] },
  { name: "a backup but no cache", design: (p) => chat(p, "llm1", [llmOf(p, "llm1", "LLM API", "large", "llm2"), llmOf(p, "llm2", "Backup", "small")]), fails: ["sale"] },
  { name: "a cache but no backup", design: (p) => chat(p, "c", [answers(p), llmOf(p, "llm1", "LLM API", "large")]), fails: ["sale", "outage"] },
  { name: "a second large model as the backup", design: (p) => chat(p, "c", [answers(p), llmOf(p, "llm1", "LLM API", "large", "llm2"), llmOf(p, "llm2", "Backup", "large")]), fails: ["outage"] },
  { name: "the small model first", design: (p) => chat(p, "c", [answers(p), llmOf(p, "llm1", "LLM API", "small", "llm2"), llmOf(p, "llm2", "Backup", "large")]), fails: ["normal", "sale"] },
  { name: "no document search", design: (p) => build([...usersOf(p, "app1"), ...appsOf(p, 1, [{ to: "llm1" }]), llmOf(p, "llm1", "LLM API", "large")], apps(1)), fails: [], structure: "Some chats never search the documents" },
  { name: "chats put in a queue", design: (p) => build([...usersOf(p, "q"), queueOf("q", "Queue", "app1", 64, 1000), ...appsOf(p, 1, [{ to: "docs" }, { to: "llm1" }]), vectorOf(p, "docs", "Document search"), llmOf(p, "llm1", "LLM API", "large")], apps(1)), fails: [], structure: "Some chats wait in Queue" },
];

TRAPS["notifications"] = [
  { name: "both kinds sent directly", design: (p) => build([...front(p, 2), ...appsOf(p, 2, [{ to: "db1" }, { to: "sms" }]), dbOf(p, "db1", "Database"), ...outsideOf(p)], apps(2, { db1: "db" })), fails: ["normal", "sale", "logins"] },
  { name: "both kinds on one queue", design: (p) => build([...front(p, 2), ...appsOf(p, 2, [{ to: "db1" }, { to: "q" }]), dbOf(p, "db1", "Database"), queueOf("q", "Queue", "sms", 40, 5000), ...outsideOf(p)], apps(2, { db1: "db" })), fails: [], structure: "Some login codes wait in Queue" },
  { name: "200 consumers", design: (p) => notify(p, 2, 200), fails: ["sale", "logins"] },
  { name: "16 consumers", design: (p) => notify(p, 2, 16), fails: ["sale"] },
  { name: "one app server", design: (p) => notify(p, 1, 28), fails: ["logins"] },
];

TRAPS["live-score"] = [
  { name: "scores through four app servers", design: (p) => score(p, { by: "app", apps: 4 }), fails: ["normal", "wicket"] },
  { name: "scores straight from file storage", design: (p) => score(p, { by: "store" }), fails: ["normal", "wicket"] },
  { name: "copies kept for an hour", design: (p) => score(p, { by: "cdn", keepMs: 3_600_000 }), fails: [], structure: "a changed score could look old" },
  { name: "a cache that never lets go", design: (p) => score(p, { by: "cache" }), fails: [], structure: "a changed score could stay old" },
];

TRAPS["webhook-delivery"] = [
  { name: "partners called before the answer", design: (p) => build([...front(p, 2), ...appsOf(p, 2, [{ to: "db1" }, ...p.outside!.map((o) => ({ to: o.id }))]), dbOf(p, "db1", "Database"), ...outsideOf(p)], apps(2, { db1: "db" })), fails: ["normal", "slow"] },
  { name: "one queue, partners called in turn", design: (p) => oneHook(p, 2, 16), fails: ["slow", "stuck"] },
  { name: "one queue, partners called together", design: (p) => oneHook(p, 2, 16, { parallel: true }), fails: ["slow", "stuck", "rush"] },
  { name: "one queue with a big line of consumers", design: (p) => oneHook(p, 2, 64, { parallel: true }), fails: ["stuck"] },
  { name: "one queue with a time limit on each call", design: (p) => oneHook(p, 2, 16, { parallel: true, call: { timeoutMs: 300 } }), fails: ["stuck"] },
  { name: "8 consumers for each partner", design: (p) => hooks(p, 2, 8), fails: ["slow", "rush"] },
  { name: "queues with room for 1,000", design: (p) => hooks(p, 2, 16, 1000), fails: ["stuck"] },
  { name: "Accounts left out", design: (p) => build([...front(p, 2), ...appsOf(p, 2, [{ to: "db1" }, { to: "q1" }, { to: "q3" }]), dbOf(p, "db1", "Database"), queueOf("q1", "Q1", "stock", 16, 3000), queueOf("q3", "Q3", "delivery", 16, 3000), ...outsideOf(p)], apps(2, { db1: "db" })), fails: [], structure: "never reach Accounts partner" },
];

const cityWide = (p: Problem, n: number, dbs: number, calls: CallSpec[], rest: DesignNode[] = []) =>
  build([...usersOf(p, "lb", { retries: 1 }), lbOf("lb", "Load balancer", ids("app", n), "roundRobin"), ...appsOf(p, n, calls), ...ids("db", dbs).map((id, i) => dbOf(p, id, `Database ${i + 1}`)), ...rest], apps(n, Object.fromEntries(ids("db", dbs).map((id) => [id, "db" as const]))));
const dbBalancer = lbOf("dblb", "Database balancer", ["db1", "db2"]);

TRAPS["driver-locations"] = [
  { name: "one database for the city", design: (p) => cityWide(p, 4, 1, [{ to: "db1" }]), fails: ["evening", "stadium"] },
  { name: "two databases sharing all the work", design: (p) => cityWide(p, 4, 2, [{ to: "dblb" }], [dbBalancer]), fails: [], structure: "each has only some of the drivers" },
  { name: "searches on a database without the locations", design: (p) => cityWide(p, 4, 2, [{ to: "db1", on: "write" }, { to: "db2", on: "read" }]), fails: [], structure: "Search where the locations are saved" },
  { name: "a search cache that locations skip", design: (p) => cells(p, 2, 1, (id, db) => ({ calls: [{ to: `${id}Cache`, on: "read" }, { to: db, on: "write" }], nodes: [cacheOf(p, `${id}Cache`, `${id} cache`, db)] })), fails: [], structure: "keeps serving old copies" },
  { name: "locations through a queue", design: (p) => cells(p, 2, 1, (id, db) => ({ calls: [{ to: db, on: "read" }, { to: `${id}Q`, on: "write" }], nodes: [queueOf(`${id}Q`, `${id} queue`, db, 16, 5000)] })), fails: [], structure: "locations wait in north queue" },
  { name: "one app server in each half", design: (p) => cells(p, 1, 1), fails: ["stadium", "crash"] },
  { name: "no retry", design: (p) => cells(p, 2, 0), fails: ["crash"] },
];

/** Other designs a worked solution says pass: each must be accepted too. */
const ALSO_ACCEPTED: Record<string, { name: string; design: (p: Problem) => CanvasDesign }[]> = {
  "photo-sharing": [
    { name: "a 200 ms limit instead of a breaker", design: (p) => photoApp(p, { suggest: { ...NO_BREAKER, timeoutMs: 200 } }) },
    { name: "a CDN that fetches through the app server", design: (p) => build([...usersOf(p, "app1", { route: { photos: "cdn1" } }), cdnOf("cdn1", "CDN", "app1"), filesOf(p, "files1", "File storage"), ...appsOf(p, 1, [{ to: "db1" }, SUGGEST, { to: "files1" }]), dbOf(p, "db1", "Database"), ...outsideOf(p)], apps(1, { db1: "db" })) },
  ],
  "flash-sale-orders": [{ name: "24 consumers", design: (p) => flash(p, 2, 24) }],
  "support-chatbot": [
    { name: "calls split evenly between the models, with three retries", design: (p) => chat(p, "c", [answers(p, "mlb"), lbOf("mlb", "Model balancer", ["llm1", "llm2"], "roundRobin"), llmOf(p, "llm1", "LLM API", "large"), llmOf(p, "llm2", "Small LLM", "small")], 1, { retry: { max: 3, baseMs: 50, capMs: 1000, jitter: true } }) },
  ],
  notifications: [{ name: "24 consumers", design: (p) => notify(p, 2, 24) }, { name: "32 consumers", design: (p) => notify(p, 2, 32) }],
  "webhook-delivery": [{ name: "32 consumers for each partner", design: (p) => hooks(p, 2, 32) }],
  "driver-locations": [{ name: "search caches that every location clears", design: (p) => cells(p, 2, 1, (id, db) => ({ calls: [{ to: `${id}Cache` }], nodes: [cacheOf(p, `${id}Cache`, `${id} cache`, db)] })) }],
  "tatkal-booking": [{ name: "a limit of 50", design: (p) => tatkal(p, 3, 50) }],
};

describe("every problem keeps its promises", () => {
  for (const p of PROBLEMS) {
    describe(p.title, () => {
      it("starts with only its users blocks and outside services, which can't run yet", () => {
        const start = problemStart(p);
        expect(start.design.nodes.map((n) => n.id)).toEqual([...p.requests.map((r) => r.id), ...(p.outside ?? []).map((o) => o.id)]);
        expect(validateCanvas(start).length).toBeGreaterThan(0);
      });

      it("has a complete worked solution", () => {
        const e = p.editorial;
        expect(e.approach.length).toBeGreaterThan(50);
        expect(e.numbers.length).toBeGreaterThan(0);
        expect(e.design.length).toBeGreaterThan(0);
        expect(e.mistakes.length).toBeGreaterThan(1);
        expect(e.beyond.length).toBeGreaterThan(1);
        for (const s of p.scenarios.filter((x) => x.hidden)) expect(e.scenarios[s.id], s.id).toBeTruthy();
        expect(Object.keys(e.scenarios).every((id) => p.scenarios.some((s) => s.id === id && s.hidden))).toBe(true);
      });

      it("has the reference pass every scenario on every seed, within budget", async () => {
        const ref = p.reference();
        expect(validateCanvas(ref)).toEqual([]);
        expect(structureProblems(ref, p)).toEqual([]);
        for (const seed of PROBLEM_SEEDS) {
          const r = await gradeDesign(ref, p, "submit", run, undefined, [seed]);
          expect({ seed, failing: r.scenarios.filter((s) => !s.passed).map((s) => s.scenario.id) }).toEqual({ seed, failing: [] });
          expect(r.accepted).toBe(true);
        }
      }, 60_000);

      it("fails a visible sample with the first naive design, so Run samples shows the problem", async () => {
        const naive = TRAPS[p.id][0];
        expect(p.scenarios.find((s) => s.id === naive.fails[0])?.hidden, naive.name).toBe(false);
      });

      for (const t of TRAPS[p.id]) {
        it(`fails ${t.structure ? "the structure check" : t.fails.join(" and ")} with ${t.name}`, async () => {
          const cd = enforceProblem(t.design(p), p);
          if (t.structure) expect(structureProblems(cd, p).join(" ")).toContain(t.structure);
          for (const id of t.fails) {
            const r = await runScenario(cd, p, p.scenarios.find((s) => s.id === id)!, run);
            expect({ trap: t.name, scenario: id, passed: r.passed }).toEqual({ trap: t.name, scenario: id, passed: false });
          }
        }, 60_000);
      }

      for (const alt of ALSO_ACCEPTED[p.id] ?? []) {
        it(`also accepts ${alt.name}`, async () => {
          const r = await gradeDesign(enforceProblem(alt.design(p), p), p, "submit", run);
          expect({ alt: alt.name, failing: r.scenarios.filter((x) => !x.passed).map((x) => x.scenario.id) }).toEqual({ alt: alt.name, failing: [] });
        }, 60_000);
      }

      // "What the money buys" in the solution: every claim, checked.
      for (const o of TRADEOFFS[p.id].options) {
        it(`${o.fails ? `fails ${o.fails}` : "passes everything"} with the option: ${o.name}`, async () => {
          const cd = o.design(p);
          expect(enforceProblem(cd, p).design).toEqual(cd.design);
          expect(validateCanvas(cd)).toEqual([]);
          expect(structureProblems(cd, p)).toEqual([]);
          if (o.fails) {
            const r = await runScenario(cd, p, p.scenarios.find((s) => s.id === o.fails)!, run);
            expect(r.passed).toBe(false);
          }
          if (!o.fails || o.about) {
            const r = await gradeDesign(cd, p, "submit", run);
            if (!o.fails) expect(r.scenarios.filter((x) => !x.passed).map((x) => x.scenario.id)).toEqual([]);
            if (o.about) expect(Math.abs(Math.max(...r.scenarios.map((x) => x.cost!.total)) / o.about - 1)).toBeLessThan(0.01);
          }
        }, 60_000);
      }

      it("shows the solution among its options, says what each gives up, and prices the brief's budget", () => {
        const t = TRADEOFFS[p.id];
        const own = t.options.filter((o) => o.chosen);
        expect(own).toHaveLength(1);
        expect(own[0].fails).toBeUndefined();
        expect(t.options.some((o) => o.fails)).toBe(true);
        expect(t.tradeoffs.length).toBeGreaterThanOrEqual(3);
        const budget = p.budget.monthly ?? p.goals.maxRunCost!;
        expect(p.facts).toContainEqual(["Budget", `$${budget.toLocaleString("en-US")} a month`]);
        if (p.budget.monthly) expect(problemCost(p.reference(), p).fixed).toBeLessThanOrEqual(budget);
      });

      it("has samples and hidden scenarios, and ids that are unique", () => {
        expect(p.scenarios.some((s) => !s.hidden)).toBe(true);
        expect(p.scenarios.some((s) => s.hidden)).toBe(true);
        expect(new Set(p.scenarios.map((s) => s.id)).size).toBe(p.scenarios.length);
        expect(new Set(p.requests.map((r) => r.id)).size).toBe(p.requests.length);
        expect(problemById(p.id)).toBe(p);
      });
    });
  }
});

describe("what a problem fixes", () => {
  const p = PROBLEMS[0];

  it("hides failures in hidden scenarios that a cache alone doesn't survive", async () => {
    const noRetries = layered(p, { apps: 4, cache: true, dbs: 1 });
    const r = await gradeDesign(noRetries, p, "submit", run);
    expect(r.scenarios.filter((s) => s.scenario.hidden && !s.passed).map((s) => s.scenario.id)).toEqual(["crash"]);
    expect(r.accepted).toBe(false);
  }, 30_000);

  it("never accepts a samples run, even when every sample passes", async () => {
    const r = await gradeDesign(p.reference(), p, "samples", run);
    expect(r.scenarios.every((s) => s.passed && !s.scenario.hidden)).toBe(true);
    expect(r.accepted).toBe(false);
  }, 30_000);

  it("locks the users blocks and gives new machines the problem's specs and a role", () => {
    const locks = problemLocks(p);
    expect([...locks.users]).toEqual(["redirects", "newLinks"]);
    expect(locks.noAdd.has("users")).toBe(true);
    const cd = problemStart(p);
    expect(makeProblemNode("database", cd, p)).toMatchObject({ role: "db", node: { workers: p.machines.database.workers, service: { meanMs: p.machines.database.ms } } });
    expect(makeProblemNode("appServer", cd, p)).toMatchObject({ role: "app", node: { workers: p.machines.appServer.workers } });
    expect(makeProblemNode("cache", cd, p).node).toMatchObject({ capacity: p.machines.cache.capacity });
  });

  it("holds traffic and machine specs, but keeps the learner's retries", () => {
    const ref = p.reference();
    const tampered = {
      ...ref,
      design: {
        nodes: ref.design.nodes.map((n) =>
          n.kind === "client" ? { ...n, rps: 1, call: { ...n.call, timeoutMs: 60_000 } } : n.kind === "service" ? { ...n, workers: 64, service: { ...n.service, meanMs: 1 } } : n.kind === "cache" ? { ...n, capacity: 10_000 } : n,
        ),
      },
      faults: { db1: "crash" as const },
    };
    const held = enforceProblem(tampered, p);
    const users = held.design.nodes.find((n) => n.id === "redirects")!;
    expect(users.kind === "client" && [users.rps, users.call.timeoutMs, users.call.retry?.max]).toEqual([2000, 1000, 1]);
    expect(held.design.nodes.find((n) => n.id === "db1")).toMatchObject({ workers: 8, service: { meanMs: 6 } });
    expect(held.design.nodes.find((n) => n.id === "cache1")).toMatchObject({ capacity: 2000 });
    expect(held.faults).toEqual({});
  });

  it("says when a users block is gone", () => {
    const ref = p.reference();
    const without = { ...ref, design: { nodes: ref.design.nodes.filter((n) => n.id !== "newLinks") } };
    expect(missingForProblem(without, p)).toEqual(["This problem needs the New links block. Press Start over to bring it back."]);
  });

  it("flags a path that ends anywhere but a database", () => {
    const ref = p.reference();
    // App server 1 stops sending writes anywhere: new links that reach it are stored nowhere.
    const lossy = { ...ref, design: { nodes: ref.design.nodes.map((n) => (n.id === "app1" && n.kind === "service" ? { ...n, calls: (n.calls ?? []).filter((c) => c.on !== "write") } : n)) } };
    expect(structureProblems(lossy, p)).toEqual(["Some new links end at App server 1, not at a database: every path must reach one."]);
  });

  it("aims a scenario's failures at the learner's blocks by role, and changes only its traffic", () => {
    const ref = p.reference();
    const crash = scenarioFor(ref, p, p.scenarios.find((s) => s.id === "crash")!, 1);
    expect(crash.scenario.faults).toEqual([{ node: "app1", kind: "crash", atMs: 10_000, untilMs: 20_000 }]);
    const spike = scenarioFor(ref, p, p.scenarios.find((s) => s.id === "spike")!, 1);
    expect(spike.design.nodes.find((n) => n.id === "redirects")).toMatchObject({ rps: 2000, steps: [{ atMs: 10_000, rps: 3000 }, { atMs: 15_000, rps: 2000 }] });
    expect(spike.design.nodes.find((n) => n.id === "newLinks")).toMatchObject({ rps: 20 });
  });
});

describe("product catalogue: price changes clear the cache", () => {
  const p = problemById("product-catalogue")!;
  const hitRate = (sc: string) => {
    const { design, scenario } = scenarioFor(p.reference(), p, p.scenarios.find((s) => s.id === sc)!, 1);
    const t = runSimulation(design, scenario).nodes.cache1.totals;
    return t.hits / (t.hits + t.misses);
  };

  it("flags price changes that skip a cache serving views", () => {
    const bypass = layered(p, { apps: 4, cache: true, dbs: 1 });
    expect(structureProblems(bypass, p)).toEqual(["Price changes don't pass through Cache, so it keeps serving old copies: send them through every cache that serves reads."]);
    expect(structureProblems(p.reference(), p)).toEqual([]);
  });

  it("lowers the hit rate when prices change everywhere, as the lesson says", () => {
    expect(hitRate("reprice")).toBeLessThan(hitRate("sale") - 0.02);
  }, 30_000);
});

// Designs that once passed every scenario by dodging the problem: a queue that
// says "done" before the work is, a cache that hides stale prices, or a path
// that skips the database.
describe("designs that dodge the problem are refused", () => {
  const db = { db1: "db" as const };
  const check = (id: string, design: (p: Problem) => CanvasDesign, says: string) =>
    it(`${id}: ${says}`, () => {
      const p = problemById(id)!;
      expect(structureProblems(enforceProblem(design(p), p), p).join(" ")).toContain(says);
    });
  const plain = (p: Problem, n: number, calls: CallSpec[], extra: DesignNode[] = []) => build([...front(p, n), ...appsOf(p, n, calls), dbOf(p, "db1", "Database"), ...extra, ...outsideOf(p)], apps(n, db));

  for (const id of ["url-shortener", "login-sessions", "search-autocomplete", "flash-sale-orders"])
    check(id, (p) => plain(p, 2, [{ to: "q" }], [queueOf("q", "Queue", "db1", 16, 10_000)]), "wait in Queue. A queue answers before the work is done");
  check("tatkal-booking", (p) => build([...usersOf(p, "q"), queueOf("q", "Queue", "lb", 40, 10_000), lbOf("lb", "Load balancer", ids("app", 2)), ...appsOf(p, 2, [{ to: "db1" }]), dbOf(p, "db1", "Database")], apps(2, db)), "Some bookings wait in Queue");
  check("signup-emails", (p) => build([...usersOf(p, "q"), queueOf("q", "Queue", "app1", 48, 3000), ...appsOf(p, 1, [{ to: "db1" }, { to: "email" }]), dbOf(p, "db1", "Database"), ...outsideOf(p)], apps(1, db)), "Some sign-ups wait in Queue");
  check("signup-emails", (p) => plain(p, 2, [{ to: "q" }], [queueOf("q", "Queue", "email", 48, 3000)]), "Some sign-ups never reach a database");
  check("payment-switch", (p) => plain(p, 2, [{ to: "payer" }, { to: "payee" }]), "Some payments never reach a database");
  check("payment-switch", (p) => build([...usersOf(p, "q"), queueOf("q", "Queue", "lb", 60, 10_000), lbOf("lb", "Load balancer", ids("app", 2)), ...appsOf(p, 2, [{ to: "payer" }, { to: "payee" }, { to: "db1" }]), dbOf(p, "db1", "Database"), ...outsideOf(p)], apps(2, db)), "Queue sits in front of Payer's bank");
  check("product-page", (p) => plain(p, 4, [{ to: "price" }, { to: "stock" }, { to: "reviews" }]), "Some page views never reach a database");
  check("product-page", (p) => build([...usersOf(p, "pc"), cacheOf(p, "pc", "Page cache", "lb"), ...front(p, 2).slice(1), ...appsOf(p, 2, [{ to: "db1" }, { to: "price" }, { to: "stock" }, { to: "reviews" }], { parallel: true }), dbOf(p, "db1", "Database"), ...outsideOf(p)], apps(2, db)), "Page cache sits in front of Price service");
  check("product-page", (p) => plain(p, 4, [{ to: "db1" }, { to: "price" }, { to: "stock" }, { to: "q" }], [queueOf("q", "Queue", "reviews", 8, 1000)]), "Some page views wait in Queue");
  check("product-catalogue", (p) => plain(p, 4, [{ to: "clb" }], [lbOf("clb", "Cache balancer", ["c1", "c2"]), cacheOf(p, "c1", "Cache 1", "db1"), cacheOf(p, "c2", "Cache 2", "db1")]), "Only some price changes pass through Cache 1 and Cache 2");

  it("lets a queue save new links, as long as it empties", async () => {
    const p = problemById("url-shortener")!;
    const viaQueue = (consumers: number) => enforceProblem(build([...front(p, 4, "roundRobin"), ...appsOf(p, 4, [{ to: "c", on: "read" }, { to: "q", on: "write" }]), cacheOf(p, "c", "Cache", "db1"), queueOf("q", "Link queue", "db1", consumers, 10_000), dbOf(p, "db1", "Database")], apps(4, db)), p);
    expect(structureProblems(viaQueue(4), p)).toEqual([]);
    const bulk = p.scenarios.find((s) => s.id === "bulk")!;
    const [ok, stuck] = await Promise.all([runScenario(viaQueue(4), p, bulk, run), runScenario(viaQueue(1), p, { ...bulk, traffic: { newLinks: { rps: 400 } } }, run)]);
    expect(ok.passed).toBe(true);
    expect(stuck.checks.filter((c) => !c.ok).map((c) => c.label)).toContain("Queued requests waiting at the end");
  }, 30_000);

  it("aims a failure at a server in use, not at a spare one", () => {
    const p = problemById("tatkal-booking")!;
    const ref = p.reference();
    const spare = { ...ref, design: { nodes: [...ref.design.nodes, { ...appsOf(p, 1, [])[0], id: "spare", label: "A spare" }] }, roles: { ...ref.roles, spare: "app" as const } };
    expect(scenarioFor(spare, p, p.scenarios.find((s) => s.id === "rushslow")!, 1).scenario.faults?.map((f) => f.node)).toEqual(["app1"]);
  });
});

describe("the median of the seeds", () => {
  it("ranks a seed where nothing succeeded as the slowest, not the fastest", async () => {
    const p = PROBLEMS[0];
    const sc = p.scenarios[0];
    const real = await Promise.all(PROBLEM_SEEDS.map((seed) => { const { design, scenario } = scenarioFor(enforceProblem(p.reference(), p), p, sc, seed); return runSimulation(design, scenario); }));
    // Seed 1 loses every redirect; seeds 2 and 3 succeed with p99s of 40 and 90 ms.
    const runs = real.map((x) => structuredClone(x));
    runs[0].clients.redirects.ok = 0;
    runs[1].clients.redirects.latency.p99 = 40;
    runs[2].clients.redirects.latency.p99 = 90;
    let i = 0;
    const r = await runScenario(enforceProblem(p.reference(), p), p, sc, () => Promise.resolve(runs[i++]));
    // Ranked slowest-first: 90 ms is the middle, not 40 ms.
    expect(r.byRequest.redirects.p99).toBe(90);
  }, 30_000);
});

describe("money budgets", () => {
  const p = problemById("url-shortener")!;
  const five = layered(p, { apps: 5, cache: true, dbs: 1, policy: "roundRobin", retries: 1 });

  it("refuse a design that passes every scenario but costs too much", async () => {
    const r = await gradeDesign(five, p, "submit", run);
    expect(r.scenarios.every((s) => s.passed)).toBe(true);
    expect(r).toMatchObject({ withinBudget: false, accepted: false });
    expect(Math.round(r.monthly)).toBe(919);
  }, 60_000);

  it("leave room for every design that fitted the old machine limits", () => {
    // [problem, app servers, databases, caches, load balancers]: the dearest mix that passed before. Problems made since never had machine limits.
    const old: [string, number, number, number, number][] = [
      ["url-shortener", 4, 1, 1, 1], ["product-catalogue", 5, 1, 1, 1], ["signup-emails", 3, 1, 0, 1], ["login-sessions", 2, 2, 2, 3], ["search-autocomplete", 4, 1, 1, 1],
      ["product-page", 4, 1, 1, 1], ["flash-sale-orders", 2, 1, 0, 1], ["food-delivery", 3, 1, 0, 2], ["tatkal-booking", 3, 1, 0, 1], ["payment-switch", 3, 1, 0, 1],
    ];
    expect(old.map((o) => o[0])).toEqual(PROBLEMS.slice(0, 10).map((x) => x.id));
    for (const [id, a, d, c, l] of old) {
      const q = problemById(id)!;
      const nodes = [...appsOf(q, a, []), ...ids("db", d).map((x) => dbOf(q, x, x)), ...ids("c", c).map((x) => cacheOf(q, x, x, "db1")), ...ids("lb", l).map((x) => lbOf(x, x, ["app1"]))];
      const roles = apps(a, Object.fromEntries(ids("db", d).map((x) => [x, "db" as const])));
      expect(problemCost({ design: { nodes }, positions: {}, faults: {}, roles }, q).fixed, id).toBeLessThanOrEqual(q.budget.monthly!);
    }
  });
});

describe("outside services", () => {
  const p = problemById("product-page")!;

  it("are fixed, can't be deleted and don't count towards the budget", () => {
    const locks = problemLocks(p);
    expect([...locks.fixed!]).toEqual(["price", "stock", "reviews"]);
    for (const id of ["price", "stock", "reviews"]) expect(locks.undeletable.has(id)).toBe(true);
    const ref = p.reference();
    expect(problemCost(ref, p).items.map((i) => i.id).sort()).toEqual(["app1", "app2", "app3", "app4", "db1", "lb", "rcache"]);
    const tampered = { ...ref, design: { nodes: ref.design.nodes.map((n) => (n.id === "reviews" && n.kind === "service" ? { ...n, workers: 64, service: { kind: "exp" as const, meanMs: 1 }, calls: [{ to: "db1" }] } : n)) }, roles: { ...ref.roles, reviews: "db" as const } };
    const held = enforceProblem(tampered, p);
    expect(held.design.nodes.find((n) => n.id === "reviews")).toEqual({ id: "reviews", label: "Reviews service", kind: "service", workers: 24, service: { kind: "exp", meanMs: 60 }, calls: [] });
    expect(held.roles?.reviews).toBeUndefined();
  });

  it("can be slowed by a scenario by name", () => {
    const sc = p.scenarios.find((s) => s.id === "slowreviews")!;
    expect(scenarioFor(p.reference(), p, sc, 1).scenario.faults).toEqual([{ node: "reviews", kind: "slow", atMs: 10_000, untilMs: 20_000, factor: 2 }]);
  });

  it("must be reached by every request that needs them, through every load balancer target", () => {
    const ref = p.reference();
    // App server 1 forgets the price service: pages it serves have no price.
    const partial = { ...ref, design: { nodes: ref.design.nodes.map((n) => (n.id === "app1" && n.kind === "service" ? { ...n, calls: (n.calls ?? []).filter((c) => c.to !== "price") } : n)) } };
    expect(structureProblems(partial, p)).toEqual(["Some page views never reach Price service, but every one must."]);
  });
});

describe("queue goals", () => {
  const p = problemById("signup-emails")!;

  it("count lost and still-waiting messages, and the brief's numbers hold", async () => {
    const r = await runScenario(enforceProblem(p.reference(), p), p, p.scenarios.find((s) => s.id === "slow")!, run);
    expect(r.checks.map((c) => c.label)).toEqual(["Sign-ups p99", "Failed requests", "Emails lost", "Emails waiting at the end"]);
    expect(r.queue).toEqual({ lost: 0, waitingAtEnd: 0 });
  }, 30_000);
});
