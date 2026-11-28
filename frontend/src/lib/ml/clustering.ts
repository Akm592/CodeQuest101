// Density and hierarchical clustering for the DBSCAN & Hierarchical page:
// DBSCAN (with a step-by-step run), the k-distance curve for picking ε,
// agglomerative clustering with four linkages (with a merge-by-merge run),
// cutting the tree, and the datasets the page shows.
//
// DBSCAN counts a point as its own neighbour, as scikit-learn does: a point
// is a core point when at least minPts points (itself included) lie within ε.

import type { BaseStep } from "../algorithms/types";
import { buildKMeansSteps } from "./kMeans";
import { gaussian, type Point, seededRng } from "./random";

export type { Point };

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number) => Math.min(9.8, Math.max(0.2, v));
const round2 = (p: Point): Point => ({ x: +clamp(p.x).toFixed(2), y: +clamp(p.y).toFixed(2) });

// ---------------------------------------------------------------------------
// Datasets. `truth` is the shape each point was drawn from; −1 is scattered noise.

export type DatasetKey = "moons" | "rings" | "blobs" | "density";
export interface Dataset {
  key: DatasetKey;
  label: string;
  points: Point[];
  truth: number[];
  /** Number of true groups (noise not counted). */
  k: number;
  /** ε and minPts the page starts with. On "density" they show the failure: no ε suits both groups. */
  eps: number;
  minPts: number;
}

function uniformNoise(seed: number, n: number): Point[] {
  const rng = seededRng(seed);
  return Array.from({ length: n }, () => ({ x: 0.4 + rng() * 9.2, y: 0.4 + rng() * 9.2 }));
}

export function makeMoons(seed = 7, perMoon = 45, noise = 10): Omit<Dataset, "key" | "label" | "eps" | "minPts"> {
  const rng = seededRng(seed);
  const pts: Point[] = [];
  const truth: number[] = [];
  for (let m = 0; m < 2; m++)
    for (let i = 0; i < perMoon; i++) {
      const t = (Math.PI * (i + 0.5)) / perMoon;
      const u = m === 0 ? Math.cos(t) : 1 - Math.cos(t);
      const v = m === 0 ? Math.sin(t) : 0.5 - Math.sin(t);
      pts.push(round2({ x: 1.4 + 2.4 * (u + 1) + gaussian(rng) * 0.2, y: 3.2 + 2.4 * (v + 0.5) + gaussian(rng) * 0.2 }));
      truth.push(m);
    }
  for (const p of uniformNoise(seed + 100, noise)) {
    pts.push(round2(p));
    truth.push(-1);
  }
  return { points: pts, truth, k: 2 };
}

function makeRings(seed = 3) {
  const rng = seededRng(seed);
  const pts: Point[] = [];
  const truth: number[] = [];
  for (let i = 0; i < 34; i++) {
    pts.push(round2({ x: 5 + gaussian(rng) * 0.55, y: 5 + gaussian(rng) * 0.55 }));
    truth.push(0);
  }
  for (let i = 0; i < 64; i++) {
    const t = (2 * Math.PI * i) / 64 + gaussian(rng) * 0.03;
    const r = 3.5 + gaussian(rng) * 0.18;
    pts.push(round2({ x: 5 + r * Math.cos(t), y: 5 + r * Math.sin(t) }));
    truth.push(1);
  }
  for (const p of uniformNoise(seed + 100, 6)) {
    pts.push(round2(p));
    truth.push(-1);
  }
  return { points: pts, truth, k: 2 };
}

function makeBlobs(seed = 11) {
  const rng = seededRng(seed);
  const centres = [
    { x: 2.6, y: 2.8 },
    { x: 7.3, y: 3.2 },
    { x: 5, y: 7.4 },
  ];
  const pts: Point[] = [];
  const truth: number[] = [];
  centres.forEach((c, g) => {
    for (let i = 0; i < 26; i++) {
      pts.push(round2({ x: c.x + gaussian(rng) * 0.65, y: c.y + gaussian(rng) * 0.65 }));
      truth.push(g);
    }
  });
  for (const p of uniformNoise(seed + 100, 16)) {
    pts.push(round2(p));
    truth.push(-1);
  }
  return { points: pts, truth, k: 3 };
}

