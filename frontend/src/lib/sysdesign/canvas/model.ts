// The canvas playground's design: an engine Design plus where each block sits
// on the canvas. The engine Design stays the one source of truth; the canvas
// only draws it and edits it through the functions here, so share links, the
// simulator and (later) grading and the AI review all read the same object.

import { DEFAULT_CONFIG, FAULT_FROM, FAULT_UNTIL, HEALTH_CHECK_MS, KEYS, RUN_MS, SLOW_DB_FACTOR, WARMUP_MS, toDesign } from "../playground/config";
import { callsFor, leadsTo, targetsOf, validateDesign, type CallSpec, type Design, type DesignNode, type NodeKind, type Scenario } from "../engine/types";

export interface XY {
  x: number;
  y: number;
}

/** A failure the learner sets on one block: it crashes, or runs 3× slower, partway through the run. */
export type BlockFault = "crash" | "slow";

export interface CanvasDesign {
  design: Design;
  positions: Record<string, XY>;
  faults: Record<string, BlockFault>;
  /** In a challenge: which services are app servers and which are databases, so the challenge's locks know what to hold. */
  roles?: Record<string, "app" | "db">;
}

// ---------------------------------------------------------------------------
// Blocks the learner can add. Several presets share one engine kind: a
// database is a service with more workers and a shorter time per request.

export type Preset = "users" | "loadBalancer" | "appServer" | "database" | "cache" | "queue" | "autoScaling" | "serverless" | "rateLimiter" | "llm" | "vectorDb" | "cdn" | "fileStore";

export interface PresetInfo {
  preset: Preset;
  kind: NodeKind;
  /** Default label, numbered when there is more than one. */
  label: string;
}

export const PRESETS: PresetInfo[] = [
  { preset: "users", kind: "client", label: "Users" },
  { preset: "loadBalancer", kind: "loadBalancer", label: "Load balancer" },
  { preset: "appServer", kind: "service", label: "App server" },
  { preset: "database", kind: "service", label: "Database" },
  { preset: "cache", kind: "cache", label: "Cache" },
  { preset: "queue", kind: "queue", label: "Queue" },
  { preset: "autoScaling", kind: "service", label: "Auto-scaling group" },
  { preset: "serverless", kind: "service", label: "Serverless function" },
  { preset: "rateLimiter", kind: "rateLimiter", label: "Rate limiter" },
  { preset: "llm", kind: "llm", label: "LLM API" },
  { preset: "vectorDb", kind: "vectorDb", label: "Vector database" },
  { preset: "cdn", kind: "cdn", label: "CDN" },
  { preset: "fileStore", kind: "fileStore", label: "File storage" },
];

/** How the block list is laid out. */
export const PRESET_GROUPS: { name: string; presets: Preset[] }[] = [
  { name: "Traffic", presets: ["users", "cdn", "loadBalancer", "rateLimiter"] },
  { name: "Compute", presets: ["appServer", "autoScaling", "serverless"] },
  { name: "Data", presets: ["database", "cache", "fileStore", "queue"] },
  { name: "AI", presets: ["llm", "vectorDb"] },
];

/** Blocks that scale by themselves or turn requests away. Challenges and problems made before them don't offer them. */
export const SCALING_PRESETS: Preset[] = ["autoScaling", "serverless", "rateLimiter"];

/** Blocks for AI systems. Only the sandbox and problems about AI offer them. */
export const AI_PRESETS: Preset[] = ["llm", "vectorDb"];

/** Blocks for sending files. Where they aren't offered, circuit breakers and answers with a part left out aren't either. */
export const DELIVERY_PRESETS: Preset[] = ["cdn", "fileStore"];

/** How long a CDN can be told to keep a copy. */
export const KEEP_TIMES = [
  { ms: 10_000, label: "10 seconds" },
  { ms: 3_600_000, label: "1 hour" },
  { ms: 86_400_000, label: "1 day" },
] as const;
export const keepLabel = (ms: number) => KEEP_TIMES.find((k) => k.ms === ms)?.label ?? `${Math.round(ms / 1000)} seconds`;

export const DEFAULT_BREAKER = { failShare: 0.5, waitMs: 2000 };

export const presetInfo = (p: Preset): PresetInfo => PRESETS.find((x) => x.preset === p)!;

