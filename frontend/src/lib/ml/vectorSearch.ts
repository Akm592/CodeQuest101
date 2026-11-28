// Approximate nearest-neighbour (ANN) search for the Vector Search page:
// brute force, NSW and HNSW graphs, IVF (k-means cells), product
// quantisation and random-hyperplane LSH. A 2-D set for the pictures and a
// 32-D benchmark that measures recall against the cost in distance checks.
//
// Distances are squared Euclidean: same ranking as Euclidean, cheaper.

import type { BaseStep } from "../algorithms/types";
import { gaussian, seededRng } from "./random";

export type Vec = number[];

export function dist2(a: readonly number[], b: readonly number[]) {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return s;
}

export interface Hit {
  id: number;
  d: number;
}

/** A search's answer and what it cost: how many vectors it measured. */
export interface SearchResult {
  hits: Hit[];
  comparisons: number;
}

/** The exact answer: measure every vector and keep the k smallest. */
export function bruteForce(q: readonly number[], X: readonly Vec[], k: number): SearchResult {
  const hits = X.map((x, id) => ({ id, d: dist2(q, x) }))
    .sort((a, b) => a.d - b.d || a.id - b.id)
    .slice(0, k);
  return { hits, comparisons: X.length };
}

export const recallOf = (found: readonly Hit[], exact: readonly Hit[]) => {
  const truth = new Set(exact.map((h) => h.id));
  return found.filter((h) => truth.has(h.id)).length / exact.length;
};

// ---------------------------------------------------------------------------
// Data

/** Points in a few loose clusters: real embeddings are lumpy, not uniform. */
export function clustered(seed: number, n: number, dims: number, clusters: number, spread: number, scale = 1, offset = 0): Vec[] {
  const rng = seededRng(seed);
  const centres = Array.from({ length: clusters }, () => Array.from({ length: dims }, () => offset + scale * (rng() * 2 - 1)));
  return Array.from({ length: n }, () => {
    const c = centres[Math.floor(rng() * clusters)];
    return c.map((v) => +(v + spread * gaussian(rng)).toFixed(3));
  });
}

/** The 2-D set the pictures use, inside [0, 10]². */
export const PLANE = clustered(17, 120, 2, 7, 0.75, 3.6, 5).map((p) => p.map((v) => Math.min(9.8, Math.max(0.2, v))));
export const PLANE_BOUND = 10;

// ---------------------------------------------------------------------------
// Graph search, shared by NSW and HNSW.

/** A neighbour list per node, for one layer. Nodes not on the layer have no entry. */
export type Layer = Map<number, number[]>;

export interface GraphEvent {
  kind: "enter" | "move" | "stay" | "descend" | "expand";
  layer: number;
  node: number;
  /** Nodes measured so far in the whole search. */
  visited: number[];
  /** Best ef nodes found so far on this layer, nearest first. */
  best: number[];
}

/**
 * Beam search on one layer (the HNSW paper's SEARCH-LAYER): keep the ef best
 * nodes seen; repeatedly expand the nearest unexpanded candidate; stop when
 * it is farther than the worst of the best.
 */
export function searchLayer(
  q: readonly number[],
  X: readonly Vec[],
  layer: Layer,
  entries: number[],
  ef: number,
  visited: Set<number>,
  count: { n: number },
  trace?: { events: GraphEvent[]; level: number },
): Hit[] {
  const seen = new Set<number>(entries);
  const measure = (id: number) => {
    if (!visited.has(id)) {
      visited.add(id);
      count.n++;
    }
    return dist2(q, X[id]);
  };
  const cand: Hit[] = entries.map((id) => ({ id, d: measure(id) })).sort((a, b) => a.d - b.d);
  let best: Hit[] = [...cand].slice(0, ef);
  while (cand.length) {
    const c = cand.shift()!;
    if (best.length >= ef && c.d > best[best.length - 1].d) break;
    for (const nb of layer.get(c.id) ?? []) {
      if (seen.has(nb)) continue;
      seen.add(nb);
      const d = measure(nb);
      if (best.length < ef || d < best[best.length - 1].d) {
        const h = { id: nb, d };
        cand.splice(sortedIndex(cand, d), 0, h);
        best.splice(sortedIndex(best, d), 0, h);
        if (best.length > ef) best.pop();
      }
    }
    trace?.events.push({ kind: "expand", layer: trace.level, node: c.id, visited: [...visited], best: best.map((h) => h.id) });
  }
  best = best.sort((a, b) => a.d - b.d || a.id - b.id);
  return best;
}

