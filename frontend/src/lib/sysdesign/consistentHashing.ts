// The Consistent Hashing page's model: a hash ring with virtual nodes, the
// "hash mod N" placement it replaces, replica lists, and the at-scale numbers
// (how evenly keys spread, how many move when a server joins, and where a
// popular key's traffic lands). Everything is deterministic: the same names
// always land on the same spots, so the page and its tests agree.

import type { BaseStep } from "../algorithms/types";
import { Zipf } from "./sim";

/** Positions run from 0 to 2^32 - 1, then wrap around. */
export const RING_SIZE = 2 ** 32;

/**
 * A 32-bit hash of an ASCII string: FNV-1a, then MurmurHash3's finaliser so
 * similar names ("A#1", "A#2") land far apart. The Python guide uses the same.
 */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Where virtual node `v` of a server sits: the hash of "name#v". */
export const tokenName = (node: string, v: number) => `${node}#${v}`;

export interface Token {
  pos: number;
  node: string;
  /** Which virtual node of its server this is. */
  v: number;
}

/** A hash ring: every server placed at `vnodes` spots, kept sorted by position. */
export class Ring {
  readonly tokens: Token[];

  constructor(
    readonly nodes: readonly string[],
    readonly vnodes = 1,
  ) {
    this.tokens = nodes.flatMap((node) => Array.from({ length: vnodes }, (_, v) => ({ pos: hash32(tokenName(node, v)), node, v })));
    this.tokens.sort((a, b) => a.pos - b.pos || (a.node < b.node ? -1 : 1));
  }

  /** Index of the first token at or after `h`, wrapping to 0 past the top. Binary search: O(log tokens). */
  tokenIndex(h: number): number {
    let lo = 0;
    let hi = this.tokens.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.tokens[mid].pos < h) lo = mid + 1;
      else hi = mid;
    }
    return lo === this.tokens.length ? 0 : lo;
  }

  /** The server for a key's hash: walk clockwise to the first token. */
  owner(h: number): string {
    return this.tokens[this.tokenIndex(h)].node;
  }

  /** The first `r` different servers clockwise from `h`: where the copies go. */
  owners(h: number, r: number): string[] {
    const out: string[] = [];
    const start = this.tokenIndex(h);
    for (let i = 0; i < this.tokens.length && out.length < Math.min(r, this.nodes.length); i++) {
      const node = this.tokens[(start + i) % this.tokens.length].node;
      if (!out.includes(node)) out.push(node);
    }
    return out;
  }

  /** Share of the ring each server owns: a token owns the arc from the token before it up to itself. */
  shares(): Record<string, number> {
    const out: Record<string, number> = Object.fromEntries(this.nodes.map((n) => [n, 0]));
    const t = this.tokens;
    t.forEach((tok, i) => {
      const prev = i ? t[i - 1].pos : t[t.length - 1].pos - RING_SIZE;
      out[tok.node] += (tok.pos - prev) / RING_SIZE;
    });
    return out;
  }
}

/** The naive way: server number hash mod N. */
export const modOwner = (h: number, nodes: readonly string[]) => nodes[h % nodes.length];

/** Server names in the order they join. */
export const NODE_POOL = ["A", "B", "C", "D", "E", "F"] as const;

/** Angle on the drawn ring, 0 at the top and clockwise, in radians. */
export const angleOf = (pos: number) => (pos / RING_SIZE) * 2 * Math.PI;

// ---------------------------------------------------------------------------
// The keys on the interactive ring.

export const RING_KEYS = Array.from({ length: 36 }, (_, i) => `user:${i + 1}`);

export interface Placement {
  key: string;
  h: number;
  owner: string;
}

export const place = (ring: Ring, keys: readonly string[] = RING_KEYS): Placement[] => keys.map((key) => ({ key, h: hash32(key), owner: ring.owner(hash32(key)) }));

/** Keys whose server differs between two placements. */
export function movedKeys(before: readonly Placement[], after: readonly Placement[]): Set<string> {
  return new Set(after.filter((p, i) => p.owner !== before[i].owner).map((p) => p.key));
}

