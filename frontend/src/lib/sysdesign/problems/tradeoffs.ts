// What each Design Problem's solution gives up for what it gets: the same
// problem at several prices, and the main decisions with both sides of each.
// Shown in the unlocked solution. problems.test.ts runs every option through
// the simulator, so "passes" and "fails" here stay true.

import type { CallSpec, DesignNode } from "../engine/types";
import type { CanvasDesign } from "../canvas/model";
import { appsOf, build, cacheOf, cdnOf, cells, dbOf, filesOf, hooks, layered, lbOf, llmOf, notify, oneHook, outsideOf, queueOf, score, SUGGEST, usersOf, vectorOf } from "./problems";
import type { Problem } from "./types";

export interface Option {
  name: string;
  design: (p: Problem) => CanvasDesign;
  /** The scenario it fails, by id. Left out: it passes them all, whatever its price. */
  fails?: string;
  /** This is the solution. */
  chosen?: true;
  /** What the money buys, or what saving it costs. */
  note: string;
  /** For a budget with usage in it, which only a run can measure: about how much a month. */
  about?: number;
}

export interface Tradeoff {
  choice: string;
  gain: string;
  giveUp: string;
  /** When another choice would be better. */
  otherwise: string;
}

const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
const chosen = (note: string, name: string, about?: number): Option => ({ name, design: (p) => p.reference(), chosen: true, note, ...(about ? { about } : {}) });

/** Users → load balancer → `n` app servers making `calls`, with `rest` behind them. */
const fleet = (p: Problem, n: number, calls: CallSpec[], rest: DesignNode[], o: { parallel?: boolean; roundRobin?: boolean; retries?: number; queueCap?: number; dbs?: number } = {}): CanvasDesign => {
  const dbs = o.dbs ?? 1;
  return build(
    [
      ...usersOf(p, "lb", { retries: o.retries }),
      lbOf("lb", "Load balancer", ids("app", n), o.roundRobin ? "roundRobin" : undefined),
      ...appsOf(p, n, calls, { parallel: o.parallel }).map((a) => (o.queueCap ? { ...a, queueCap: o.queueCap } : a) as DesignNode),
      ...(dbs > 1 ? [lbOf("dblb", "Database balancer", ids("db", dbs))] : []),
      ...ids("db", dbs).map((id, i) => dbOf(p, id, dbs > 1 ? `Database ${i + 1}` : "Database")),
      ...rest,
      ...outsideOf(p),
    ],
    { ...Object.fromEntries(ids("app", n).map((id) => [id, "app" as const])), ...Object.fromEntries(ids("db", dbs).map((id) => [id, "db" as const])) },
  );
};

const url = (p: Problem, apps: number) => layered(p, { apps, cache: true, dbs: 1, policy: "roundRobin", retries: 1 });
const catalogue = (p: Problem, apps: number) => layered(p, { apps, cache: true, dbs: 1, writesViaCache: true });
const splitRW = (read: string): CallSpec[] => [{ to: read, on: "read" }, { to: "db1", on: "write" }];
const signup = (p: Problem, apps: number) => fleet(p, apps, [{ to: "db1" }, { to: "mail" }], [queueOf("mail", "Email queue", "email", 48, 3000)]);
const page = (p: Problem, apps: number) => fleet(p, apps, [{ to: "db1" }, { to: "price" }, { to: "stock" }, { to: "rcache" }], [cacheOf(p, "rcache", "Reviews cache", "reviews")], { parallel: true });
const food = (p: Problem, browse: number, order: number): CanvasDesign =>
  build(
    [...usersOf(p, "", { route: { browse: "blb", orders: "olb" } }), lbOf("blb", "Browsing", ids("app", browse)), lbOf("olb", "Orders", ids("ord", order)), ...appsOf(p, browse, [{ to: "db1" }]), ...appsOf(p, order, [{ to: "db1" }, { to: "pay" }], { prefix: "ord" }), dbOf(p, "db1", "Database"), ...outsideOf(p)],
    { ...Object.fromEntries([...ids("app", browse), ...ids("ord", order)].map((id) => [id, "app" as const])), db1: "db" },
  );
