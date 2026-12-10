// Latency percentiles without keeping every sample: a log-bucket histogram,
// the same idea as DDSketch. Bucket i holds values in (γ^(i-1), γ^i], so any
// percentile it reports is within `relError` of the true value. That matters
// for p99: sorting a run's worth of samples costs memory and time, and
// rank-based sketches can be badly off on long tails.

const MIN_MS = 1e-3;
const MAX_MS = 1e8;

export class LogHistogram {
  readonly counts: Uint32Array;
  count = 0;
  sum = 0;
  min = Infinity;
  max = 0;
  private readonly logGamma: number;
  private readonly offset: number;

  constructor(readonly relError = 0.01) {
    const gamma = (1 + relError) / (1 - relError);
    this.logGamma = Math.log(gamma);
    this.offset = Math.ceil(Math.log(MIN_MS) / this.logGamma);
    this.counts = new Uint32Array(Math.ceil(Math.log(MAX_MS) / this.logGamma) - this.offset + 2);
  }

  add(ms: number): void {
    const v = Math.min(Math.max(ms, MIN_MS), MAX_MS);
    this.counts[Math.ceil(Math.log(v) / this.logGamma) - this.offset]++;
    this.count++;
    this.sum += ms;
    if (ms < this.min) this.min = ms;
    if (ms > this.max) this.max = ms;
  }

  get mean(): number {
    return this.count ? this.sum / this.count : 0;
  }

  /** The value below which `q` (0..1) of the samples fall, within `relError`. 0 when empty. */
  quantile(q: number): number {
    if (!this.count) return 0;
    const rank = Math.max(1, Math.ceil(q * this.count));
    let seen = 0;
    for (let i = 0; i < this.counts.length; i++) {
      seen += this.counts[i];
      if (seen >= rank) {
        // The bucket's midpoint in relative terms: 2γ^k / (γ + 1).
        const upper = Math.exp((i + this.offset) * this.logGamma);
        const mid = (2 * upper) / (Math.exp(this.logGamma) + 1);
        return Math.min(Math.max(mid, this.min), this.max);
      }
    }
    return this.max;
  }

  merge(other: LogHistogram): void {
    for (let i = 0; i < this.counts.length; i++) this.counts[i] += other.counts[i];
    this.count += other.count;
    this.sum += other.sum;
    this.min = Math.min(this.min, other.min);
    this.max = Math.max(this.max, other.max);
  }
}