function makeDensity(seed = 5) {
  const rng = seededRng(seed);
  const pts: Point[] = [];
  const truth: number[] = [];
  for (let i = 0; i < 40; i++) {
    pts.push(round2({ x: 4.4 + gaussian(rng) * 0.3, y: 6.7 + gaussian(rng) * 0.3 }));
    truth.push(0);
  }
  for (let i = 0; i < 45; i++) {
    pts.push(round2({ x: 6.3 + gaussian(rng) * 1.45, y: 4.1 + gaussian(rng) * 1.45 }));
    truth.push(1);
  }
  return { points: pts, truth, k: 2 };
}

export const DATASETS: Record<DatasetKey, Dataset> = {
  moons: { key: "moons", label: "Moons", eps: 0.6, minPts: 4, ...makeMoons() },
  rings: { key: "rings", label: "Rings", eps: 0.9, minPts: 4, ...makeRings() },
  blobs: { key: "blobs", label: "Blobs + noise", eps: 0.9, minPts: 5, ...makeBlobs() },
  density: { key: "density", label: "Uneven density", eps: 0.5, minPts: 5, ...makeDensity() },
};
export const DATASET_KEYS: DatasetKey[] = ["moons", "rings", "blobs", "density"];

/** A smaller moons set for the step-by-step run, so every step is readable. */
export const STEP_DATA = makeMoons(21, 22, 5);
export const STEP_EPS = 0.85;
export const STEP_MIN_PTS = 4;

// ---------------------------------------------------------------------------
// DBSCAN

export type PointKind = "core" | "border" | "noise";

/** Indices within ε of point i, i itself included. */
export function neighbours(points: readonly Point[], i: number, eps: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < points.length; j++) if (dist(points[i], points[j]) <= eps + 1e-12) out.push(j);
  return out;
}

export interface DbscanResult {
  /** Cluster per point (0, 1, …), or −1 for noise. */
  labels: number[];
  kinds: PointKind[];
  clusters: number;
}

export function dbscan(points: readonly Point[], eps: number, minPts: number): DbscanResult {
  const steps = buildDbscanSteps(points, eps, minPts);
  const last = steps[steps.length - 1];
  return { labels: last.labels, kinds: last.kinds as PointKind[], clusters: last.clusters };
}

export interface DbscanStep extends BaseStep {
  phase: "start" | "seed" | "expand" | "noise" | "done";
  labels: number[];
  /** "unvisited" until the run reaches the point. */
  kinds: (PointKind | "unvisited")[];
  /** The point being looked at, and its ε-neighbourhood. */
  current: number;
  near: number[];
  /** Points waiting to be expanded in the current cluster. */
  queue: number[];
  clusters: number;
}

