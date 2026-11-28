import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  bruteForce,
  buildHnsw,
  buildHnswSteps,
  buildIvf,
  buildLsh,
  buildPq,
  clustered,
  dist2,
  EASY_QUERY,
  PLANE,
  PLANE_HNSW,
  PLANE_NSW,
  pqBytes,
  pqDecode,
  recallOf,
  runBenchmark,
  searchHnsw,
  searchIvf,
  searchLsh,
  searchNsw,
  searchPq,
  STUCK_QUERY,
} from "./vectorSearch";

const X = clustered(5, 400, 8, 12, 0.6);
const Q = clustered(6, 20, 8, 12, 0.6);

describe("exact search", () => {
  it("returns the k nearest, measuring everything", () => {
    const r = bruteForce(Q[0], X, 5);
    expect(r.comparisons).toBe(X.length);
    const all = X.map((x) => dist2(Q[0], x)).sort((a, b) => a - b);
    r.hits.forEach((h, i) => expect(h.d).toBe(all[i]));
  });
});

describe("graphs", () => {
  it("HNSW with a big ef finds exactly the brute-force answer, measuring fewer vectors", () => {
    const h = buildHnsw(X, 8, 64, 1);
    for (const q of Q) {
      const r = searchHnsw(h, X, q, 5, 200);
      expect(recallOf(r.hits, bruteForce(q, X, 5).hits)).toBe(1);
    }
    const cheap = Q.reduce((s, q) => s + searchHnsw(h, X, q, 5, 10).comparisons, 0) / Q.length;
    expect(cheap).toBeLessThan(X.length / 2);
  });

  it("every layer is a subset of the one below, and links never exceed their cap", () => {
    PLANE_HNSW.layers.forEach((layer, l) => {
      for (const [node, nbs] of layer) {
        expect(PLANE_HNSW.levels[node]).toBeGreaterThanOrEqual(l);
        expect(nbs.length).toBeLessThanOrEqual(l === 0 ? 2 * PLANE_HNSW.M : PLANE_HNSW.M);
        nbs.forEach((nb) => expect(layer.has(nb)).toBe(true));
      }
    });
    expect(PLANE_HNSW.layers[0].size).toBe(PLANE.length);
    expect(PLANE_HNSW.layers.at(-1)!.size).toBeLessThan(10);
  });

  it("greedy NSW search gets stuck on the page's query, and a wider beam fixes it", () => {
    const exact = bruteForce(STUCK_QUERY, PLANE, 1).hits[0].id;
    expect(searchNsw(PLANE_NSW, PLANE, STUCK_QUERY, 1, 1).hits[0].id).not.toBe(exact);
    expect(searchNsw(PLANE_NSW, PLANE, STUCK_QUERY, 1, 4).hits[0].id).toBe(exact);
    expect(searchNsw(PLANE_NSW, PLANE, EASY_QUERY, 1, 1).hits[0].id).toBe(bruteForce(EASY_QUERY, PLANE, 1).hits[0].id);
  });
});

describe("IVF, PQ and LSH", () => {
  it("IVF probing every cell is exact; probing fewer costs less", () => {
    const ivf = buildIvf(X, 10);
    expect(ivf.lists.flat().sort((a, b) => a - b)).toEqual(X.map((_, i) => i));
    for (const q of Q.slice(0, 5)) {
      expect(recallOf(searchIvf(ivf, X, q, 5, 10).hits, bruteForce(q, X, 5).hits)).toBe(1);
      expect(searchIvf(ivf, X, q, 5, 2).comparisons).toBeLessThan(X.length);
    }
  });

  it("PQ compresses, and more codes rebuild vectors better", () => {
    const small = buildPq(X, 2, 8);
    const big = buildPq(X, 4, 16);
    const err = (pq: ReturnType<typeof buildPq>) => X.reduce((s, x, i) => s + dist2(x, pqDecode(pq, pq.codes[i])), 0);
    expect(err(big)).toBeLessThan(err(small));
    expect(pqBytes(8, 256)).toBe(8);
    expect(searchPq(big, Q[0], 5).hits).toHaveLength(5);
  });

  it("LSH: a vector always lands in its own bucket, and more bits mean fewer candidates", () => {
    const few = buildLsh(X, 4, 1);
    const many = buildLsh(X, 10, 1);
    X.slice(0, 20).forEach((x, i) => expect(searchLsh(few, X, x, 1).candidates).toContain(i));
    const avg = (l: ReturnType<typeof buildLsh>) => Q.reduce((s, q) => s + searchLsh(l, X, q, 5).comparisons, 0);
    expect(avg(many)).toBeLessThan(avg(few));
  });
});

describe("the stepper and the benchmark", () => {
  it("descends the layers in order and ends with the exact top 3", () => {
    const steps = buildHnswSteps();
    assertStepInvariants(steps);
    expect(steps[0].phase).toBe("enter");
    expect(steps.at(-1)!.phase).toBe("done");
    const layers = steps.map((s) => s.layer);
    layers.forEach((l, i) => i && expect(l).toBeLessThanOrEqual(layers[i - 1]));
    expect(steps.at(-1)!.best).toEqual(bruteForce([6.2, 3.1], PLANE, 3).hits.map((h) => h.id));
  });

  it("the trade-off the page draws: HNSW beats IVF beats LSH at the same cost, and more effort means more recall", () => {
    const { points } = runBenchmark();
    const of = (m: string) => points.filter((p) => p.method === m);
    for (const m of ["hnsw", "ivf", "lsh"]) {
      const ps = of(m).sort((a, b) => a.cost - b.cost);
      expect(ps.at(-1)!.recall).toBeGreaterThan(ps[0].recall);
    }
    const at = (m: string, cost: number) => Math.max(...of(m).filter((p) => p.cost <= cost).map((p) => p.recall), 0);
    expect(at("hnsw", 0.3)).toBeGreaterThan(at("ivf", 0.3));
    expect(at("ivf", 0.3)).toBeGreaterThan(at("lsh", 0.3));
  }, 30000);
});
