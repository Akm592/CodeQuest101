// The shared request simulator for the System Design pages.
//
// A small discrete-event simulation: events sit in a priority queue ordered by
// time, and running the simulation pops them in order. Servers have a fixed
// number of workers; a request that finds them all busy waits in a FIFO queue.
// Everything is seeded, so a page shows the same run every time and the tests
// can check the exact numbers it shows.

import { seededRng, type Rng } from "../ml/random";

export type { Rng };
export { seededRng };

interface SimEvent {
  time: number;
  seq: number;
  run: () => void;
}

/** Event loop. Times are in milliseconds. */
export class Sim {
  now = 0;
  /** Events run so far. */
  processed = 0;
  private heap: SimEvent[] = [];
  private seq = 0;

  /** Run `fn` after `delayMs`. Events at the same time run in the order they were scheduled. */
  schedule(delayMs: number, fn: () => void): void {
    this.push({ time: this.now + Math.max(0, delayMs), seq: this.seq++, run: fn });
  }

  /** Process events until the clock would pass `untilMs` (or nothing is left). */
  run(untilMs = Infinity): void {
    while (this.heap.length && this.heap[0].time <= untilMs) {
      const e = this.pop();
      this.now = e.time;
      this.processed++;
      e.run();
    }
    if (untilMs !== Infinity) this.now = Math.max(this.now, untilMs);
  }

  get pending(): number {
    return this.heap.length;
  }

  private push(e: SimEvent) {
    // Sift up by moving parents down into the hole, then drop `e` in.
    const h = this.heap;
    let i = h.length;
    h.push(e);
    while (i > 0) {
      const p = (i - 1) >> 1;
      const q = h[p];
      if (q.time < e.time || (q.time === e.time && q.seq < e.seq)) break;
      h[i] = q;
      i = p;
    }
    h[i] = e;
  }

  private pop(): SimEvent {
    const h = this.heap;
    const top = h[0];
    const last = h.pop()!;
    const n = h.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        const r = c + 1;
        if (r < n && (h[r].time < h[c].time || (h[r].time === h[c].time && h[r].seq < h[c].seq))) c = r;
        const m = h[c];
        if (last.time < m.time || (last.time === m.time && last.seq < m.seq)) break;
        h[i] = m;
        i = c;
      }
      h[i] = last;
    }
    return top;
  }
}

/**
 * A server with `workers` parallel slots and an unbounded FIFO queue. Each job
 * takes `serviceMs()` once it starts; `done` is called when it finishes.
 */
export class Server {
  busy = 0;
  readonly queue: { done: () => void; service: number }[] = [];
  /** Total worker-milliseconds spent busy, for utilisation. */
  busyMs = 0;
  completed = 0;

  constructor(
    private readonly sim: Sim,
    readonly workers: number,
    private readonly serviceMs: () => number,
  ) {}

  submit(done: () => void): void {
    const service = this.serviceMs();
    if (this.busy < this.workers) this.start(service, done);
    else this.queue.push({ done, service });
  }

  get queued(): number {
    return this.queue.length;
  }

  private start(service: number, done: () => void) {
    this.busy++;
    this.busyMs += service;
    this.sim.schedule(service, () => {
      this.busy--;
      this.completed++;
      const next = this.queue.shift();
      if (next) this.start(next.service, next.done);
      done();
    });
  }
}

/** Exponentially distributed sample with the given mean: the usual model for service and gap times. */
export function exponential(rng: Rng, mean: number): number {
  return -Math.log(1 - rng()) * mean;
}

/**
 * Zipf popularity over `n` keys: key k (0-based) is requested with weight
 * 1 / (k + 1)^s. s = 0 is uniform; around 1 is typical of real web traffic,
 * where a few keys get most of the requests.
 */
export class Zipf {
  private readonly cdf: number[];

  constructor(
    readonly n: number,
    readonly s: number,
  ) {
    const w = Array.from({ length: n }, (_, k) => 1 / Math.pow(k + 1, s));
    const total = w.reduce((a, b) => a + b, 0);
    let acc = 0;
    this.cdf = w.map((x) => (acc += x / total));
    this.cdf[n - 1] = 1;
  }

  /** Probability of the key with popularity rank k. */
  p(k: number): number {
    return this.cdf[k] - (k ? this.cdf[k - 1] : 0);
  }

  /** Share of all requests that go to the top `k` keys. */
  topShare(k: number): number {
    return k <= 0 ? 0 : this.cdf[Math.min(k, this.n) - 1];
  }

  /** A popularity rank, by binary search on the cumulative distribution. */
  sample(rng: Rng): number {
    const u = rng();
    let lo = 0;
    let hi = this.n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cdf[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
}

/** The value below which `q` (0..1) of the sorted numbers fall. */
export function percentile(sorted: readonly number[], q: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[i];
}
