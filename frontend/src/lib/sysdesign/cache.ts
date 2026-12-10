// A fixed-size cache with a choice of eviction policy and an optional
// time-to-live. Small and readable rather than fast: LRU uses a Map's
// insertion order (re-insert on every hit), LFU scans for the least used
// entry. Real caches do both in O(1); see the LRU Cache problem for how.

export type Policy = "lru" | "lfu" | "fifo";

export const POLICY_LABEL: Record<Policy, string> = {
  lru: "LRU",
  lfu: "LFU",
  fifo: "FIFO",
};

export interface Entry<V> {
  value: V;
  /** How many times it was read while cached (for LFU). */
  freq: number;
  /** Last time it was read or written. */
  lastUsed: number;
  /** When it expires, or Infinity. */
  expires: number;
  /** Order of insertion, for tie-breaks. */
  order: number;
}

export interface GetResult<V> {
  hit: boolean;
  value?: V;
  /** The key was there but had expired (it is removed). */
  expired: boolean;
}

export class Cache<K, V = true> {
  private readonly map = new Map<K, Entry<V>>();
  private counter = 0;

  constructor(
    readonly capacity: number,
    readonly policy: Policy,
    /** Time-to-live in ms. Infinity = never expires. */
    readonly ttl = Infinity,
  ) {}

  get size(): number {
    return this.map.size;
  }

  has(key: K): boolean {
    return this.map.has(key);
  }

  get(key: K, now = 0): GetResult<V> {
    const e = this.map.get(key);
    if (!e) return { hit: false, expired: false };
    if (now >= e.expires) {
      this.map.delete(key);
      return { hit: false, expired: true };
    }
    e.freq++;
    e.lastUsed = now;
    if (this.policy === "lru") {
      // Move to the most-recently-used end.
      this.map.delete(key);
      this.map.set(key, e);
    }
    return { hit: true, value: e.value, expired: false };
  }

  /** Insert or update. Returns the key evicted to make room, if any. */
  set(key: K, value: V, now = 0): K | undefined {
    if (this.capacity <= 0) return undefined;
    const old = this.map.get(key);
    if (old) {
      old.value = value;
      old.lastUsed = now;
      old.expires = now + this.ttl;
      if (this.policy === "lru") {
        this.map.delete(key);
        this.map.set(key, old);
      }
      return undefined;
    }
    let evicted: K | undefined;
    if (this.map.size >= this.capacity) {
      evicted = this.victim();
      this.map.delete(evicted);
    }
    this.map.set(key, { value, freq: 0, lastUsed: now, expires: now + this.ttl, order: this.counter++ });
    return evicted;
  }

  delete(key: K): boolean {
    return this.map.delete(key);
  }

  /** The key the policy would evict next. */
  victim(): K {
    if (this.policy !== "lfu") return this.map.keys().next().value as K;
    let best: K | undefined;
    let be: Entry<V> | undefined;
    for (const [k, e] of this.map) {
      if (!be || e.freq < be.freq || (e.freq === be.freq && e.lastUsed < be.lastUsed) || (e.freq === be.freq && e.lastUsed === be.lastUsed && e.order < be.order)) {
        best = k;
        be = e;
      }
    }
    return best as K;
  }

  /** Entries in eviction order: the next victim first. */
  entries(): [K, Entry<V>][] {
    const all = [...this.map.entries()];
    if (this.policy !== "lfu") return all;
    return all.sort(([, a], [, b]) => a.freq - b.freq || a.lastUsed - b.lastUsed || a.order - b.order);
  }
}