/** How many keys move when the server list changes, on the ring and with hash mod N. */
export function compareMoves(before: readonly string[], after: readonly string[], vnodes: number, keys: readonly string[] = RING_KEYS) {
  const a = new Ring(before, vnodes);
  const b = new Ring(after, vnodes);
  let ring = 0;
  let mod = 0;
  for (const key of keys) {
    const h = hash32(key);
    if (a.owner(h) !== b.owner(h)) ring++;
    if (modOwner(h, before) !== modOwner(h, after)) mod++;
  }
  return { ring, mod, total: keys.length };
}

// ---------------------------------------------------------------------------
// At scale: 10,000 keys.

export const SCALE_KEYS = 10_000;
/** Zipf exponent for "a few keys are hot", as on the Caching page. */
export const SKEW = 1;
const scaleHashes = Array.from({ length: SCALE_KEYS }, (_, i) => hash32(`key:${i}`));
const zipf = new Zipf(SCALE_KEYS, SKEW);

/** Share of all requests that goes to the single most popular key. */
export const hottestKeyShare = () => zipf.p(0);

export interface ScaleResult {
  nodes: string[];
  /** Share of keys on each server. */
  keyShare: number[];
  /** Share of requests on each server when key i is requested with Zipf popularity (key:0 most popular). */
  trafficShare: number[];
  /** The server holding the most popular key. */
  hotNode: number;
  /** Busiest server's keys over the fair share 1/N. */
  maxOverMean: number;
  /** Quietest server's keys over the fair share. */
  minOverMean: number;
  /** Adding one more server: share of keys that move, on the ring and with mod N. */
  movedRing: number;
  movedMod: number;
}

export const scaleNodes = (n: number) => Array.from({ length: n }, (_, i) => `server-${i + 1}`);

export function atScale(n: number, vnodes: number): ScaleResult {
  const nodes = scaleNodes(n);
  const ring = new Ring(nodes, vnodes);
  const grown = new Ring(scaleNodes(n + 1), vnodes);
  const index = new Map(nodes.map((name, i) => [name, i]));
  const keys = new Array(n).fill(0);
  const traffic = new Array(n).fill(0);
  let movedRing = 0;
  let movedMod = 0;
  scaleHashes.forEach((h, k) => {
    const owner = ring.owner(h);
    const i = index.get(owner)!;
    keys[i]++;
    traffic[i] += zipf.p(k);
    if (grown.owner(h) !== owner) movedRing++;
    if (h % n !== h % (n + 1)) movedMod++;
  });
  const keyShare = keys.map((c) => c / SCALE_KEYS);
  return {
    nodes,
    keyShare,
    trafficShare: traffic,
    hotNode: index.get(ring.owner(scaleHashes[0]))!,
    maxOverMean: Math.max(...keyShare) * n,
    minOverMean: Math.min(...keyShare) * n,
    movedRing: movedRing / SCALE_KEYS,
    movedMod: movedMod / SCALE_KEYS,
  };
}

/** Relative standard deviation of one server's share with N servers × V virtual nodes at random spots: sqrt((N-1)/(NV+1)). */
export const predictedSpread = (n: number, vnodes: number) => Math.sqrt((n - 1) / (n * vnodes + 1));

/** Harmonic number H_n: with one spot per server, the biggest arc is about H_n / N of the ring on average. */
export const harmonic = (n: number) => Array.from({ length: n }, (_, i) => 1 / (i + 1)).reduce((a, b) => a + b, 0);

/** Measured over many rings with different server names: mean largest share × N, and the relative spread of shares. */
export function ringStats(n: number, vnodes: number, rings = 200) {
  let maxSum = 0;
  let sq = 0;
  for (let r = 0; r < rings; r++) {
    const shares = Object.values(new Ring(Array.from({ length: n }, (_, i) => `r${r}-n${i}`), vnodes).shares());
    maxSum += Math.max(...shares) * n;
    for (const s of shares) sq += (s * n - 1) ** 2;
  }
  return { maxOverMean: maxSum / rings, spread: Math.sqrt(sq / (rings * n)) };
}

