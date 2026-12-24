// Queueing formulas, for two jobs: an instant estimate of a design before it
// runs (how busy each component will be, and which one gives out first), and
// exact answers the simulator's tests are checked against.

import { Zipf } from "../sim";
import { targetsOf, type CallSpec, type Design, type DesignNode, type Dist } from "./types";

/**
 * Erlang C: the chance a request has to wait in an M/M/c queue with `c`
 * workers and offered load `a` = λ × mean service time (in workers' worth).
 */
export function erlangC(c: number, a: number): number {
  if (a >= c) return 1;
  // Sum a^k/k! for k < c, building each term from the last to stay stable.
  let term = 1;
  let sum = 1;
  for (let k = 1; k < c; k++) {
    term *= a / k;
    sum += term;
  }
  const last = ((term * a) / c) * (c / (c - a));
  return last / (sum + last);
}

/** Mean time in an M/M/c system (wait + service), in ms. Infinity when overloaded. */
export function mmcMeanResponse(c: number, lambdaPerMs: number, serviceMs: number): number {
  const a = lambdaPerMs * serviceMs;
  if (a >= c) return Infinity;
  if (serviceMs === 0) return 0;
  return erlangC(c, a) / (c / serviceMs - lambdaPerMs) + serviceMs;
}

/** Squared coefficient of variation of a service-time distribution. */
export function scv(d: Dist): number {
  return d.kind === "exp" ? 1 : d.kind === "fixed" ? 0 : d.cv * d.cv;
}

export interface NodeEstimate {
  id: string;
  /** Requests per second arriving (first attempts only: retries are not counted). */
  rps: number;
  /** Share of capacity in use; above 1 the queue grows without limit. Null where there is no fixed capacity. */
  utilisation: number | null;
  /** Mean time to answer, in ms. Infinity when overloaded. */
  meanMs: number;
  /** Caches: expected share of reads that hit. */
  hitRate?: number;
}

export interface Estimate {
  nodes: Record<string, NodeEstimate>;
  /** The busiest component with a fixed capacity, if any. */
  bottleneck: string | null;
  /** Mean end-to-end time per client, in ms. */
  clients: Record<string, number>;
  /** False if some component gets more than it can handle. */
  stable: boolean;
}

/**
 * Solve the traffic equations: push each client's reads and writes through
 * the design, then work out each component's response time from the bottom
 * up. Assumptions, stated: Poisson traffic, no retries, no failures, steady
 * state, caches at their long-run hit rate (the best case: the most popular
 * keys all cached), and a server holding its worker for its own work plus
 * its calls' response times.
 */