/** A fresh block of this preset, with an id and label not already used. Calls start unconnected (`to: ""`). */
export function makeNode(preset: Preset, design: Design): DesignNode {
  const info = presetInfo(preset);
  const ids = new Set(design.nodes.map((n) => n.id));
  const labels = new Set(design.nodes.map((n) => n.label ?? n.id));
  let i = 1;
  while (ids.has(`${preset}${i}`)) i++;
  const id = `${preset}${i}`;
  let label = info.label;
  for (let k = 2; labels.has(label); k++) label = `${info.label} ${k}`;
  switch (preset) {
    case "users":
      return { id, label, kind: "client", rps: DEFAULT_CONFIG.users.rps, writeShare: DEFAULT_CONFIG.users.writePct / 100, keys: KEYS, call: { to: "", timeoutMs: DEFAULT_CONFIG.users.timeoutMs } };
    case "loadBalancer":
      return { id, label, kind: "loadBalancer", policy: DEFAULT_CONFIG.lb.policy, to: [], healthCheckMs: HEALTH_CHECK_MS };
    case "appServer":
      return { id, label, kind: "service", workers: DEFAULT_CONFIG.app.workers, service: { kind: "exp", meanMs: DEFAULT_CONFIG.app.ms }, calls: [] };
    case "database":
      return { id, label, kind: "service", workers: DEFAULT_CONFIG.db.workers, service: { kind: "exp", meanMs: DEFAULT_CONFIG.db.ms }, calls: [] };
    case "cache":
      return { id, label, kind: "cache", capacity: DEFAULT_CONFIG.cache.size, policy: DEFAULT_CONFIG.cache.policy, hitMs: 1, call: { to: "" } };
    case "queue":
      return { id, label, kind: "queue", capacity: 1000, consumers: 4, call: { to: "" } };
    case "autoScaling":
      return { id, label, kind: "service", workers: DEFAULT_CONFIG.app.workers, service: { kind: "exp", meanMs: DEFAULT_CONFIG.app.ms }, calls: [], scale: { min: 2, max: 6, targetUtil: 0.7, startMs: 4000 } };
    case "serverless":
      return { id, label, kind: "service", workers: 100, service: { kind: "exp", meanMs: 100 }, calls: [], serverless: { coldMs: 400 } };
    case "rateLimiter":
      return { id, label, kind: "rateLimiter", rps: 500, burst: 200, call: { to: "" } };
    case "llm":
      // A second one is most often a backup, so it starts as the cheaper model.
      return { id, label, kind: "llm", model: design.nodes.some((n) => n.kind === "llm") ? "small" : "large", requestsPerMin: 1000, outputPerMin: 200_000, promptTokens: 600, answerTokens: 300, call: { to: "" } };
    case "vectorDb":
      return { id, label, kind: "vectorDb", gb: 2, passages: 3 };
    case "cdn":
      return { id, label, kind: "cdn", keepMs: 3_600_000, call: { to: "" } };
    case "fileStore":
      return { id, label, kind: "fileStore", gb: 500, fileKb: 200 };
  }
}

// ---------------------------------------------------------------------------
// A jump in traffic: a Users block sends 2 or 4 times its normal rate for the
// middle of the run, then goes back.

export const JUMP_FROM = 10_000;
export const JUMP_UNTIL = 20_000;
export const JUMPS = [1, 2, 4] as const;
/** The most requests a second a jump can reach, so a run stays quick. */
export const JUMP_CAP = 5000;

export const jumpSteps = (rps: number, times: number) => (times > 1 ? [{ atMs: JUMP_FROM, rps: Math.min(JUMP_CAP, rps * times) }, { atMs: JUMP_UNTIL, rps }] : undefined);

/** The rate during the jump, or null when these steps aren't one. */
export function jumpPeak(steps?: { atMs: number; rps: number }[]): number | null {
  return steps?.length === 2 && steps[0].atMs === JUMP_FROM && steps[1].atMs === JUMP_UNTIL ? steps[0].rps : null;
}

/** How many times the normal rate this block jumps to: 1, 2 or 4. */
export function jumpTimes(rps: number, steps?: { atMs: number; rps: number }[]): number {
  const peak = jumpPeak(steps);
  if (peak === null) return 1;
  // Near the cap, 4 times can come out lower: the nearest choice that gives this peak.
  return JUMPS.find((t) => t > 1 && Math.min(JUMP_CAP, rps * t) >= peak) ?? 4;
}