export function buildDbscanSteps(points: readonly Point[], eps: number, minPts: number): DbscanStep[] {
  const n = points.length;
  const labels = new Array<number>(n).fill(-1);
  const kinds: DbscanStep["kinds"] = new Array(n).fill("unvisited");
  const steps: DbscanStep[] = [];
  let clusters = 0;
  const push = (phase: DbscanStep["phase"], current: number, near: number[], queue: number[], explanation: string) =>
    steps.push({ phase, labels: [...labels], kinds: [...kinds], current, near: [...near], queue: [...queue], clusters, explanation });
  push("start", -1, [], [], `${n} points, none visited yet. A point is core when at least ${minPts} points, itself included, lie within ε = ${eps}.`);

  for (let i = 0; i < n; i++) {
    if (kinds[i] !== "unvisited") continue;
    const near = neighbours(points, i, eps);
    if (near.length < minPts) {
      kinds[i] = "noise";
      push("noise", i, near, [], `Point ${i + 1} has only ${near.length} point${near.length === 1 ? "" : "s"} within ε (it needs ${minPts}). Mark it noise for now: a cluster may still claim it later as a border point.`);
      continue;
    }
    const c = clusters++;
    labels[i] = c;
    kinds[i] = "core";
    const queue: number[] = [];
    const inQueue = new Set<number>([i]);
    for (const j of near)
      if (labels[j] === -1 && !inQueue.has(j)) {
        queue.push(j);
        inQueue.add(j);
      }
    push("seed", i, near, queue, `Point ${i + 1} has ${near.length} points within ε, at least ${minPts}: it is a core point. Start cluster ${c + 1} and queue its ${queue.length} unclaimed neighbours.`);
    while (queue.length) {
      const j = queue.shift()!;
      const nj = neighbours(points, j, eps);
      const wasNoise = kinds[j] === "noise";
      labels[j] = c;
      if (nj.length >= minPts) {
        kinds[j] = "core";
        let added = 0;
        for (const q of nj)
          if (labels[q] === -1 && !inQueue.has(q)) {
            queue.push(q);
            inQueue.add(q);
            added++;
          }
        push("expand", j, nj, queue, `Point ${j + 1} joins cluster ${c + 1} and is a core point too (${nj.length} within ε), so the cluster keeps growing: ${added} new neighbour${added === 1 ? "" : "s"} queued.`);
      } else {
        kinds[j] = "border";
        push("expand", j, nj, queue, `Point ${j + 1} joins cluster ${c + 1} as a border point${wasNoise ? " (it was marked noise earlier)" : ""}: it is within ε of a core point but has only ${nj.length} neighbours itself, so the cluster doesn't grow through it.`);
      }
    }
  }
  const noise = labels.filter((l) => l < 0).length;
  steps.push({
    phase: "done",
    labels: [...labels],
    kinds: [...kinds],
    current: -1,
    near: [],
    queue: [],
    clusters,
    done: true,
    explanation: `Done: ${clusters} cluster${clusters === 1 ? "" : "s"} and ${noise} noise point${noise === 1 ? "" : "s"}. Nobody said how many clusters to find: the density decided.`,
  });
  return steps;
}

/** Distance from each point to its k-th nearest point (itself counted as the first), sorted from small to large. */
export function kDistances(points: readonly Point[], k: number): number[] {
  return points
    .map((p) => {
      const ds = points.map((q) => dist(p, q)).sort((a, b) => a - b);
      return ds[Math.min(k, ds.length) - 1] ?? 0;
    })
    .sort((a, b) => a - b);
}

/**
 * The elbow of a sorted k-distance curve: the point farthest from the straight
 * line joining its two ends (after scaling both axes to 0…1). A good first ε.
 */
export function elbow(values: readonly number[]): number {
  const n = values.length;
  if (n < 3) return values[n - 1] ?? 0;
  const lo = values[0];
  const span = values[n - 1] - lo || 1;
  let best = 0;
  let at = 0;
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const y = (values[i] - lo) / span;
    const gap = x - y; // distance below the chord y = x, up to a constant factor
    if (gap > best) {
      best = gap;
      at = i;
    }
  }
  return values[at];
}

// ---------------------------------------------------------------------------
// Agglomerative (hierarchical) clustering

export type Linkage = "single" | "complete" | "average" | "ward";
export const LINKAGES: Linkage[] = ["single", "complete", "average", "ward"];

export interface Merge {
  /** Cluster ids: 0…n−1 are the points; merge i creates cluster n + i. */
  a: number;
  b: number;
  height: number;
  size: number;
  /** The two points (or centroids, for average and Ward) that set the distance, for drawing. */
  from: Point;
  to: Point;
}

/**
 * Bottom-up clustering: start with every point alone and repeatedly merge
 * the two closest clusters. Distances between clusters:
 *   single   — the closest pair of points
 *   complete — the farthest pair
 *   average  — the mean over all pairs
 *   ward     — √(2·|A||B| / (|A| + |B|)) · |centroid A − centroid B|, as SciPy reports it
 * Ties go to the pair with the smaller ids, so the result is deterministic.
 */