const bank = (p: Problem, apps: number, budget?: number) => {
  const call = { timeoutMs: 150, retry: { max: 2, baseMs: 50, capMs: 1000, jitter: true, ...(budget ? { budget } : {}) } };
  return fleet(p, apps, [{ to: "payer", ...call }, { to: "payee", ...call }, { to: "db1" }], []);
};
const chat = (p: Problem, to: string, rest: DesignNode[], call: Partial<CallSpec> = {}) =>
  build([...usersOf(p, "app1"), ...appsOf(p, 1, [{ to: "docs" }, { to, ...call }]).map((a) => ({ ...a, llmCalls: p.ai!.llmCalls }) as DesignNode), vectorOf(p, "docs", "Document search"), ...rest], { app1: "app" });

/** The photo app: who sends the photos, how many app servers, and whether a breaker guards Suggestions. */
const photos = (p: Problem, o: { apps?: number; by: "app" | "store" | "cdn"; breaker?: false }) => {
  const n = o.apps ?? 1;
  const app = n > 1 ? "lb" : "app1";
  const names = Array.from({ length: n }, (_, i) => `app${i + 1}`);
  const { breaker: _b, ...plain } = SUGGEST;
  return build(
    [
      ...usersOf(p, app, { route: { photos: { app, store: "files1", cdn: "cdn1" }[o.by] } }),
      ...(n > 1 ? [lbOf("lb", "Load balancer", names)] : []),
      ...(o.by === "cdn" ? [cdnOf("cdn1", "CDN", "files1")] : []),
      filesOf(p, "files1", "File storage"),
      ...appsOf(p, n, [{ to: "db1" }, o.breaker === false ? plain : SUGGEST, ...(o.by === "app" ? [{ to: "files1" }] : [])]),
      dbOf(p, "db1", "Database"),
      ...outsideOf(p),
    ],
    { ...Object.fromEntries(names.map((id) => [id, "app" as const])), db1: "db" },
  );
};