// ---------------------------------------------------------------------------
// The walkthrough: four servers, twelve keys, then server E joins.

export const WALK_NODES = ["A", "B", "C", "D"] as const;
export const WALK_NEW = "E";
export const WALK_KEYS = ["alice", "carol", "dev", "erin", "mallory", "neha", "oscar", "priya", "rahul", "rohan", "trent", "walter"] as const;

export type WalkPhase = "start" | "place" | "stay" | "move" | "done";

export interface ChWalkStep extends BaseStep {
  phase: WalkPhase;
  /** Servers on the ring at this step. */
  nodes: string[];
  /** The key being looked at, by index into the clockwise order. */
  key?: string;
  /** Where each key lives now. */
  owners: Record<string, string>;
  /** Keys checked so far. */
  checked: string[];
  moved: string[];
  /** Keys that hash mod N would move for the same change. */
  modMoved: number;
}

/** Keys in clockwise order from the top of the ring, as the walk visits them. */
export const walkOrder = () => [...WALK_KEYS].sort((a, b) => hash32(a) - hash32(b));

export function buildChWalk(): ChWalkStep[] {
  const before = new Ring(WALK_NODES);
  const after = new Ring([...WALK_NODES, WALK_NEW]);
  const keys = walkOrder();
  const owners: Record<string, string> = Object.fromEntries(keys.map((k) => [k, before.owner(hash32(k))]));
  const modMoved = keys.filter((k) => modOwner(hash32(k), WALK_NODES) !== modOwner(hash32(k), [...WALK_NODES, WALK_NEW])).length;
  const checked: string[] = [];
  const moved: string[] = [];
  const base = { modMoved };
  const steps: ChWalkStep[] = [
    {
      ...base,
      phase: "start",
      nodes: [...WALK_NODES],
      owners: { ...owners },
      checked: [],
      moved: [],
      explanation: `${WALK_NODES.length} servers and ${keys.length} keys on the ring. Each key belongs to the first server clockwise from it.`,
    },
    {
      ...base,
      phase: "place",
      nodes: [...WALK_NODES, WALK_NEW],
      owners: { ...owners },
      checked: [],
      moved: [],
      explanation: `Server ${WALK_NEW} joins. Its name hashes to a spot between ${prevNode(after, WALK_NEW)} and ${nextNode(after, WALK_NEW)}. Now check every key: does its first server clockwise change?`,
    },
  ];
  for (const key of keys) {
    const was = owners[key];
    const now = after.owner(hash32(key));
    checked.push(key);
    if (now !== was) {
      owners[key] = now;
      moved.push(key);
    }
    steps.push({
      ...base,
      phase: now !== was ? "move" : "stay",
      nodes: [...WALK_NODES, WALK_NEW],
      key,
      owners: { ...owners },
      checked: [...checked],
      moved: [...moved],
      explanation:
        now !== was
          ? `“${key}” sits just before ${WALK_NEW}, so ${WALK_NEW} is now its first server clockwise. It moves from ${was} to ${now}.`
          : `“${key}” still reaches ${was} first. It stays.`,
    });
  }
  steps.push({
    ...base,
    phase: "done",
    nodes: [...WALK_NODES, WALK_NEW],
    owners: { ...owners },
    checked: [...checked],
    moved: [...moved],
    done: true,
    explanation: `${moved.length} of ${keys.length} keys moved, all of them to ${WALK_NEW}. With hash mod N, going from ${WALK_NODES.length} to ${WALK_NODES.length + 1} servers would have moved ${modMoved}.`,
  });
  return steps;
}

/** The server whose token comes just before / after a server's first token. */
function prevNode(ring: Ring, node: string) {
  const i = ring.tokens.findIndex((t) => t.node === node);
  return ring.tokens[(i - 1 + ring.tokens.length) % ring.tokens.length].node;
}
function nextNode(ring: Ring, node: string) {
  const i = ring.tokens.findIndex((t) => t.node === node);
  return ring.tokens[(i + 1) % ring.tokens.length].node;
}