export function agglomerate(points: readonly Point[], linkage: Linkage): Merge[] {
  const n = points.length;
  const members: number[][] = points.map((_, i) => [i]);
  const centroid: Point[] = points.map((p) => ({ ...p }));
  const ids: number[] = points.map((_, i) => i);
  const D = points.map((p) => points.map((q) => dist(p, q)));
  const pairDist = (A: number[], B: number[]) => {
    let lo = Infinity;
    let hi = -Infinity;
    let sum = 0;
    for (const i of A)
      for (const j of B) {
        const d = D[i][j];
        if (d < lo) lo = d;
        if (d > hi) hi = d;
        sum += d;
      }
    return linkage === "single" ? lo : linkage === "complete" ? hi : sum / (A.length * B.length);
  };
  const wardDist = (a: number, b: number) => {
    const na = members[a].length;
    const nb = members[b].length;
    return Math.sqrt((2 * na * nb) / (na + nb)) * dist(centroid[a], centroid[b]);
  };
  const active = points.map((_, i) => i);
  const between = (a: number, b: number) => (linkage === "ward" ? wardDist(a, b) : pairDist(members[a], members[b]));
  // Cluster-to-cluster distances, kept in a matrix over slot indices.
  const M: number[][] = points.map((_, i) => points.map((__, j) => (i === j ? Infinity : between(i, j))));

  const merges: Merge[] = [];
  while (active.length > 1) {
    let best = Infinity;
    let ba = -1;
    let bb = -1;
    for (let x = 0; x < active.length; x++)
      for (let y = x + 1; y < active.length; y++) {
        const a = active[x];
        const b = active[y];
        const d = M[a][b];
        const key = Math.min(ids[a], ids[b]);
        const bestKey = ba < 0 ? Infinity : Math.min(ids[ba], ids[bb]);
        if (d < best - 1e-12 || (Math.abs(d - best) <= 1e-12 && key < bestKey)) {
          best = d;
          ba = a;
          bb = b;
        }
      }
    // The segment that sets the distance, for the picture.
    let from = centroid[ba];
    let to = centroid[bb];
    if (linkage === "single" || linkage === "complete") {
      let target = linkage === "single" ? Infinity : -Infinity;
      for (const i of members[ba])
        for (const j of members[bb]) {
          const d = D[i][j];
          if (linkage === "single" ? d < target : d > target) {
            target = d;
            from = points[i];
            to = points[j];
          }
        }
    }
    const [lo, hi] = ids[ba] < ids[bb] ? [ba, bb] : [bb, ba];
    merges.push({ a: ids[lo], b: ids[hi], height: best, size: members[ba].length + members[bb].length, from: { ...from }, to: { ...to } });
    // Merge bb into ba.
    const na = members[ba].length;
    const nb = members[bb].length;
    centroid[ba] = { x: (centroid[ba].x * na + centroid[bb].x * nb) / (na + nb), y: (centroid[ba].y * na + centroid[bb].y * nb) / (na + nb) };
    members[ba] = [...members[ba], ...members[bb]];
    ids[ba] = n + merges.length - 1;
    active.splice(active.indexOf(bb), 1);
    for (const c of active) if (c !== ba) M[ba][c] = M[c][ba] = between(ba, c);
  }
  return merges;
}

