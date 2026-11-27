import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  accuracyAt,
  buildKnnSteps,
  classify,
  dimensionStats,
  DIMENSIONS,
  distance,
  PLAY,
  PLAY_TEST,
  peopleAccuracy,
  rank,
  vote,
  xy,
} from "./knn";

describe("distances", () => {
  it("measures straight-line and grid distance", () => {
    expect(distance([0, 0], [3, 4], "euclidean")).toBe(5);
    expect(distance([0, 0], [3, 4], "manhattan")).toBe(7);
    expect(distance([1, 2, 3], [1, 2, 3], "euclidean")).toBe(0);
  });

  it("ranks every other point once, nearest first", () => {
    const P = PLAY.map(xy);
    const r = rank([5, 5], P, PLAY.map((p) => p.label), "euclidean");
    expect(r).toHaveLength(PLAY.length);
    r.forEach((n, i) => i && expect(n.dist).toBeGreaterThanOrEqual(r[i - 1].dist));
    expect(rank([5, 5], P, PLAY.map((p) => p.label), "euclidean", 3).some((n) => n.index === 3)).toBe(false);
  });
});

describe("voting", () => {
  it("takes the majority, and breaks ties by the nearest tied point", () => {
    const n = (label: number, dist: number, index = 0) => ({ label, dist, index });
    expect(vote([n(0, 1), n(1, 2), n(1, 3)], 3, false).winner).toBe(1);
    expect(vote([n(1, 1), n(0, 2), n(0, 3), n(1, 4)], 3, false).winner).toBe(1);
    // Weighted: one very close point outvotes two far ones.
    expect(vote([n(2, 0.1), n(0, 3), n(0, 3)], 3, true).winner).toBe(2);
  });

  it("with k = 1 repeats the nearest point's label", () => {
    const P = PLAY.map(xy);
    const L = PLAY.map((p) => p.label);
    PLAY.forEach((p) => expect(classify(xy(p), P, L, 1, "euclidean").winner).toBe(p.label));
  });
});

describe("the story the page tells", () => {
  it("k = 1 is perfect on its own training data but worse on new data than a middle k", () => {
    expect(accuracyAt(1, PLAY, PLAY)).toBe(1);
    const test = (k: number) => accuracyAt(k, PLAY, PLAY_TEST);
    expect(test(9)).toBeGreaterThan(test(1) + 0.05);
    // k = all points just predicts the biggest class.
    expect(test(PLAY.length - 1)).toBeLessThan(test(9) - 0.2);
  });

  it("scaling rescues the age/income data", () => {
    for (const k of [1, 5, 15]) expect(peopleAccuracy(k, true)).toBeGreaterThan(peopleAccuracy(k, false) + 0.2);
  });

  it("distances bunch up as dimensions grow", () => {
    const ratios = DIMENSIONS.map((d) => dimensionStats(d).ratio);
    expect(ratios[0]).toBeLessThan(0.05);
    expect(ratios.at(-1)!).toBeGreaterThan(0.8);
    expect(ratios[1]).toBeLessThan(ratios.at(-2)!);
  });
});

describe("the stepper", () => {
  it("measures, sorts, picks k neighbours in order and votes", () => {
    for (const k of [1, 4, 7]) {
      for (const metric of ["euclidean", "manhattan"] as const) {
        const steps = buildKnnSteps([4.2, 5.1], PLAY, k, metric, k === 4);
        assertStepInvariants(steps);
        expect(steps.map((s) => s.phase)).toEqual(["query", "measure", "sort", ...new Array(k).fill("neighbour"), "vote"]);
        const last = steps.at(-1)!;
        expect(last.chosen).toHaveLength(k);
        expect(last.winner).toBe(classify([4.2, 5.1], PLAY.map(xy), PLAY.map((p) => p.label), k, metric, k === 4).winner);
        const far = Math.max(...last.chosen.map((c) => c.dist));
        expect(last.dists!.filter((d) => d < far)).toHaveLength(last.chosen.filter((c) => c.dist < far).length);
      }
    }
  });
});