// ---------------------------------------------------------------------------
// Connections. Each engine kind holds its outgoing calls differently:
// clients, caches and queues have exactly one; load balancers a list of
// targets; services a list of calls. An LLM's one line goes to its backup, and
// a vector database has none.

/** Blocks that send to one other block: connecting them again moves the line. */
export const oneWayOut = (n: DesignNode | undefined): n is Extract<DesignNode, { call: CallSpec }> => !!n && "call" in n;

export interface Link {
  id: string;
  source: string;
  target: string;
  /** Index into a service's `calls`, so two calls to the same block stay apart. */
  index: number;
  /** The call's settings, or null for a load balancer's target (it has none). */
  spec: CallSpec | null;
}

export function linksOf(design: Design): Link[] {
  const out: Link[] = [];
  for (const n of design.nodes) {
    switch (n.kind) {
      case "client":
      case "cache":
      case "queue":
      case "rateLimiter":
      case "llm":
      case "cdn":
        if (n.call.to) out.push({ id: `${n.id}>${n.call.to}#0`, source: n.id, target: n.call.to, index: 0, spec: n.call });
        break;
      case "loadBalancer":
        n.to.forEach((t, i) => out.push({ id: `${n.id}>${t}#${i}`, source: n.id, target: t, index: i, spec: null }));
        break;
      case "service":
        (n.calls ?? []).forEach((c, i) => out.push({ id: `${n.id}>${c.to}#${i}`, source: n.id, target: c.to, index: i, spec: c }));
        break;
    }
  }
  return out;
}

/** Why a connection from `source` to `target` isn't allowed, or null when it is. */
export function connectionProblem(design: Design, source: string, target: string): string | null {
  const s = design.nodes.find((n) => n.id === source);
  const t = design.nodes.find((n) => n.id === target);
  if (!s || !t) return "That block doesn't exist.";
  if (source === target) return "A block can't send requests to itself.";
  if (t.kind === "client") return "Users only send requests; nothing sends requests to them.";
  if (s.kind === "vectorDb") return "A vector database only answers searches. It sends nothing on.";
  if (s.kind === "fileStore") return "File storage only answers requests for files. It sends nothing on.";
  if (s.kind === "cdn" && !["fileStore", "service", "loadBalancer", "rateLimiter"].includes(t.kind)) return "A CDN fetches from file storage, or from your servers.";
  if (s.kind === "llm" && t.kind !== "llm") return "An LLM API can only send on to another LLM API, as its backup.";
  if (targetsOf(s).includes(target) && s.kind !== "service") return "Those two are already connected.";
  // Would requests come back round to where they started?
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const reaches = (from: string): boolean => {
    if (from === source) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    const n = byId.get(from);
    return !!n && targetsOf(n).filter(Boolean).some(reaches);
  };
  if (reaches(target)) return "That would send requests round in a loop.";
  return null;
}

const mapNode = (design: Design, id: string, f: (n: DesignNode) => DesignNode): Design => ({ nodes: design.nodes.map((n) => (n.id === id ? f(n) : n)) });

/** Connect two blocks. Clients, caches and queues have one target, so connecting them again replaces it. */
export function connect(design: Design, source: string, target: string): Design {
  if (connectionProblem(design, source, target)) return design;
  return mapNode(design, source, (n) => {
    switch (n.kind) {
      case "client":
      case "cache":
      case "queue":
      case "rateLimiter":
      case "llm":
      case "cdn":
        return { ...n, call: { ...n.call, to: target } };
      case "fileStore":
      case "vectorDb":
        return n;
      case "loadBalancer":
        return { ...n, to: [...n.to, target] };
      case "service":
        return { ...n, calls: [...(n.calls ?? []), { to: target }] };
    }
  });
}

export function disconnect(design: Design, link: Pick<Link, "source" | "index">): Design {
  return mapNode(design, link.source, (n) => {
    switch (n.kind) {
      case "client":
      case "cache":
      case "queue":
      case "rateLimiter":
      case "llm":
      case "cdn":
        return { ...n, call: { ...n.call, to: "" } };
      case "fileStore":
      case "vectorDb":
        return n;
      case "loadBalancer":
        return { ...n, to: n.to.filter((_, i) => i !== link.index) };
      case "service":
        return { ...n, calls: (n.calls ?? []).filter((_, i) => i !== link.index) };
    }
  });
}