/** Cluster labels (0, 1, …, in order of each cluster's first point) after keeping k clusters. */
export function cutTree(n: number, merges: readonly Merge[], k: number): number[] {
  const parent = Array.from({ length: 2 * n }, (_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const keep = Math.max(0, Math.min(merges.length, n - k));
  for (let m = 0; m < keep; m++) {
    parent[find(merges[m].a)] = n + m;
    parent[find(merges[m].b)] = n + m;
  }
  const map = new Map<number, number>();
  return Array.from({ length: n }, (_, i) => {
    const r = find(i);
    if (!map.has(r)) map.set(r, map.size);
    return map.get(r)!;
  });
}

/** How many clusters a horizontal cut at height h leaves. */
export const clustersAtHeight = (n: number, merges: readonly Merge[], h: number) => n - merges.filter((m) => m.height <= h).length;

export interface DendroLayout {
  /** x position (0…n−1) of every cluster id, leaves and merges. */
  x: number[];
  /** Leaves from left to right. */
  order: number[];
}

/** Leaf order that keeps every merge's children side by side, so the dendrogram's links never cross. */
export function dendroLayout(n: number, merges: readonly Merge[]): DendroLayout {
  const x = new Array<number>(n + merges.length).fill(0);
  const order: number[] = [];
  if (n === 0) return { x, order };
  const visit = (id: number) => {
    if (id < n) {
      x[id] = order.length;
      order.push(id);
      return;
    }
    const m = merges[id - n];
    visit(m.a);
    visit(m.b);
    x[id] = (x[m.a] + x[m.b]) / 2;
  };
  // Roots: every leaf or merge that no later merge absorbed.
  const absorbed = new Set<number>();
  merges.forEach((m) => {
    absorbed.add(m.a);
    absorbed.add(m.b);
  });
  for (let id = 0; id < n + merges.length; id++) if (!absorbed.has(id)) visit(id);
  return { x, order };
}

export interface AggloStep extends BaseStep {
  phase: "start" | "merge" | "done";
  /** Merges done so far. */
  merged: number;
  labels: number[];
  clusters: number;
  last?: Merge;
}

export function buildAggloSteps(points: readonly Point[], linkage: Linkage): AggloStep[] {
  const n = points.length;
  const merges = agglomerate(points, linkage);
  const how: Record<Linkage, string> = {
    single: "their closest pair of points",
    complete: "their farthest pair of points",
    average: "the average distance over all pairs",
    ward: "how much the merge would add to the within-cluster spread",
  };
  const steps: AggloStep[] = [
    {
      phase: "start",
      merged: 0,
      labels: points.map((_, i) => i),
      clusters: n,
      explanation: `Start with every one of the ${n} points as its own cluster. With ${linkage} linkage, the distance between two clusters is ${how[linkage]}.`,
    },
  ];
  merges.forEach((m, i) => {
    const k = n - i - 1;
    const sizeA = m.a < n ? 1 : merges[m.a - n].size;
    const sizeB = m.b < n ? 1 : merges[m.b - n].size;
    const what = sizeA === 1 && sizeB === 1 ? "two single points" : sizeA === 1 || sizeB === 1 ? `a point into a cluster of ${Math.max(sizeA, sizeB)}` : `clusters of ${sizeA} and ${sizeB}`;
    steps.push({
      phase: k === 1 ? "done" : "merge",
      merged: i + 1,
      labels: cutTree(n, merges, k),
      clusters: k,
      last: m,
      done: k === 1 ? true : undefined,
      explanation:
        k === 1
          ? `Last merge at height ${m.height.toFixed(2)}: everything is one cluster and the tree is complete. Now cut it at any height to choose how many clusters you want.`
          : `Merge ${what}, the closest pair at distance ${m.height.toFixed(2)}. ${k} clusters left; the dendrogram gets a link at height ${m.height.toFixed(2)}.`,
    });
  });
  if (n <= 1) steps[0].done = true;
  return steps;
}

/** A dozen points in three loose groups, for watching the tree grow. */
export const TREE_POINTS: Point[] = [
  { x: 1.6, y: 2.2 },
  { x: 2.4, y: 1.6 },
  { x: 2.1, y: 3.1 },
  { x: 3.1, y: 2.4 },
  { x: 6.8, y: 2.0 },
  { x: 7.6, y: 2.8 },
  { x: 8.4, y: 1.8 },
  { x: 4.6, y: 6.8 },
  { x: 5.4, y: 7.6 },
  { x: 4.4, y: 8.0 },
  { x: 6.0, y: 6.6 },
  { x: 5.0, y: 4.6 },
];

// ---------------------------------------------------------------------------
// Scoring against the true shapes

/** K-Means with k-means++ on the same points, for comparison. */
export function kMeansLabels(points: Point[], k: number, seed = 3): number[] {
  const steps = buildKMeansSteps(points, k, "plusplus", seed);
  return steps[steps.length - 1].assignment;
}

/**
 * The share of points put with the right group: each found cluster is matched
 * to at most one true group (largest overlaps first). Noise counts as right
 * only when the point really was scattered noise.
 */
export function matchScore(pred: readonly number[], truth: readonly number[]): number {
  const counts = new Map<string, number>();
  pred.forEach((p, i) => {
    if (p < 0 || truth[i] < 0) return;
    const key = `${p},${truth[i]}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  const pairs = [...counts.entries()].map(([k, c]) => [...k.split(",").map(Number), c]).sort((a, b) => b[2] - a[2]);
  const usedP = new Set<number>();
  const usedT = new Set<number>();
  let right = 0;
  for (const [p, t, c] of pairs) {
    if (usedP.has(p) || usedT.has(t)) continue;
    usedP.add(p);
    usedT.add(t);
    right += c;
  }
  pred.forEach((p, i) => {
    if (p < 0 && truth[i] < 0) right++;
  });
  return pred.length ? right / pred.length : 0;
}