function sortedIndex(arr: Hit[], d: number) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].d <= d) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Greedy walk: move to whichever neighbour is closer, until none is. */
export function greedy(
  q: readonly number[],
  X: readonly Vec[],
  layer: Layer,
  start: number,
  visited: Set<number>,
  count: { n: number },
  trace?: { events: GraphEvent[]; level: number },
): number {
  const measure = (id: number) => {
    if (!visited.has(id)) {
      visited.add(id);
      count.n++;
    }
    return dist2(q, X[id]);
  };
  let cur = start;
  let dc = measure(cur);
  for (;;) {
    let next = cur;
    let dn = dc;
    for (const nb of layer.get(cur) ?? []) {
      const d = measure(nb);
      if (d < dn) {
        dn = d;
        next = nb;
      }
    }
    if (next === cur) {
      trace?.events.push({ kind: "stay", layer: trace.level, node: cur, visited: [...visited], best: [cur] });
      return cur;
    }
    cur = next;
    dc = dn;
    trace?.events.push({ kind: "move", layer: trace.level, node: cur, visited: [...visited], best: [cur] });
  }
}

// ---------------------------------------------------------------------------
// NSW: one flat graph. Insert points in order, linking each to its M nearest
// already-inserted points. Early points get long links (the "highways").

export function buildNsw(X: readonly Vec[], M: number): Layer {
  const layer: Layer = new Map();
  X.forEach((x, i) => {
    const near = Array.from({ length: i }, (_, j) => ({ id: j, d: dist2(x, X[j]) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, M)
      .map((h) => h.id);
    layer.set(i, near);
    for (const j of near) layer.get(j)!.push(i);
  });
  return layer;
}

// ---------------------------------------------------------------------------
// HNSW: a stack of NSW graphs. Each point gets a random top layer (most stop
// at layer 0), upper layers are sparse long-range maps, layer 0 has everyone.

export interface Hnsw {
  M: number;
  efConstruction: number;
  levels: number[];
  /** layers[l]: neighbour lists for nodes whose level ≥ l. */
  layers: Layer[];
  entry: number;
  /** Distance checks spent building. */
  buildComparisons: number;
}

export function buildHnsw(X: readonly Vec[], M: number, efConstruction: number, seed = 1): Hnsw {
  const rng = seededRng(seed);
  const mL = 1 / Math.log(M);
  const h: Hnsw = { M, efConstruction, levels: [], layers: [], entry: -1, buildComparisons: 0 };
  const count = { n: 0 };
  const connect = (layer: Layer, a: number, nbs: number[], max: number) => {
    layer.set(a, nbs);
    for (const b of nbs) {
      const list = layer.get(b)!;
      list.push(a);
      if (list.length > max) {
        // Keep the max nearest (the simple selection rule from the paper).
        const keep = list.map((id) => ({ id, d: dist2(X[b], X[id]) })).sort((x, y) => x.d - y.d || x.id - y.id).slice(0, max);
        layer.set(b, keep.map((k) => k.id));
      }
    }
  };
  X.forEach((x, i) => {
    const level = Math.floor(-Math.log(1 - rng()) * mL);
    h.levels.push(level);
    while (h.layers.length <= level) h.layers.push(new Map());
    if (h.entry < 0) {
      for (let l = 0; l <= level; l++) h.layers[l].set(i, []);
      h.entry = i;
      return;
    }
    const top = h.levels[h.entry];
    let cur = h.entry;
    const visited = new Set<number>();
    for (let l = top; l > level; l--) cur = greedy(x, X, h.layers[l], cur, visited, count);
    let entries = [cur];
    for (let l = Math.min(level, top); l >= 0; l--) {
      const W = searchLayer(x, X, h.layers[l], entries, efConstruction, new Set(), count);
      connect(h.layers[l], i, W.slice(0, M).map((w) => w.id), l === 0 ? 2 * M : M);
      entries = W.map((w) => w.id);
    }
    for (let l = top + 1; l <= level; l++) h.layers[l].set(i, []);
    if (level > top) h.entry = i;
  });
  h.buildComparisons = count.n;
  return h;
}

export function searchHnsw(h: Hnsw, X: readonly Vec[], q: readonly number[], k: number, ef: number, events?: GraphEvent[]): SearchResult {
  const count = { n: 0 };
  const visited = new Set<number>();
  let cur = h.entry;
  const top = h.levels[h.entry];
  if (events) {
    visited.add(cur);
    count.n++;
    events.push({ kind: "enter", layer: top, node: cur, visited: [cur], best: [cur] });
  }
  for (let l = top; l > 0; l--) {
    cur = greedy(q, X, h.layers[l], cur, visited, count, events && { events, level: l });
    events?.push({ kind: "descend", layer: l - 1, node: cur, visited: [...visited], best: [cur] });
  }
  const hits = searchLayer(q, X, h.layers[0], [cur], Math.max(ef, k), visited, count, events && { events, level: 0 }).slice(0, k);
  return { hits, comparisons: count.n };
}

export function searchNsw(layer: Layer, X: readonly Vec[], q: readonly number[], k: number, ef: number, start = 0, events?: GraphEvent[]): SearchResult {
  const count = { n: 0 };
  const visited = new Set<number>();
  if (events) {
    visited.add(start);
    count.n++;
    events.push({ kind: "enter", layer: 0, node: start, visited: [start], best: [start] });
  }
  const hits =
    ef <= 1
      ? [{ id: greedy(q, X, layer, start, visited, count, events && { events, level: 0 }), d: 0 }].map((h) => ({ id: h.id, d: dist2(q, X[h.id]) }))
      : searchLayer(q, X, layer, [start], Math.max(ef, k), visited, count, events && { events, level: 0 }).slice(0, k);
  return { hits, comparisons: count.n };
}

// ---------------------------------------------------------------------------
// IVF: split the space into cells with k-means; search only the nprobe cells
// whose centres are closest to the query.

export function kMeans(X: readonly Vec[], k: number, iterations = 12, seed = 7): { centres: Vec[]; assign: number[] } {
  const rng = seededRng(seed);
  // k-means++ start: spread the first centres out.
  const centres: Vec[] = [[...X[Math.floor(rng() * X.length)]]];
  const nearest = X.map((x) => dist2(x, centres[0]));
  while (centres.length < k) {
    const total = nearest.reduce((a, b) => a + b, 0);
    let r = rng() * total;
    let pick = 0;
    for (; pick < X.length - 1; pick++) {
      r -= nearest[pick];
      if (r <= 0) break;
    }
    centres.push([...X[pick]]);
    X.forEach((x, i) => (nearest[i] = Math.min(nearest[i], dist2(x, centres[centres.length - 1]))));
  }
  let assign = new Array(X.length).fill(0);
  for (let it = 0; it < iterations; it++) {
    assign = X.map((x) => {
      let best = 0;
      let bd = Infinity;
      centres.forEach((c, j) => {
        const d = dist2(x, c);
        if (d < bd) {
          bd = d;
          best = j;
        }
      });
      return best;
    });
    centres.forEach((c, j) => {
      const members = X.filter((_, i) => assign[i] === j);
      if (!members.length) return;
      for (let t = 0; t < c.length; t++) c[t] = members.reduce((s, m) => s + m[t], 0) / members.length;
    });
  }
  return { centres, assign };
}

export interface Ivf {
  centres: Vec[];
  lists: number[][];
}

export function buildIvf(X: readonly Vec[], nlist: number, seed = 7): Ivf {
  const { centres, assign } = kMeans(X, nlist, 12, seed);
  const lists = centres.map(() => [] as number[]);
  assign.forEach((c, i) => lists[c].push(i));
  return { centres, lists };
}

export function searchIvf(ivf: Ivf, X: readonly Vec[], q: readonly number[], k: number, nprobe: number): SearchResult & { probed: number[] } {
  const order = ivf.centres.map((c, j) => ({ j, d: dist2(q, c) })).sort((a, b) => a.d - b.d || a.j - b.j);
  const probed = order.slice(0, nprobe).map((o) => o.j);
  const ids = probed.flatMap((j) => ivf.lists[j]);
  const hits = ids
    .map((id) => ({ id, d: dist2(q, X[id]) }))
    .sort((a, b) => a.d - b.d || a.id - b.id)
    .slice(0, k);
  return { hits, comparisons: ivf.centres.length + ids.length, probed };
}

// ---------------------------------------------------------------------------
// Product quantisation: cut each vector into m pieces, replace each piece by
// the id of its nearest centroid in a small codebook. Search compares the
// query with the codebooks once, then just adds up looked-up distances.

export interface Pq {
  m: number;
  ks: number;
  /** codebooks[s][c]: centroid c for sub-vector s. */
  codebooks: Vec[][];
  codes: number[][];
  sub: number;
}

export function buildPq(X: readonly Vec[], m: number, ks: number, seed = 11): Pq {
  const d = X[0].length;
  const sub = d / m;
  const codebooks: Vec[][] = [];
  const codes: number[][] = X.map(() => []);
  for (let s = 0; s < m; s++) {
    const part = X.map((x) => x.slice(s * sub, (s + 1) * sub));
    const { centres, assign } = kMeans(part, ks, 10, seed + s);
    codebooks.push(centres);
    assign.forEach((c, i) => codes[i].push(c));
  }
  return { m, ks, codebooks, codes, sub };
}

export const pqDecode = (pq: Pq, code: number[]) => code.flatMap((c, s) => pq.codebooks[s][c]);

/** Asymmetric distance: exact query against compressed database vectors. */
export function searchPq(pq: Pq, q: readonly number[], k: number): SearchResult {
  const tables = pq.codebooks.map((book, s) => book.map((c) => dist2(q.slice(s * pq.sub, (s + 1) * pq.sub), c)));
  const hits = pq.codes
    .map((code, id) => ({ id, d: code.reduce((acc, c, s) => acc + tables[s][c], 0) }))
    .sort((a, b) => a.d - b.d || a.id - b.id)
    .slice(0, k);
  return { hits, comparisons: pq.m * pq.ks };
}

/** Bytes per vector: m codes of log2(ks) bits, against 4 bytes per float. */
export const pqBytes = (m: number, ks: number) => (m * Math.log2(ks)) / 8;

// ---------------------------------------------------------------------------
// LSH: random hyperplanes. Each plane gives one bit (which side the vector is
// on); vectors with the same bits share a bucket. Several tables, so a near
// neighbour that lands across a plane in one table is caught by another.

export interface Lsh {
  /** tables[t] = list of planes (normal, offset). */
  planes: { n: Vec; o: number }[][];
  buckets: Map<string, number[]>[];
}

export function lshKey(planes: { n: Vec; o: number }[], x: readonly number[]) {
  return planes.map((p) => (x.reduce((s, v, i) => s + v * p.n[i], 0) >= p.o ? "1" : "0")).join("");
}

export function buildLsh(X: readonly Vec[], bits: number, tables: number, seed = 5): Lsh {
  const rng = seededRng(seed);
  const d = X[0].length;
  const mean = Array.from({ length: d }, (_, j) => X.reduce((s, x) => s + x[j], 0) / X.length);
  const planes = Array.from({ length: tables }, () =>
    Array.from({ length: bits }, () => {
      const n = Array.from({ length: d }, () => gaussian(rng));
      // Through a random data point, so planes cut where the data is.
      const through = X[Math.floor(rng() * X.length)].map((v, j) => 0.5 * v + 0.5 * mean[j]);
      return { n, o: n.reduce((s, v, i) => s + v * through[i], 0) };
    }),
  );
  const buckets = planes.map((ps) => {
    const b = new Map<string, number[]>();
    X.forEach((x, i) => {
      const key = lshKey(ps, x);
      if (!b.has(key)) b.set(key, []);
      b.get(key)!.push(i);
    });
    return b;
  });
  return { planes, buckets };
}

export function searchLsh(lsh: Lsh, X: readonly Vec[], q: readonly number[], k: number): SearchResult & { candidates: number[] } {
  const cand = new Set<number>();
  lsh.planes.forEach((ps, t) => (lsh.buckets[t].get(lshKey(ps, q)) ?? []).forEach((i) => cand.add(i)));
  const candidates = [...cand];
  const hits = candidates
    .map((id) => ({ id, d: dist2(q, X[id]) }))
    .sort((a, b) => a.d - b.d || a.id - b.id)
    .slice(0, k);
  return { hits, comparisons: candidates.length, candidates };
}

// ---------------------------------------------------------------------------
// The 2-D indexes the pictures use.

export const PLANE_NSW_M = 3;
export const PLANE_NSW = buildNsw(PLANE, PLANE_NSW_M);
export const PLANE_HNSW = buildHnsw(PLANE, 4, 16, 3);

/** A query where greedy NSW search from node 0 gets stuck short of the true nearest. Found by search, so it stays right if the data changes. */
export const STUCK_QUERY: Vec = (() => {
  for (let gx = 0; gx < 40; gx++)
    for (let gy = 0; gy < 40; gy++) {
      const q = [0.5 + gx * 0.23, 0.5 + gy * 0.23];
      const exact = bruteForce(q, PLANE, 1).hits[0].id;
      const g = searchNsw(PLANE_NSW, PLANE, q, 1, 1).hits[0].id;
      if (g !== exact && dist2(PLANE[g], PLANE[exact]) > 4 && searchNsw(PLANE_NSW, PLANE, q, 1, 4).hits[0].id === exact) return q.map((v) => +v.toFixed(2));
    }
  return [5, 5];
})();
export const EASY_QUERY: Vec = [7.2, 6.4];

// ---------------------------------------------------------------------------
// The stepper: one HNSW search on the 2-D index.

export interface HnswStep extends BaseStep {
  phase: "enter" | "greedy" | "descend" | "expand" | "done";
  layer: number;
  node: number;
  visited: number[];
  best: number[];
}

export function buildHnswSteps(q: Vec = [6.2, 3.1], k = 3, ef = 6, h: Hnsw = PLANE_HNSW, X: readonly Vec[] = PLANE): HnswStep[] {
  const events: GraphEvent[] = [];
  const res = searchHnsw(h, X, q, k, ef, events);
  const exact = bruteForce(q, X, k);
  const top = h.levels[h.entry];
  const steps: HnswStep[] = events.map((e) => {
    const base = { layer: e.layer, node: e.node, visited: e.visited, best: e.best };
    switch (e.kind) {
      case "enter":
        return { ...base, phase: "enter" as const, explanation: `Start at the entry point, node ${e.node}, the only node on the top layer (${top}). Upper layers hold few nodes, joined by long links.` };
      case "move":
        return { ...base, phase: "greedy" as const, explanation: `Layer ${e.layer}: a neighbour is closer to the query, so jump to node ${e.node}. ${e.visited.length} distances measured so far.` };
      case "stay":
        return { ...base, phase: "greedy" as const, explanation: `Layer ${e.layer}: none of node ${e.node}'s neighbours is closer. That's as near as this sparse layer can get.` };
      case "descend":
        return { ...base, phase: "descend" as const, explanation: `Drop down to layer ${e.layer} at the same node, ${e.node}. Lower layers have more nodes and shorter links, for finer steps.` };
      default:
        return {
          ...base,
          phase: "expand" as const,
          explanation: `Layer 0, beam search with ef = ${Math.max(ef, k)}: check node ${e.node}'s neighbours and keep the ${Math.max(ef, k)} nearest found so far. ${e.visited.length} measured.`,
        };
    }
  });
  const rec = recallOf(res.hits, exact.hits);
  steps.push({
    phase: "done",
    layer: 0,
    node: res.hits[0].id,
    visited: events.at(-1)?.visited ?? [],
    best: res.hits.map((r) => r.id),
    done: true,
    explanation: `Done: the ${k} nearest are nodes ${res.hits.map((r) => r.id).join(", ")}, after measuring ${res.comparisons} of ${X.length} vectors. ${rec === 1 ? "Exactly the same as brute force." : `${Math.round(rec * k)} of ${k} match brute force: approximate.`}`,
  });
  return steps;
}

// ---------------------------------------------------------------------------
// The benchmark: 2,000 vectors in 32 dimensions, 40 queries, recall@10.

export const BENCH = { n: 2000, dims: 32, queries: 40, k: 10 };

export interface BenchPoint {
  method: "hnsw" | "ivf" | "lsh";
  setting: number;
  recall: number;
  /** Average distance checks per query, as a share of n. */
  cost: number;
}

export interface BenchResult {
  points: BenchPoint[];
  pq: { m: number; ks: number; bytes: number; recall: number }[];
  hnswBuild: number;
}

let benchCache: BenchResult | null = null;

export const HNSW_EFS = [10, 16, 24, 32, 48, 64, 96, 160];
export const IVF_PROBES = [1, 2, 3, 4, 6, 8, 12, 16, 24];
export const LSH_BITS = [14, 12, 10, 8, 6, 5];

/** Built on first use: takes a moment, so the page calls it after painting. */
export function runBenchmark(): BenchResult {
  if (benchCache) return benchCache;
  const all = clustered(91, BENCH.n + BENCH.queries, BENCH.dims, 60, 0.8);
  const X = all.slice(0, BENCH.n);
  const Q = all.slice(BENCH.n);
  const exact = Q.map((q) => bruteForce(q, X, BENCH.k).hits);
  const avg = (f: (q: Vec, i: number) => SearchResult) => {
    let r = 0;
    let c = 0;
    Q.forEach((q, i) => {
      const res = f(q, i);
      r += recallOf(res.hits, exact[i]);
      c += res.comparisons;
    });
    return { recall: r / Q.length, cost: c / Q.length / BENCH.n };
  };
  const points: BenchPoint[] = [];
  const h = buildHnsw(X, 12, 80, 2);
  for (const ef of HNSW_EFS) points.push({ method: "hnsw", setting: ef, ...avg((q) => searchHnsw(h, X, q, BENCH.k, ef)) });
  const ivf = buildIvf(X, 40, 3);
  for (const p of IVF_PROBES) points.push({ method: "ivf", setting: p, ...avg((q) => searchIvf(ivf, X, q, BENCH.k, p)) });
  for (const b of LSH_BITS) {
    const lsh = buildLsh(X, b, 8, 4);
    points.push({ method: "lsh", setting: b, ...avg((q) => searchLsh(lsh, X, q, BENCH.k)) });
  }
  const pq = [
    [8, 16],
    [16, 16],
    [8, 64],
  ].map(([m, ks]) => {
    const model = buildPq(X, m, ks, 12);
    return { m, ks, bytes: pqBytes(m, ks), recall: avg((q) => searchPq(model, q, BENCH.k)).recall };
  });
  benchCache = { points, pq, hnswBuild: h.buildComparisons };
  return benchCache;
}