/** Change one call's settings (timeout, retries, reads or writes only). */
export function updateCall(design: Design, link: Pick<Link, "source" | "index">, patch: Partial<Omit<CallSpec, "to">>): Design {
  return mapNode(design, link.source, (n) => {
    switch (n.kind) {
      case "client":
      case "cache":
      case "queue":
      case "rateLimiter":
      case "llm":
      case "cdn":
        return { ...n, call: { ...n.call, ...patch } };
      case "service":
        return { ...n, calls: (n.calls ?? []).map((c, i) => (i === link.index ? { ...c, ...patch } : c)) };
      case "loadBalancer":
      case "vectorDb":
      case "fileStore":
        return n;
    }
  });
}

/** Remove a block and every connection into it. */
export function removeNode(cd: CanvasDesign, id: string): CanvasDesign {
  const nodes = cd.design.nodes
    .filter((n) => n.id !== id)
    .map((n): DesignNode => {
      switch (n.kind) {
        case "client":
        case "cache":
        case "queue":
        case "rateLimiter":
        case "llm":
        case "cdn":
          return n.call.to === id ? { ...n, call: { ...n.call, to: "" } } : n;
        case "loadBalancer":
          return { ...n, to: n.to.filter((t) => t !== id) };
        case "service":
          return { ...n, calls: (n.calls ?? []).filter((c) => c.to !== id) };
        case "vectorDb":
        case "fileStore":
          return n;
      }
    });
  const { [id]: _p, ...positions } = cd.positions;
  const { [id]: _f, ...faults } = cd.faults;
  return { ...cd, design: { nodes }, positions, faults };
}

/**
 * The design with no block that scales by itself or turns requests away: groups
 * and functions become one plain server, and rate limiters go. For challenges
 * and problems that don't offer them, whatever a link says.
 */
export function withoutScaling(cd: CanvasDesign): CanvasDesign {
  const plain = (n: DesignNode) => n.kind !== "rateLimiter" && !(n.kind === "service" && (n.scale || n.serverless));
  if (cd.design.nodes.every(plain)) return cd;
  const kept = cd.design.nodes.filter((n) => n.kind === "rateLimiter").reduce((d, n) => removeNode(d, n.id), cd);
  const nodes = kept.design.nodes.map((n): DesignNode => {
    if (n.kind !== "service") return n;
    const { scale: _s, serverless: _f, ...rest } = n;
    return rest;
  });
  return { ...kept, design: { nodes } };
}

/** The design with no AI blocks, for challenges and problems that don't offer them, whatever a link says. */
export function withoutAi(cd: CanvasDesign): CanvasDesign {
  const isAi = (n: DesignNode) => n.kind === "llm" || n.kind === "vectorDb";
  if (!cd.design.nodes.some((n) => isAi(n) || (n.kind === "service" && n.llmCalls !== undefined))) return cd;
  const kept = cd.design.nodes.filter(isAi).reduce((d, n) => removeNode(d, n.id), cd);
  const nodes = kept.design.nodes.map((n): DesignNode => {
    if (n.kind !== "service") return n;
    const { llmCalls: _l, ...rest } = n;
    return rest;
  });
  return { ...kept, design: { nodes } };
}

/** The design with no CDN, file storage, circuit breakers or optional calls, for challenges and problems that don't offer them, whatever a link says. */
export function withoutDelivery(cd: CanvasDesign): CanvasDesign {
  const isDelivery = (n: DesignNode) => n.kind === "cdn" || n.kind === "fileStore";
  const extra = (n: DesignNode) => isDelivery(n) || (n.kind === "client" && n.files !== undefined) || (n.kind === "service" && (n.calls ?? []).some((c) => c.breaker || c.fallback));
  if (!cd.design.nodes.some(extra)) return cd;
  const kept = cd.design.nodes.filter(isDelivery).reduce((d, n) => removeNode(d, n.id), cd);
  const nodes = kept.design.nodes.map((n): DesignNode => {
    if (n.kind === "client") {
      const { files: _f, ...rest } = n;
      return rest;
    }
    if (n.kind !== "service" || !n.calls) return n;
    return { ...n, calls: n.calls.map(({ breaker: _b, fallback: _o, ...c }) => c) };
  });
  return { ...kept, design: { nodes } };
}