export function estimate(design: Design, hopMs = 0.5): Estimate {
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const reads = new Map<string, number>();
  const writes = new Map<string, number>();
  for (const n of design.nodes) {
    reads.set(n.id, 0);
    writes.set(n.id, 0);
  }
  // Key popularity reaching caches: use the first client with keys.
  const keyed = design.nodes.find((n) => n.kind === "client" && n.keys);
  const zipf = keyed && keyed.kind === "client" && keyed.keys ? new Zipf(keyed.keys.count, keyed.keys.skew) : null;
  const hitRate = (capacity: number) => (zipf ? zipf.topShare(Math.min(capacity, zipf.n)) : 0);

  // Topological order: every component after everything that calls it.
  const order: DesignNode[] = [];
  const seen = new Set<string>();
  const visit = (n: DesignNode) => {
    if (seen.has(n.id)) return;
    seen.add(n.id);
    for (const t of targetsOf(n)) visit(byId.get(t)!);
    order.unshift(n);
  };
  for (const n of design.nodes) visit(n);

  const add = (id: string, r: number, w: number) => {
    reads.set(id, reads.get(id)! + r);
    writes.set(id, writes.get(id)! + w);
  };
  const forward = (spec: CallSpec, r: number, w: number) => {
    const on = spec.on ?? "all";
    add(spec.to, on === "write" ? 0 : r, on === "read" ? 0 : w);
  };
  for (const n of order) {
    const r = reads.get(n.id)!;
    const w = writes.get(n.id)!;
    switch (n.kind) {
      case "client": {
        const ws = n.writeShare ?? 0;
        forward(n.call, n.rps * (1 - ws), n.rps * ws);
        break;
      }
      case "loadBalancer":
        for (const t of n.to) add(t, r / n.to.length, w / n.to.length);
        break;
      case "service":
        for (const c of n.calls ?? []) forward(c, r, w);
        break;
      case "cache":
        forward(n.call, r * (1 - hitRate(n.capacity)), w);
        break;
      case "queue":
        forward(n.call, r, w);
        break;
      case "rateLimiter": {
        const pass = r + w > n.rps ? n.rps / (r + w) : 1;
        forward(n.call, r * pass, w * pass);
        break;
      }
    }
  }

  // Response times, callees first.
  const nodes: Record<string, NodeEstimate> = {};
  const respond = (spec: CallSpec) => nodes[spec.to].meanMs + 2 * hopMs;
  for (const n of [...order].reverse()) {
    const r = reads.get(n.id)!;
    const w = writes.get(n.id)!;
    const rps = r + w;
    const lambda = rps / 1000;
    switch (n.kind) {
      case "client":
        nodes[n.id] = { id: n.id, rps: n.rps, utilisation: null, meanMs: respond(n.call) };
        break;
      case "loadBalancer": {
        const mean = n.to.reduce((acc, t) => acc + nodes[t].meanMs, 0) / n.to.length + 2 * hopMs;
        nodes[n.id] = { id: n.id, rps, utilisation: null, meanMs: mean };
        break;
      }
      case "service": {
        const share = (c: CallSpec) => (rps ? ((c.on === "write" ? 0 : r) + (c.on === "read" ? 0 : w)) / rps : 0);
        const calls = (n.calls ?? []).map((c) => respond(c) * (c.on && c.on !== "all" ? share(c) : 1));
        const downstream = n.parallel ? Math.max(0, ...calls) : calls.reduce((a, b) => a + b, 0);
        const hold = n.service.meanMs + downstream;
        const workers = n.workers * (n.scale?.max ?? 1);
        const util = (lambda * hold) / workers;
        let mean = Infinity;
        if (util < 1) {
          // M/M/c wait, scaled by (1 + cs²)/2 for less or more variable work (Kingman / Allen-Cunneen).
          const wait = mmcMeanResponse(workers, lambda, hold) - hold;
          mean = wait * ((1 + scv(n.service)) / 2) + hold;
        }
        nodes[n.id] = { id: n.id, rps, utilisation: util, meanMs: mean };
        break;
      }
      case "cache": {
        const h = hitRate(n.capacity);
        const missShare = rps ? (r * (1 - h) + w) / rps : 0;
        nodes[n.id] = { id: n.id, rps, utilisation: null, meanMs: n.hitMs * (rps ? (r * h) / rps : 0) + missShare * (n.hitMs + respond(n.call)), hitRate: h };
        break;
      }
      case "rateLimiter":
        nodes[n.id] = { id: n.id, rps, utilisation: null, meanMs: respond(n.call) };
        break;
      case "queue": {
        // Consumers work through messages; the sender only waits to enqueue.
        const util = (lambda * respond(n.call)) / n.consumers;
        nodes[n.id] = { id: n.id, rps, utilisation: util, meanMs: n.enqueueMs ?? 1 };
        break;
      }
    }
  }

  let bottleneck: string | null = null;
  let worst = -1;
  for (const e of Object.values(nodes))
    if (e.utilisation !== null && e.utilisation > worst) {
      worst = e.utilisation;
      bottleneck = e.id;
    }
  const clients: Record<string, number> = {};
  for (const n of design.nodes) if (n.kind === "client") clients[n.id] = nodes[n.id].meanMs;
  return { nodes, bottleneck, clients, stable: worst < 1 };
}
