import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  agglomerate,
  buildAggloSteps,
  buildDbscanSteps,
  clustersAtHeight,
  cutTree,
  DATASET_KEYS,
  DATASETS,
  dbscan,
  dendroLayout,
  elbow,
  kDistances,
  kMeansLabels,
  LINKAGES,
  matchScore,
  type Point,
  STEP_DATA,
  STEP_EPS,
  STEP_MIN_PTS,
  TREE_POINTS,
} from "./clustering";
import { seededRng } from "./random";

const d = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const randomPoints = (seed: number, n: number) => {
  const rng = seededRng(seed);
  return Array.from({ length: n }, () => ({ x: +(rng() * 10).toFixed(2), y: +(rng() * 10).toFixed(2) }));
};
/** The same partition, up to renaming the clusters. */
const samePartition = (a: number[], b: number[]) => {
  const ab = new Map<number, number>();
  const ba = new Map<number, number>();
  return a.every((x, i) => {
    const y = b[i];
    if ((ab.has(x) && ab.get(x) !== y) || (ba.has(y) && ba.get(y) !== x)) return false;
    ab.set(x, y);
    ba.set(y, x);
    return true;
  });
};

describe("DBSCAN", () => {
  it("matches the definition on random data: core components, borders and noise", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const P = randomPoints(seed, 40);
      const eps = 0.8 + (seed % 5) * 0.2;
      const minPts = 3 + (seed % 3);
      const { labels, kinds } = dbscan(P, eps, minPts);
      const near = P.map((p) => P.flatMap((q, j) => (d(p, q) <= eps ? [j] : [])));
      const core = near.map((nb) => nb.length >= minPts);
      // Independent: connected components of the core points (union-find).
      const parent = P.map((_, i) => i);
      const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
      P.forEach((_, i) => near[i].forEach((j) => core[i] && core[j] && (parent[find(i)] = find(j))));
      const coreIdx = P.flatMap((_, i) => (core[i] ? [i] : []));
      expect(samePartition(coreIdx.map((i) => labels[i]), coreIdx.map((i) => find(i)))).toBe(true);
      P.forEach((_, i) => {
        expect(kinds[i]).toBe(core[i] ? "core" : labels[i] >= 0 ? "border" : "noise");
        if (!core[i]) {
          const coreNear = near[i].filter((j) => core[j]);
          if (coreNear.length === 0) expect(labels[i]).toBe(-1);
          else expect(coreNear.map((j) => labels[j])).toContain(labels[i]);
        }
      });
    }
  });

  it("produces steps that end in the same answer, without sharing snapshots", () => {
    const steps = buildDbscanSteps(STEP_DATA.points, STEP_EPS, STEP_MIN_PTS);
    assertStepInvariants(steps, { snapshot: (s) => s.labels });
    expect(steps.at(-1)!.labels).toEqual(dbscan(STEP_DATA.points, STEP_EPS, STEP_MIN_PTS).labels);
    // Every point gets exactly one step of its own (seed, expand or noise), except noise later claimed as a border, which gets two.
    const visits = new Map<number, number>();
    steps.slice(1, -1).forEach((s) => visits.set(s.current, (visits.get(s.current) ?? 0) + 1));
    expect(visits.size).toBe(STEP_DATA.points.length);
  });

  it("finds the moons and rings that K-Means can't", () => {
    for (const key of ["moons", "rings"] as const) {
      const ds = DATASETS[key];
      const db = dbscan(ds.points, ds.eps, ds.minPts);
      expect(db.clusters).toBe(2);
      expect(matchScore(db.labels, ds.truth)).toBeGreaterThan(0.95);
      expect(matchScore(kMeansLabels(ds.points, ds.k), ds.truth)).toBeLessThan(0.7);
    }
  });

  it("fails on uneven density for every ε, where K-Means does fine", () => {
    const ds = DATASETS.density;
    let best = 0;
    for (let e = 0.2; e <= 2; e += 0.05) best = Math.max(best, matchScore(dbscan(ds.points, e, ds.minPts).labels, ds.truth));
    expect(best).toBeLessThan(0.9);
    expect(matchScore(kMeansLabels(ds.points, ds.k), ds.truth)).toBeGreaterThan(0.9);
  });

  it("sorts k-distances and finds an elbow on the curve", () => {
    for (const key of DATASET_KEYS) {
      const kd = kDistances(DATASETS[key].points, 4);
      expect(kd.every((v, i) => i === 0 || v >= kd[i - 1])).toBe(true);
      expect(kd).toContain(elbow(kd));
    }
  });
});