export const hasFiles = (design: Design): boolean => design.nodes.some((n) => n.kind === "cdn" || n.kind === "fileStore" || (n.kind === "client" && n.files));

/** Whether this server asks an LLM itself, so how many times it does is its setting. */
export const asksLlm = (design: Design, n: DesignNode): boolean => n.kind === "service" && (n.calls ?? []).some((c) => leadsTo(design, c.to, "llm", true));

export const hasLlm = (design: Design): boolean => design.nodes.some((n) => n.kind === "llm");

export function updateNode(design: Design, id: string, patch: Partial<DesignNode>): Design {
  return mapNode(design, id, (n) => ({ ...n, ...patch }) as DesignNode);
}

// ---------------------------------------------------------------------------
// Checks before a run.

export interface Issue {
  /** The block it's about, if any, so the canvas can highlight it. */
  node?: string;
  message: string;
}

/** Problems that stop the design from running. Empty when it can run. */
export function validateCanvas(cd: CanvasDesign): Issue[] {
  const { design } = cd;
  const issues: Issue[] = [];
  const name = (n: DesignNode) => n.label ?? n.id;
  if (!design.nodes.some((n) => n.kind === "client")) issues.push({ message: "Add Users: without them, no requests are sent." });
  for (const n of design.nodes) {
    if ((n.kind === "client" || n.kind === "cache" || n.kind === "queue" || n.kind === "rateLimiter" || n.kind === "cdn") && !n.call.to) {
      const what = n.kind === "client" ? "where to send its requests" : n.kind === "cache" ? "where to look on a miss" : n.kind === "cdn" ? "where to fetch a file it has no copy of" : n.kind === "rateLimiter" ? "where to send the requests it lets through" : "who handles its messages";
      issues.push({ node: n.id, message: `${name(n)} needs a connection: ${what}.` });
    }
    if (n.kind === "loadBalancer" && !n.to.length) issues.push({ node: n.id, message: `${name(n)} needs at least one block to send to.` });
  }
  if (issues.length) return issues;
  // The engine's own checks: names, numbers in range, loops.
  return validateDesign(design, toScenario(cd, 1)).map((message) => ({ message }));
}

/** Blocks no request can reach from any Users block. They run, but sit idle. */
export function unreachable(design: Design): string[] {
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const walk = (id: string) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    const n = byId.get(id);
    if (n) targetsOf(n).forEach(walk);
  };
  design.nodes.filter((n) => n.kind === "client").forEach((n) => walk(n.id));
  return design.nodes.filter((n) => !seen.has(n.id)).map((n) => n.id);
}

/** What a request asks for: a read, a write, or to read a file. */
export type Op = "read" | "write" | "file";

/** Where a block sends a read, a write, or a request for a file. */
export function nextFor(design: Design, n: DesignNode, op: Op): string[] {
  return (n.kind === "service" ? callsFor(design, n, op === "write" ? "write" : "read", op === "file").map((c) => c.to) : targetsOf(n)).filter(Boolean);
}

/**
 * Whether every read (or write) at `from` gets to a block `is` accepts: a load
 * balancer must get there through every target, a server through any one call,
 * since it makes them all. With `answered`, the way there may not lead through
 * a queue: a queue answers before the work behind it is done.
 */
export function alwaysReaches(design: Design, from: string, op: Op, is: (id: string) => boolean, answered = false): boolean {
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const memo = new Map<string, boolean>();
  const go = (id: string): boolean => {
    if (is(id)) return true;
    const known = memo.get(id);
    if (known !== undefined) return known;
    memo.set(id, false);
    const n = byId.get(id);
    if (!n || (answered && n.kind === "queue")) return false;
    const next = nextFor(design, n, op).filter((t) => byId.has(t));
    const v = next.length > 0 && (n.kind === "loadBalancer" ? next.every(go) : next.some(go));
    memo.set(id, v);
    return v;
  };
  return go(from);
}

/** Said in challenges and problems alike, where every request must pass through an app server and a database only answers. */
export const skipsApp = (what: string) => `Some ${what} never pass through an app server, which is where your code runs. Send them to one first.`;
export const databaseCalls = (name: string) => `${name} is a database: it answers requests, but can't call other blocks. Let an app server make those calls.`;