export const TRADEOFFS: Record<string, { options: Option[]; tradeoffs: Tradeoff[] }> = {
  "url-shortener": {
    options: [
      { name: "3 app servers and a cache", design: (p) => url(p, 3), fails: "spike", note: "Saves one server. Fine every normal day, then too slow the day a link goes viral." },
      chosen("Pays for a server that's half idle at the evening peak, so that a spike or a crash goes unnoticed.", "4 app servers and a cache"),
      { name: "5 app servers and a cache", design: (p) => url(p, 5), note: "More room than any test here needs. You pay for it every hour, spike or not." },
      { name: "No cache: 5 app servers, 3 databases", design: (p) => fleet(p, 5, splitRW("dblb"), [], { dbs: 3, roundRobin: true, retries: 1 }), note: "Works, for more money. Nothing can be out of date in a cache, but there are three databases to keep in step." },
    ],
    tradeoffs: [
      { choice: "A cache, not more databases", gain: "Answers over half the redirects for the price of about one and a half databases.", giveUp: "One more part that can fail, and a changed link could show its old address until the copy expires.", otherwise: "If links are edited often, or visits are spread evenly over all links, a cache helps far less." },
      { choice: "Four servers, not three", gain: "Room for a viral link, and for losing a server.", giveUp: "$119 a month for a server that's mostly waiting.", otherwise: "If a slow few seconds during a spike is acceptable, three are enough. Requirements decide this, not taste." },
      { choice: "One retry", gain: "Requests that hit a crashed server succeed on another.", giveUp: "Extra traffic just when servers are in trouble, and a \"create link\" that may happen twice.", otherwise: "Don't retry something that isn't safe to repeat, unless each request has an ID that lets the server spot the repeat." },
    ],
  },
  "product-catalogue": {
    options: [
      { name: "3 app servers and a cache", design: (p) => catalogue(p, 3), fails: "rush", note: "Sized for the sale, not for its busiest minutes, which is when a shop earns the most." },
      chosen("The cheapest one here that survives the rush, at about 80% busy.", "4 app servers and a cache"),
      { name: "5 app servers and a cache", design: (p) => catalogue(p, 5), note: "Also within budget. One server can fail in the rush and the rest still cope." },
      { name: "No cache: 6 app servers, 3 databases", design: (p) => fleet(p, 6, splitRW("dblb"), [], { dbs: 3 }), note: "Works, for over half as much again. There is no cached price to clear, but a read replica can be slightly behind, so an old price can still show for a moment." },
    ],
    tradeoffs: [
      { choice: "Cache the products", gain: "About 69% of views never reach the database.", giveUp: "You must now keep two copies of every price in step.", otherwise: "For a price at checkout, being right matters more than being fast: read the database." },
      { choice: "Clear the copy on every price change", gain: "Shoppers see a new price almost at once.", giveUp: "Each change empties a cached product, so heavy price changes cost you cache hits: 69% drops to about 56%.", otherwise: "If a minute-old value is fine, as for a description, just let copies expire. It's simpler." },
      { choice: "Four servers, or five?", gain: "Four saves $119 a month.", giveUp: "At 80% busy in the rush, there's little room if one fails.", otherwise: "If an hour offline in the sale would lose far more than $119, buy the fifth." },
    ],
  },
  "signup-emails": {
    options: [
      { name: "1 app server and a queue", design: (p) => signup(p, 1), note: "Passes every test here. But if that one server stops, nobody can sign up, and no test here stops it." },
      chosen("Pays $238 more for a second server that the traffic doesn't need, so one can fail or be updated safely.", "2 app servers and a queue"),
      { name: "2 app servers, no queue", design: (p) => fleet(p, 2, [{ to: "db1" }, { to: "email" }], []), fails: "normal", note: "Costs the same before traffic and has fewer parts, but everyone signing up waits for the email." },
    ],
    tradeoffs: [
      { choice: "Send emails through a queue", gain: "Sign-up answers at once, even when the email provider is slow.", giveUp: "The email arrives a little later, and you must watch the queue, handle repeats and deal with messages that keep failing.", otherwise: "If the user can't go on without the answer, such as a payment, make them wait for it." },
      { choice: "48 consumers", gain: "Clears a slow spell's backlog in seconds.", giveUp: "Nearly all of the provider's 50 places, so nothing else could use it at the same time.", otherwise: "If emails may arrive minutes later, fewer consumers are gentler on the provider." },
      { choice: "A second app server", gain: "No single server can stop sign-ups.", giveUp: "$238 a month that no speed test will ever show a benefit for.", otherwise: "For a hobby project or an internal tool, one server and a few minutes offline may be the right call." },
    ],
  },
  "login-sessions": {
    options: [
      { name: "3 app servers, a cache, 1 database", design: (p) => fleet(p, 3, splitRW("cache1"), [cacheOf(p, "cache1", "Session cache", "db1")]), fails: "cachecrash", note: "Saves the replica. Perfect until the cache goes down and takes the site with it." },
      { name: "2 app servers, a cache, 2 databases", design: (p) => fleet(p, 2, splitRW("cache1"), [cacheOf(p, "cache1", "Session cache", "dblb")], { dbs: 2 }), note: "The cheapest one here that passes. If one app server stops, a single one is left for the whole site." },
      chosen("Pays for a third app server as spare: losing one still leaves two.", "3 app servers, a cache, 2 databases"),
      { name: "2 app servers, 2 caches, 2 databases", design: (p) => fleet(p, 2, splitRW("clb"), [lbOf("clb", "Cache balancer", ["c1", "c2"]), cacheOf(p, "c1", "Cache 1", "dblb"), cacheOf(p, "c2", "Cache 2", "dblb")], { dbs: 2 }), note: "Spends the most on the part that a bad deploy takes down all at once. It helps if just one cache fails." },
    ],
    tradeoffs: [
      { choice: "A read replica", gain: "The site keeps working while the cache is down.", giveUp: "About $139 a month with its balancer, for a machine that does little on a normal day. It also runs slightly behind the primary.", otherwise: "If being logged out for a few minutes a year is acceptable, one database is enough." },
      { choice: "Keep sessions in a cache", gain: "Nearly every page load is checked in about a millisecond.", giveUp: "The biggest single cost here ($367), and logging someone out must also clear their cached session.", otherwise: "Signed tokens need no lookup at all, but are hard to cancel before they expire." },
      { choice: "Pay for safety, not speed", gain: "The worst day looks almost like a normal one.", giveUp: "Money spent on something that may rarely happen.", otherwise: "Ask what an hour offline costs the business. That number tells you how much safety to buy." },
    ],
  },
  "search-autocomplete": {
    options: [
      { name: "3 app servers and a cache", design: (p) => fleet(p, 3, [{ to: "cache1" }], [cacheOf(p, "cache1", "Cache", "db1")]), fails: "trend", note: "Saves one server, but falls behind when something is trending." },
      { name: "4 app servers, taking turns", design: (p) => fleet(p, 4, [{ to: "cache1" }], [cacheOf(p, "cache1", "Cache", "db1")], { roundRobin: true }), fails: "slowapp", note: "The same price as the solution. Only one setting differs, and one slow server ruins it." },
      chosen("Money buys the room for a trend; a free setting handles the slow server.", "4 app servers, least busy first"),
      { name: "5 app servers and a cache", design: (p) => fleet(p, 5, [{ to: "cache1" }], [cacheOf(p, "cache1", "Cache", "db1")]), note: "Passes with more room, for $119 more. Nothing here needs it." },
    ],
    tradeoffs: [
      { choice: "Send to the least busy server", gain: "A slow server gets less work, so it can't set your slowest 1%.", giveUp: "The balancer must track open requests, and a server that fails instantly looks idle and attracts traffic.", otherwise: "When crashes worry you more than slow servers, taking turns with a retry is safer: see the URL shortener." },
      { choice: "Cache the common prefixes", gain: "About three in four keystrokes are answered in about a millisecond.", giveUp: "$184 a month, and new trends show up only once old copies expire.", otherwise: "If suggestions must be personal to each user, few answers can be shared and the cache helps much less." },
      { choice: "A tight limit on the slowest 1%", gain: "Typing feels instant for almost everyone.", giveUp: "Servers must run with spare room: waiting lines grow quickly when they're nearly full.", otherwise: "For a report that people wait for anyway, run fewer servers and keep them busier." },
    ],
  },
  "product-page": {
    options: [
      { name: "3 app servers", design: (p) => page(p, 3), fails: "sale", note: "Saves $238 a month and loses the flash sale." },
      { name: "5 app servers, no reviews cache", design: (p) => fleet(p, 5, [{ to: "db1" }, { to: "price" }, { to: "stock" }, { to: "reviews" }], [], { parallel: true }), fails: "peak", note: "Costs more and still fails: your servers aren't what's slow, the reviews service is." },
      chosen("Pays for a cache exactly where the slow part is, and for servers sized for the sale.", "4 app servers and a reviews cache"),
      { name: "5 app servers and a reviews cache", design: (p) => page(p, 5), note: "One can fail in the sale, for $238 more. That's over the budget." },
    ],
    tradeoffs: [
      { choice: "Ask all services at once", gain: "The page waits for the slowest answer, not for the sum of them all.", giveUp: "Every view hits all the services together, and one of them failing or slowing affects every page.", otherwise: "If one call needs another's answer, or you can stop early, ask one after another." },
      { choice: "Cache reviews, but not price or stock", gain: "Two thirds of the calls to the slowest service disappear.", giveUp: "A new review may take a while to show. Price and stock stay right, but cost a call every time.", otherwise: "Ask of each piece of data: what happens if it's a minute old? A late review harms nobody; a wrong price does." },
      { choice: "Four servers for a sale that's rare", gain: "The page survives twice its normal peak.", giveUp: "Half of them are spare the rest of the time.", otherwise: "If sales are planned, add servers just before and remove them after. This problem doesn't offer that; the playground's auto-scaling group does." },
    ],
  },
  "flash-sale-orders": {
    options: [
      { name: "1 app server and a queue", design: (p) => fleet(p, 1, [{ to: "db1", on: "read" }, { to: "q", on: "write" }], [queueOf("q", "Order queue", "db1", 16, 10_000)]), fails: "opens", note: "Saves $238, then can't take the orders in when the sale opens." },
      chosen("The queue lets one small database survive a burst well beyond its limit.", "2 app servers and a queue"),
      { name: "No queue: 4 app servers, 2 databases", design: (p) => fleet(p, 4, splitRW("dblb"), [], { dbs: 2 }), fails: "opens", note: "Twice the price and still fails: every order must still be written to one database at once." },
    ],
    tradeoffs: [
      { choice: "Queue the orders", gain: "No order is lost, and the database is sized for a normal day instead of the opening seconds.", giveUp: "\"Received\" isn't \"done\": an order may take several seconds to show up in the shopper's account.", otherwise: "If the answer must be final at once, such as the last seat on a train, limit how many you let in instead: see Tatkal booking." },
      { choice: "16 consumers", gain: "Clears the backlog in time, and order checks stay fast.", giveUp: "Orders wait longer than they would with more consumers.", otherwise: "If nobody checks orders during the sale, more consumers would clear it sooner." },
      { choice: "Room for 10,000 orders", gain: "Nobody is turned away when the sale opens.", giveUp: "A longer line means a longer wait, and a problem behind it can stay hidden for longer.", otherwise: "If an order is worthless after a minute, a short queue that says no is kinder." },
    ],
  },
  "food-delivery": {
    options: [
      { name: "1 browsing server, 1 order server", design: (p) => food(p, 1, 1), fails: "rush", note: "Payments stay apart from browsing, but one browsing server can't take the rush." },
      chosen("Few machines, in the right places: slow payments can only fill the order server.", "2 browsing servers, 1 order server"),
      { name: "2 browsing servers, 2 order servers", design: (p) => food(p, 2, 2), note: "Orders keep working if an order server stops, for $238 more. That's over the budget." },
      { name: "8 servers shared by everything", design: (p) => fleet(p, 8, [{ to: "db1" }, { to: "pay", on: "write" }], []), fails: "slowpay", note: "More than twice the price and still fails. Slow payments simply fill all eight." },
    ],
    tradeoffs: [
      { choice: "Separate servers for orders", gain: "A slow payment provider can't stop people browsing.", giveUp: "One group can be busy while the other sits idle, and there are two groups to run.", otherwise: "If nothing you call can turn slow, one shared group uses its machines better." },
      { choice: "A single order server", gain: "$238 a month saved.", giveUp: "If it stops, nobody can order until it's back. No test here checks that.", otherwise: "Orders are the income. With a bigger budget, a second order server is the first thing to buy." },
      { choice: "Let some orders fail", gain: "During the payment slowdown, everything else keeps working.", giveUp: "About 3% of all requests, nearly all of them orders.", otherwise: "If a lost order is too costly, pay for a second payment provider to switch to." },
    ],
  },
  "tatkal-booking": {
    options: [
      { name: "2 booking servers", design: (p) => fleet(p, 2, [{ to: "db1" }], [], { queueCap: 30 }), fails: "busy", note: "Can't keep up even on a busy morning without the rush." },
      { name: "3 booking servers, no limit on waiting", design: (p) => fleet(p, 3, [{ to: "db1" }], []), fails: "rush", note: "The same price as the solution. Being unable to say no makes almost everyone wait for nothing." },
      chosen("Sized for a busy morning. In the rush it turns most people away, but at once.", "3 booking servers, short waiting line"),
      { name: "5 booking servers, short waiting line", design: (p) => fleet(p, 5, [{ to: "db1" }], [], { queueCap: 30 }), note: "Serves more people in the rush for about half as much again, and still turns most away. Over the budget." },
    ],
    tradeoffs: [
      { choice: "Turn people away quickly", gain: "Those let in are served in milliseconds, and nobody waits 3 seconds for a failure.", giveUp: "Most people in the rush are told no.", otherwise: "If work can be finished later, as with orders for goods you have plenty of, queue it instead: see Flash-sale orders." },
      { choice: "Don't buy servers for the rush", gain: "Taking all 10,000 a second would need about 16 booking servers, near $3,800 a month, and a faster database too, because this one handles about 8,000. Three servers cost $715.", giveUp: "A few bad minutes each morning.", otherwise: "More servers wouldn't create more seats. If more people served did mean more sales, renting servers just for the rush could pay for itself." },
      { choice: "A limit of 30 waiting", gain: "Waits stay short even on a server that has slowed down.", giveUp: "A small burst on a quiet day may be turned away when a slightly longer wait would have been fine.", otherwise: "Set it from the longest wait you'd accept, multiplied by how many a server finishes each second." },
    ],
  },
  "payment-switch": {
    options: [
      { name: "1 switch server", design: (p) => bank(p, 1, 0.1), fails: "payerslow", note: "Saves $953. When a bank slows, all its workers are stuck waiting." },
      { name: "2 switch servers, retries without a budget", design: (p) => bank(p, 2), fails: "payerslow", note: "The same price as the solution. Unlimited retries turn a 5-second problem into an outage." },
      chosen("The retry settings cost nothing. The second server pays for surviving a slow bank.", "2 switch servers, a 10% retry budget"),
      { name: "3 switch servers, a 10% retry budget", design: (p) => bank(p, 3, 0.1), note: "Within the budget. One server can fail while a bank is slow and two remain." },
    ],
    tradeoffs: [
      { choice: "Give up on a bank after 150 ms", gain: "The slowest 1% of payments stay under the limit.", giveUp: "Some calls you abandon had actually worked, so you must check what really happened to the money.", otherwise: "If repeating a call could do harm and the bank can't spot repeats, wait longer rather than retry." },
      { choice: "Limit retries to 10% of traffic", gain: "The bank recovers as soon as its problem ends.", giveUp: "During the slowdown, some payments fail that another try might have saved.", otherwise: "For rare, unrelated failures, a budget hardly matters. It earns its keep when everything fails at once." },
      { choice: "Two servers, or three?", gain: "Two save $953 a month and pass every test.", giveUp: "If one stops while a bank is slow, you're left with the single-server design that fails.", otherwise: "For a real payment system, an outage costs far more than $953. Most teams would buy the third." },
    ],
  },
  "support-chatbot": {
    options: [
      { name: "Small model first, large as backup", design: (p) => chat(p, "c", [cacheOf(p, "c", "Answer cache", "llm1"), llmOf(p, "llm1", "LLM API", "small", "llm2"), llmOf(p, "llm2", "Backup LLM", "large")]), fails: "normal", about: 22_000, note: "By far the cheapest and the fastest. But the large model answers almost nothing, and this shop asked for it on at least half." },
      { name: "Calls split evenly between the models", design: (p) => chat(p, "c", [cacheOf(p, "c", "Answer cache", "mlb"), lbOf("mlb", "Model balancer", ["llm1", "llm2"], "roundRobin"), llmOf(p, "llm1", "LLM API", "large"), llmOf(p, "llm2", "Small LLM", "small")], { retry: { max: 3, baseMs: 50, capMs: 1000, jitter: true } }), about: 73_000, note: "Passes for a little over half the price. The small model writes half of every day's answers, even when the large one is free." },
      chosen("Pays most for quality: the small model helps only when the large one can't.", "Large model, small backup, a cache", 133_000),
      { name: "Large model, small backup, no cache", design: (p) => chat(p, "llm1", [llmOf(p, "llm1", "LLM API", "large", "llm2"), llmOf(p, "llm2", "Backup LLM", "small")]), fails: "sale", about: 149_000, note: "Pays the full price to write the same answers again and again, and is slower for it." },
    ],
    tradeoffs: [
      { choice: "The large model first", gain: "The best answers for nearly every chat.", giveUp: "Each call costs 20 times as much as on the small model, and takes over twice as long.", otherwise: "If the small model does well on your real questions, use it first and save the large one for hard ones." },
      { choice: "A cache for repeat questions", gain: "About 3 in 10 calls cost nothing and take no time, for $92 a month.", giveUp: "A cached answer can be out of date, or wrong for this person.", otherwise: "Never cache answers about one person's order or account." },
      { choice: "A weaker model as the backup", gain: "People get an answer when the large model is full or down.", giveUp: "Those answers are simpler, and you have two models to test.", otherwise: "If a poor answer is worse than none, as with medical advice, hand the chat to a person instead." },
    ],
  },
  "photo-sharing": {
    options: [
      { name: "2 app servers, no CDN", design: (p) => photos(p, { apps: 2, by: "app" }), fails: "normal", about: 2839, note: "Costs more than the solution, because sending from your own servers is no cheaper. Photos take about 125 ms, four times as long." },
      { name: "Photos straight from file storage", design: (p) => photos(p, { by: "store" }), fails: "normal", about: 2688, note: "Nothing breaks, and it's simple. But every photo takes about 100 ms, for about the same money." },
      chosen("Most of it pays for sending the photos, which you'd pay whoever sends them.", "CDN for photos, a circuit breaker for Suggestions", 2646),
      { name: "CDN and 2 app servers", design: (p) => photos(p, { apps: 2, by: "cdn" }), about: 2786, note: "About $140 more. Pages keep working when one server stops, which this problem doesn't test." },
      { name: "CDN and 3 app servers, no circuit breaker", design: (p) => photos(p, { apps: 3, by: "cdn", breaker: false }), fails: "viral", about: 2906, note: "Enough workers to wait out a slow Suggestions, so every request is answered. But it costs about $260 more to do nothing but wait, and pages take a second." },
    ],
    tradeoffs: [
      { choice: "A CDN in front of file storage", gain: "Photos arrive in about 29 ms instead of 100 or more, and your server never sees them.", giveUp: "A photo that changes, or is deleted, can still be seen for up to an hour.", otherwise: "For files that few people open twice, a CDN rarely has a copy. Send them straight from file storage." },
      { choice: "Keep copies for 1 hour, not 10 seconds or 1 day", gain: "The CDN has most photos ready, and a change still shows within the hour.", giveUp: "It is a middle: a day is a little faster, and 10 seconds is a lot fresher.", otherwise: "If a file never changes under the same name, keep it for as long as you can." },
      { choice: "Photos in file storage, not in the database", gain: "$0.023 a month for each GB, and the database is left to do database work.", giveUp: "Two places to keep in step: the photo's details are in one and the photo in the other.", otherwise: "Small pieces of data that you search by belong in the database." },
      { choice: "Answer pages without Suggestions when it fails", gain: "Another team's bad day doesn't stop your pages.", giveUp: "For a while, people see a page with less on it, and it can go unnoticed unless you watch for it.", otherwise: "Never do this for a part that matters, such as a payment or a safety check. Fail, and say so." },
      { choice: "A circuit breaker on that line", gain: "Pages stop waiting after the first second or so, and Suggestions gets room to recover.", giveUp: "Some calls that would have worked are never sent, and it's one more thing to set up and test.", otherwise: "If calls fail only now and then, a time limit and a retry are enough." },
    ],
  },
  notifications: {
    options: [
      { name: "1 app server and a queue", design: (p) => notify(p, 1, 28), fails: "logins", note: "Saves $238. Each login code keeps a worker waiting for the provider, and one server runs out of them when everyone logs in." },
      { name: "2 app servers, no queue", design: (p) => fleet(p, 2, [{ to: "db1" }, { to: "sms" }], []), fails: "normal", note: "The same price before traffic. Everything stands in one line, so a sale stops people logging in." },
      { name: "2 app servers, a queue with 200 consumers", design: (p) => notify(p, 2, 200), fails: "sale", note: "The same price again. The queue lets so many through at once that it might as well not be there." },
      chosen("The limit of 28 costs nothing. The second server pays for a busy login day.", "2 app servers, a queue with 28 consumers"),
      { name: "3 app servers, a queue with 28 consumers", design: (p) => notify(p, 3, 28), note: "One server can fail and two remain. It works, but costs more than the budget." },
    ],
    tradeoffs: [
      { choice: "Only sale messages go on the queue", gain: "A login code never waits behind a sale.", giveUp: "Two paths to build and watch, and some sale messages arrive several seconds late.", otherwise: "If nothing is urgent, one queue for everything is simpler." },
      { choice: "28 consumers", gain: "12 of the provider's 40 places are always free for login codes.", giveUp: "On a quiet night those places sit empty, and a sale takes longer to send.", otherwise: "If the sale must reach everyone within a minute, buy more room from the provider rather than take it from login codes." },
      { choice: "One provider for both", gain: "One contract, one bill and one thing to set up.", giveUp: "When the provider is slow, login codes are slow too. No limit of yours can fix that.", otherwise: "If people can't work without logging in, pay for a second provider just for codes." },
    ],
  },
  "live-score": {
    options: [
      { name: "4 app servers send the scores", design: (p) => score(p, { by: "app", apps: 4 }), fails: "normal", about: 1401, note: "Cheaper only because it hardly answers anyone. Taking the whole wicket would need about 22 servers." },
      { name: "Straight from file storage", design: (p) => score(p, { by: "store" }), fails: "normal", about: 1578, note: "About $920 less, and nothing breaks. But every check takes about 100 ms." },
      chosen("Most of it is the CDN's charge for each request, because the files are tiny and there are so many checks.", "CDN keeping scores for 10 seconds", 2497),
      { name: "CDN and 2 app servers", design: (p) => score(p, { by: "cdn", apps: 2 }), about: 2650, note: "About $150 more. Comments keep working when one server stops, which this problem doesn't test." },
    ],
    tradeoffs: [
      { choice: "A score may be 10 seconds old", gain: "File storage gets a few requests a second, however many fans there are.", giveUp: "Some fans hear their neighbour cheer first.", otherwise: "If seconds matter, as with betting, push each new score over an open connection and pay for holding all those connections." },
      { choice: "A CDN, not file storage alone", gain: "A check takes about 23 ms instead of about 100.", giveUp: "About $920 a month. With tiny files, the price for each request is most of the bill.", otherwise: "If 100 ms is fine, go straight to file storage. Asking the app to check less often saves money with either." },
      { choice: "Keep scores and comments apart", gain: "A comment storm can't stop the score.", giveUp: "Two paths to run instead of one.", otherwise: "For a small site with little traffic, one server for both is easier to look after." },
    ],
  },
  "webhook-delivery": {
    options: [
      { name: "2 app servers, no queue", design: (p) => fleet(p, 2, [{ to: "db1" }, ...p.outside!.map((o) => ({ to: o.id }))], []), fails: "normal", note: "The fewest parts, but every buyer waits for three other companies." },
      { name: "2 app servers, one queue and one sender", design: (p) => oneHook(p, 2, 16, { parallel: true }), fails: "slow", note: "Costs $238 more than the solution, for the sender. One slow partner still holds up the other two." },
      { name: "1 app server, a queue for each partner", design: (p) => hooks(p, 1, 16), note: "Passes every test here. But if that one server stops, nobody can order." },
      chosen("Pays $238 for a second app server. Queues have no fixed price, so three cost no more than one until messages flow.", "2 app servers, a queue for each partner"),
    ],
    tradeoffs: [
      { choice: "A queue for each partner", gain: "A slow partner delays only its own messages.", giveUp: "Three lines to watch instead of one, and three messages to pay for with each order.", otherwise: "With one partner, or partners who must all succeed together, one queue is enough." },
      { choice: "Answer the buyer before partners know", gain: "An order is confirmed in about 20 ms, even when a partner is down.", giveUp: "For a moment, or for hours on a bad day, a partner doesn't know about an order you accepted.", otherwise: "If a partner may say no, as with a payment, wait for its answer." },
      { choice: "Room for 3,000 messages", gain: "Orders keep working while a partner is slow for a long time.", giveUp: "Old messages wait too, and the partner gets a flood when it recovers.", otherwise: "If a late message is worth nothing, keep the line short and drop the old ones." },
    ],
  },
  "driver-locations": {
    options: [
      { name: "One database for the city, 4 app servers", design: (p) => fleet(p, 4, [{ to: "db1" }], [], { roundRobin: true, retries: 1 }), fails: "evening", note: "Saves $139. More app servers can't help, because the database is what's full." },
      { name: "A half each, 1 app server in each", design: (p) => cells(p, 1, 1), fails: "stadium", note: "Saves $477. Fine on a normal evening, with nothing to spare on a special one." },
      chosen("Pays for a second server in each half, so that a crash or a full stadium goes almost unnoticed.", "A half each, 2 app servers in each"),
      { name: "A half each, 3 app servers in each", design: (p) => cells(p, 3, 1), note: "Fewer requests fail in a crash. It costs $477 more than the solution, which is over the budget." },
    ],
    tradeoffs: [
      { choice: "Split the city", gain: "Each database does half the work, and you can split again as you grow.", giveUp: "Anything about the whole city, such as counting all drivers, now has to ask every part.", otherwise: "While one database can still cope, don't split. It is hard to undo." },
      { choice: "Split by place, not by driver", gain: "A search asks one database, because the drivers near a rider are together.", giveUp: "Busy places make busy databases, and a driver who crosses the line must be moved.", otherwise: "If you always look things up by driver, split by driver. The load is then far more even." },
      { choice: "Save every location before answering", gain: "Riders always see the newest place.", giveUp: "Hundreds of writes a second for data that is old within seconds.", otherwise: "Losing a location does little harm, so many real systems keep only the latest one, in memory." },
    ],
  },
};
