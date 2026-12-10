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
      e.run();
    }
    if (untilMs !== Infinity) this.now = Math.max(this.now, untilMs);
  }

  get pending(): number {
    return this.heap.length;
  }

  private less(a: SimEvent, b: SimEvent) {
    return a.time < b.time || (a.time === b.time && a.seq < b.seq);
  }

  private push(e: SimEvent) {
    const h = this.heap;
    h.push(e);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(h[i], h[p])) break;
      [h[i], h[p]] = [h[p], h[i]];
      i = p;
    }
  }

  private pop(): SimEvent {
    const h = this.heap;
    const top = h[0];
    const last = h.pop()!;
    if (h.length) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && this.less(h[l], h[m])) m = l;
        if (r < h.length && this.less(h[r], h[m])) m = r;
        if (m === i) break;
        [h[i], h[m]] = [h[m], h[i]];
        i = m;
      }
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