/** Every block a read (or a write) from this one can pass through, itself included. */
export function pathOf(design: Design, from: string, op: Op): Set<string> {
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const walk = (id: string) => {
    const n = byId.get(id);
    if (!n || seen.has(id)) return;
    seen.add(id);
    nextFor(design, n, op).forEach(walk);
  };
  walk(from);
  return seen;
}

/**
 * Machines the design uses: every block that does work or holds data. Users,
 * load balancers and rate limiters are free, functions, CDNs, file storage, LLM APIs and vector
 * databases are run by someone else, and an auto-scaling group counts the fewest servers it keeps.
 */
export const machineCount = (design: Design): number => design.nodes.reduce((a, n) => a + (n.kind === "cache" || n.kind === "queue" ? 1 : n.kind === "service" && !n.serverless ? (n.scale?.min ?? 1) : 0), 0);

// ---------------------------------------------------------------------------
// Running it.

export function toScenario(cd: CanvasDesign, seed: number): Scenario {
  const faults: Scenario["faults"] = Object.entries(cd.faults)
    .filter(([id]) => cd.design.nodes.some((n) => n.id === id))
    .map(([node, kind]) => (kind === "crash" ? { node, kind, atMs: FAULT_FROM, untilMs: FAULT_UNTIL } : { node, kind, atMs: FAULT_FROM, untilMs: FAULT_UNTIL, factor: SLOW_DB_FACTOR }));
  return { durationMs: RUN_MS, seed, warmupMs: WARMUP_MS, bucketMs: 1000, faults };
}

// ---------------------------------------------------------------------------
// Layout: columns by how many hops a block is from the users, rows in order.

/** Leaves room between two columns to see a line, read its label and reach its remove button. */
export const COL_GAP = 300;
export const ROW_GAP = 120;

export function autoLayout(design: Design): Record<string, XY> {
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const depth = new Map<string, number>();
  // Longest path from any client, so every arrow points right. The design has no loops, so this ends.
  const visit = (id: string, d: number, stack: Set<string>) => {
    if (!id || stack.has(id) || (depth.get(id) ?? -1) >= d) return;
    depth.set(id, d);
    const n = byId.get(id);
    if (!n) return;
    stack.add(id);
    targetsOf(n).forEach((t) => visit(t, d + 1, stack));
    stack.delete(id);
  };
  design.nodes.filter((n) => n.kind === "client").forEach((n) => visit(n.id, 0, new Set()));
  const maxDepth = Math.max(0, ...depth.values());
  const columns = new Map<number, string[]>();
  for (const n of design.nodes) {
    const d = depth.get(n.id) ?? maxDepth + 1;
    columns.set(d, [...(columns.get(d) ?? []), n.id]);
  }
  const tallest = Math.max(1, ...[...columns.values()].map((c) => c.length));
  const out: Record<string, XY> = {};
  for (const [d, ids] of columns) {
    const top = ((tallest - ids.length) * ROW_GAP) / 2;
    ids.forEach((id, i) => (out[id] = { x: d * COL_GAP, y: top + i * ROW_GAP }));
  }
  return out;
}

/**
 * The free place nearest to `near` for a new block, so it never covers another.
 * `right` looks only at `near` and beyond, for a block that follows another.
 */
export function openSpot(positions: Record<string, XY>, near: XY, right = false): XY {
  const all = Object.values(positions);
  const free = (p: XY) => all.every((q) => Math.abs(q.x - p.x) >= COL_GAP - 40 || Math.abs(q.y - p.y) >= ROW_GAP - 20);
  const steps: XY[] = [];
  for (let c = right ? 0 : -4; c <= 4; c++) for (let r = -6; r <= 6; r++) steps.push({ x: c * COL_GAP, y: r * ROW_GAP });
  steps.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y) || b.y - a.y);
  const base = { x: Math.round(near.x / 20) * 20, y: Math.round(near.y / 20) * 20 };
  const hit = steps.map((d) => ({ x: base.x + d.x, y: base.y + d.y })).find(free);
  // More blocks than places to look: right of everything is always free.
  return hit ?? { x: Math.max(...all.map((p) => p.x)) + COL_GAP, y: base.y };
}

/**
 * v1's default guided design with three app servers, as a starting canvas.
 * v1's default has one app server for 200 requests a second, which is exactly
 * its limit, so it failed almost every request: a confusing first run for a
 * sandbox that has no challenge to explain it. Each server also holds a worker
 * while it waits on the database, so two would still run near 80%; three run
 * at about half busy, and the learner starts from a design that works.
 */
