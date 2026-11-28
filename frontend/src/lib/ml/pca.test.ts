import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  angleOf,
  BODIES,
  BODY_COV,
  bodyVec,
  buildPcaSteps,
  covariance,
  digitData,
  dot,
  fitPca,
  lineStats,
  matVec,
  project,
  reconstruct,
  reconstructionError,
  SCORE_PCA,
  symmetricEigen,
  topEigen,
} from "./pca";
import { gaussian, seededRng } from "./random";

function randomData(seed: number, n: number, d: number) {
  const rng = seededRng(seed);
  const mix = Array.from({ length: d }, () => Array.from({ length: d }, () => gaussian(rng)));
  return Array.from({ length: n }, () => {
    const z = Array.from({ length: d }, (_, j) => gaussian(rng) * (d - j));
    return mix.map((row) => dot(row, z));
  });
}

describe("eigenvectors", () => {
  it("Jacobi gives sorted, orthonormal eigenvectors with C v = λ v", () => {
    const C = covariance(randomData(1, 50, 6));
    const { values, vectors } = symmetricEigen(C);
    values.forEach((v, i) => i && expect(v).toBeLessThanOrEqual(values[i - 1]));
    vectors.forEach((v, i) => {
      matVec(C, v).forEach((cv, j) => expect(cv).toBeCloseTo(values[i] * v[j], 8));
      vectors.forEach((w, j) => expect(dot(v, w)).toBeCloseTo(i === j ? 1 : 0, 10));
    });
  });

  it("block power iteration finds the same top components", () => {
    const C = covariance(randomData(2, 80, 24));
    const exact = symmetricEigen(C);
    const fast = topEigen(C, 5);
    fast.values.forEach((v, i) => expect(v / exact.values[i]).toBeCloseTo(1, 6));
    fast.vectors.slice(0, 3).forEach((v, i) => expect(Math.abs(dot(v, exact.vectors[i]))).toBeCloseTo(1, 6));
  });
});

describe("fitting and projecting", () => {
  it("keeps everything with all components, and the shares add up to 1", () => {
    const X = randomData(3, 30, 4);
    for (const standardise of [false, true]) {
      const m = fitPca(X, 4, standardise);
      expect(m.explained.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
      X.slice(0, 5).forEach((x) => reconstruct(m, project(m, x)).forEach((v, j) => expect(v).toBeCloseTo(x[j], 8)));
    }
  });

  it("the projections onto a component have that component's eigenvalue as their variance", () => {
    const X = randomData(4, 40, 3);
    const m = fitPca(X);
    const z = X.map((x) => project(m, x));
    m.values.forEach((v, i) => expect(z.reduce((s, r) => s + r[i] ** 2, 0) / (X.length - 1)).toBeCloseTo(v, 8));
  });
});

describe("the body measurements", () => {
  it("most spread and least lost are the same direction, and the two always add up", () => {
    const e = symmetricEigen(BODY_COV);
    const pc1 = angleOf(e.vectors[0]);
    const stats = Array.from({ length: 180 }, (_, d) => lineStats(d));
    stats.forEach((s) => expect(s.along + s.across).toBeCloseTo(BODY_COV[0][0] + BODY_COV[1][1], 8));
    const best = stats.reduce((b, s, d) => (s.along > stats[b].along ? d : b), 0);
    expect(Math.abs(best - pc1)).toBeLessThanOrEqual(0.5);
    expect(lineStats(pc1).along).toBeCloseTo(e.values[0], 8);
    expect(e.values[0] / (e.values[0] + e.values[1])).toBeGreaterThan(0.9);
  });

  it("the stepper centres, iterates to PC1 and projects", () => {
    const steps = buildPcaSteps();
    assertStepInvariants(steps);
    const phases = steps.map((s) => s.phase);
    expect(phases.slice(0, 3)).toEqual(["centre", "centre", "covariance"]);
    expect(phases.slice(-3)).toEqual(["component", "component", "project"]);
    expect(phases.filter((p) => p === "iterate").length).toBeGreaterThanOrEqual(3);
    const pc1 = symmetricEigen(BODY_COV).vectors[0];
    const final = steps.at(-1)!;
    expect(Math.abs(dot(final.found[0].v, pc1))).toBeCloseTo(1, 6);
    expect(dot(final.found[0].v, final.found[1].v)).toBeCloseTo(0, 10);
    expect(final.projected).toBe(true);
    expect(BODIES.map(bodyVec)).toHaveLength(40);
  });
});

describe("the school scores", () => {
  it("raw units: reading's big numbers take over PC1", () => {
    const pc1 = SCORE_PCA.raw.components[0];
    expect(Math.abs(pc1[5])).toBeGreaterThan(0.9);
    expect(SCORE_PCA.raw.explained[0]).toBeGreaterThan(0.7);
  });

  it("standardised: PC1 is overall ability, PC2 is science against humanities", () => {
    const [pc1, pc2] = SCORE_PCA.standard.components;
    pc1.forEach((w) => expect(w).toBeGreaterThan(0.25));
    const sci = Math.sign(pc2[0]);
    [0, 1, 2].forEach((i) => expect(Math.sign(pc2[i])).toBe(sci));
    [3, 4, 5].forEach((i) => expect(Math.sign(pc2[i])).toBe(-sci));
    expect(SCORE_PCA.standard.explained[0] + SCORE_PCA.standard.explained[1]).toBeGreaterThan(0.85);
  });
});

describe("the digits", () => {
  it("more components rebuild new digits better, and 40 keep over 90% of the variance", () => {
    const { model, test } = digitData();
    expect(model.explained.reduce((a, b) => a + b, 0)).toBeGreaterThan(0.9);
    const err = (k: number) => test.reduce((s, t) => s + reconstructionError(model, t.pixels, k), 0);
    expect(err(5)).toBeLessThan(err(0));
    expect(err(20)).toBeLessThan(err(5));
    expect(err(40)).toBeLessThan(err(20));
  });
});