describe("hierarchical clustering", () => {
  // Brute force: recompute every cluster distance from its members after each merge.
  const brute = (P: Point[], linkage: (typeof LINKAGES)[number]) => {
    const clusters = new Map<number, number[]>(P.map((_, i) => [i, [i]]));
    const heights: number[] = [];
    let next = P.length;
    const dist = (A: number[], B: number[]) => {
      if (linkage === "ward") {
        const c = (S: number[]) => ({ x: S.reduce((s, i) => s + P[i].x, 0) / S.length, y: S.reduce((s, i) => s + P[i].y, 0) / S.length });
        return Math.sqrt((2 * A.length * B.length) / (A.length + B.length)) * d(c(A), c(B));
      }
      const ds = A.flatMap((i) => B.map((j) => d(P[i], P[j])));
      return linkage === "single" ? Math.min(...ds) : linkage === "complete" ? Math.max(...ds) : ds.reduce((a, b) => a + b, 0) / ds.length;
    };
    while (clusters.size > 1) {
      const ids = [...clusters.keys()];
      let best = [Infinity, 0, 0];
      for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
        const h = dist(clusters.get(ids[x])!, clusters.get(ids[y])!);
        if (h < best[0]) best = [h, ids[x], ids[y]];
      }
      heights.push(best[0]);
      clusters.set(next++, [...clusters.get(best[1])!, ...clusters.get(best[2])!]);
      clusters.delete(best[1]);
      clusters.delete(best[2]);
    }
    return heights;
  };

  it("matches a brute-force recomputation for every linkage", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const P = randomPoints(seed + 50, 18);
      for (const l of LINKAGES) {
        const got = agglomerate(P, l).map((m) => m.height);
        brute(P, l).forEach((h, i) => expect(got[i]).toBeCloseTo(h, 9));
      }
    }
  });

  it("single linkage heights are the minimum spanning tree's edges", () => {
    const P = randomPoints(99, 30);
    const edges = P.flatMap((p, i) => P.slice(i + 1).map((q, k) => [d(p, q), i, i + 1 + k] as const)).sort((a, b) => a[0] - b[0]);
    const parent = P.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const mst: number[] = [];
    for (const [w, a, b] of edges) if (find(a) !== find(b)) {
      parent[find(a)] = find(b);
      mst.push(w);
    }
    agglomerate(P, "single").forEach((m, i) => expect(m.height).toBeCloseTo(mst[i], 9));
  });

  it("cuts the tree into k clusters, and heights into the matching k", () => {
    const merges = agglomerate(TREE_POINTS, "ward");
    const n = TREE_POINTS.length;
    for (let k = 1; k <= n; k++) expect(new Set(cutTree(n, merges, k)).size).toBe(k);
    expect(cutTree(n, merges, 3)).toEqual([0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2]);
    expect(clustersAtHeight(n, merges, (merges[8].height + merges[9].height) / 2)).toBe(3);
  });

  it("lays out the dendrogram with every merge's leaves side by side", () => {
    const merges = agglomerate(TREE_POINTS, "average");
    const n = TREE_POINTS.length;
    const { x, order } = dendroLayout(n, merges);
    expect([...order].sort((a, b) => a - b)).toEqual([...Array(n).keys()]);
    const leaves = (id: number): number[] => (id < n ? [id] : [...leaves(merges[id - n].a), ...leaves(merges[id - n].b)]);
    merges.forEach((_, i) => {
      const xs = leaves(n + i).map((l) => x[l]).sort((a, b) => a - b);
      expect(xs.at(-1)! - xs[0]).toBe(xs.length - 1);
    });
  });

  it("builds one step per merge for every linkage", () => {
    for (const l of LINKAGES) {
      const steps = buildAggloSteps(TREE_POINTS, l);
      assertStepInvariants(steps, { snapshot: (s) => s.labels });
      expect(steps).toHaveLength(TREE_POINTS.length);
      steps.forEach((s, i) => expect(new Set(s.labels).size).toBe(TREE_POINTS.length - i));
    }
  });

  it("single linkage traces the moons without noise, and breaks with it", () => {
    const ds = DATASETS.moons;
    const keep = ds.points.flatMap((_, i) => (ds.truth[i] >= 0 ? [i] : []));
    const P = keep.map((i) => ds.points[i]);
    const T = keep.map((i) => ds.truth[i]);
    expect(matchScore(cutTree(P.length, agglomerate(P, "single"), 2), T)).toBe(1);
    expect(matchScore(cutTree(P.length, agglomerate(P, "ward"), 2), T)).toBeLessThan(0.9);
    expect(matchScore(cutTree(ds.points.length, agglomerate(ds.points, "single"), 2), ds.truth)).toBeLessThan(0.6);
  });
});

describe("the worked example", () => {
  const P = [
    { x: 1, y: 1 },
    { x: 1.5, y: 1 },
    { x: 1, y: 1.6 },
    { x: 4, y: 4 },
    { x: 4.5, y: 4 },
    { x: 7, y: 1 },
  ];
  it("gives the numbers the page shows", () => {
    expect(dbscan(P, 0.8, 3).labels).toEqual([0, 0, 0, -1, -1, -1]);
    const single = agglomerate(P, "single");
    expect(single.slice(0, 3).map((m) => [m.a, m.b])).toEqual([[0, 1], [3, 4], [2, 6]]);
    expect(single.map((m) => +m.height.toFixed(2))).toEqual([0.5, 0.5, 0.6, 3.84, 3.91]);
    const ward = agglomerate(P, "ward");
    expect(ward[2].a).toBe(2);
    expect(ward[2].height).toBeCloseTo(Math.sqrt(4 / 3) * Math.hypot(0.25, 0.6), 9);
    expect(cutTree(6, single, clustersAtHeight(6, single, 2))).toEqual([0, 0, 0, 1, 1, 2]);
  });
});