export function starterCanvas(): CanvasDesign {
  const design = mergeReadWrite(toDesign({ ...DEFAULT_CONFIG, app: { ...DEFAULT_CONFIG.app, servers: 3 } }));
  return { design, positions: autoLayout(design), faults: {} };
}

/**
 * A support chatbot: the app searches the shop's documents, then asks an LLM
 * three times for each chat. Its traffic jumps past what the LLM's limit
 * allows, so the first run shows the LLM, not the servers, as the bottleneck.
 */
export function chatbotStarter(): CanvasDesign {
  const design: Design = {
    nodes: [
      { id: "users1", label: "Users", kind: "client", rps: 2, steps: jumpSteps(2, 4), writeShare: 0, keys: KEYS, call: { to: "appServer1" } },
      { id: "appServer1", label: "Chat app", kind: "service", workers: DEFAULT_CONFIG.app.workers, service: { kind: "exp", meanMs: DEFAULT_CONFIG.app.ms }, calls: [{ to: "vectorDb1" }, { to: "llm1" }], llmCalls: 3 },
      { id: "vectorDb1", label: "Document search", kind: "vectorDb", gb: 2, passages: 3 },
      { id: "llm1", label: "LLM API", kind: "llm", model: "large", requestsPerMin: 1000, outputPerMin: 200_000, promptTokens: 600, answerTokens: 300, call: { to: "" } },
    ],
  };
  return { design, positions: autoLayout(design), faults: {} };
}

/**
 * A photo sharing app: photos and pages share one app server, and each page
 * also asks another service what to suggest. When photos jump, passing them
 * along uses up the server; when Suggestions slows down, waiting for it does.
 */
export function photoStarter(): CanvasDesign {
  const design: Design = {
    nodes: [
      { id: "users1", label: "Photo views", kind: "client", files: true, rps: 30, steps: [{ atMs: JUMP_FROM, rps: 120 }, { atMs: JUMP_UNTIL, rps: 30 }], writeShare: 0, keys: KEYS, call: { to: "appServer1", timeoutMs: 2000 } },
      { id: "users2", label: "Page loads", kind: "client", rps: 20, writeShare: 0, keys: KEYS, call: { to: "appServer1", timeoutMs: 2000 } },
      { id: "appServer1", label: "App server", kind: "service", workers: 8, service: { kind: "exp", meanMs: 20 }, calls: [{ to: "fileStore1" }, { to: "database1" }, { to: "appServer2", timeoutMs: 500 }] },
      { id: "fileStore1", label: "File storage", kind: "fileStore", gb: 500, fileKb: 200 },
      { id: "database1", label: "Database", kind: "service", workers: 16, service: { kind: "exp", meanMs: 10 }, calls: [] },
      { id: "appServer2", label: "Suggestions", kind: "service", workers: 4, service: { kind: "exp", meanMs: 120 }, calls: [] },
    ],
  };
  return { design, positions: autoLayout(design), faults: { appServer2: "slow" } };
}

/**
 * v1 sends reads and writes as two calls, which on a canvas draws two arrows on
 * top of each other when both go to the same block. A read-only call plus a
 * write-only call to one target is the same as one call for everything (each
 * request makes exactly one of them), so fold such pairs into one.
 */
export function mergeReadWrite(design: Design): Design {
  const sameApartFromOn = (a: CallSpec, b: CallSpec) => JSON.stringify({ ...a, on: undefined }) === JSON.stringify({ ...b, on: undefined });
  return {
    nodes: design.nodes.map((n) => {
      if (n.kind !== "service" || !n.calls) return n;
      const calls: CallSpec[] = [];
      const used = new Set<number>();
      n.calls.forEach((c, i) => {
        if (used.has(i)) return;
        const pair = c.on === "read" || c.on === "write" ? n.calls!.findIndex((o, j) => j > i && !used.has(j) && o.on === (c.on === "read" ? "write" : "read") && o.to === c.to && sameApartFromOn(o, c)) : -1;
        if (pair >= 0) {
          used.add(pair);
          const { on: _on, ...rest } = c;
          calls.push(rest);
        } else calls.push(c);
      });
      return { ...n, calls };
    }),
  };
}

export const emptyCanvas = (): CanvasDesign => ({ design: { nodes: [] }, positions: {}, faults: {} });
