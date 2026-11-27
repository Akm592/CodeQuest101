import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  accuracy,
  boundaryAt,
  buildTrainSteps,
  countAt,
  features,
  fitNewton,
  gradient,
  KEEN,
  linearFit,
  logit,
  logLoss,
  makePoints,
  predict,
  score,
  sigmoid,
  STUDENTS,
  studentsXY,
  type Dataset2Key,
} from "./logistic";

describe("the sigmoid", () => {
  it("maps 0 to a half, is symmetric, and undoes logit", () => {
    expect(sigmoid(0)).toBe(0.5);
    for (const z of [-7, -2, -0.3, 0.8, 4]) {
      expect(sigmoid(z) + sigmoid(-z)).toBeCloseTo(1, 12);
      expect(logit(sigmoid(z))).toBeCloseTo(z, 9);
    }
  });

  it("stays finite for huge scores", () => {
    expect(sigmoid(1000)).toBe(1);
    expect(sigmoid(-1000)).toBe(0);
  });
});

describe("the gradient", () => {
  it("matches finite differences of the log-loss", () => {
    const pts = makePoints("overlap");
    const X = pts.map((p) => features(p, true));
    const y = pts.map((p) => p.label);
    const m = { w: [0.3, -0.2, 0.01], b: -0.4 };
    const g = gradient(m, X, y);
    const h = 1e-6;
    m.w.forEach((_, j) => {
      const up = { ...m, w: m.w.map((w, k) => (k === j ? w + h : w)) };
      const down = { ...m, w: m.w.map((w, k) => (k === j ? w - h : w)) };
      expect(g.w[j]).toBeCloseTo((logLoss(up, X, y) - logLoss(down, X, y)) / (2 * h), 5);
    });
    expect(g.b).toBeCloseTo((logLoss({ ...m, b: m.b + h }, X, y) - logLoss({ ...m, b: m.b - h }, X, y)) / (2 * h), 5);
  });
});

describe("the exact fit", () => {
  it("is a minimum: the predicted probabilities add up to the number of positives", () => {
    const { X, y } = studentsXY(STUDENTS);
    const m = fitNewton(X, y);
    const g = gradient(m, X, y);
    expect(Math.abs(g.b)).toBeLessThan(1e-8);
    expect(X.reduce((s, x) => s + predict(m, x), 0)).toBeCloseTo(y.reduce<number>((s, v) => s + v, 0), 6);
  });

  it("barely moves for the keen students, while a straight line is dragged past them", () => {
    const before = studentsXY(STUDENTS);
    const after = studentsXY([...STUDENTS, ...KEEN]);
    const m0 = fitNewton(before.X, before.y);
    const m1 = fitNewton(after.X, after.y);
    expect(Math.abs(-m1.b / m1.w[0] - -m0.b / m0.w[0])).toBeLessThan(0.05);
    const l0 = linearFit(STUDENTS);
    const l1 = linearFit([...STUDENTS, ...KEEN]);
    expect((0.5 - l1.intercept) / l1.slope - (0.5 - l0.intercept) / l0.slope).toBeGreaterThan(0.6);
    // The straight line leaves [0, 1]: a "probability" below 0 and above 1.
    expect(l0.intercept).toBeLessThan(0);
    expect(l0.intercept + 10 * l0.slope).toBeGreaterThan(1);
    expect(accuracy(m1, after.X, after.y)).toBeGreaterThan(after.X.filter((x, i) => (l1.slope * x[0] + l1.intercept >= 0.5 ? 1 : 0) === after.y[i]).length / after.X.length);
  });
});

describe("the stepper", () => {
  const cases: [Dataset2Key, boolean][] = [
    ["overlap", false],
    ["separable", false],
    ["ring", false],
    ["ring", true],
  ];

  it("starts at 0.5 everywhere, goes predict → gradient → update, and never raises the loss", () => {
    for (const [key, sq] of cases) {
      const steps = buildTrainSteps(makePoints(key), sq);
      assertStepInvariants(steps);
      expect(steps.slice(0, 4).map((s) => s.phase)).toEqual(["init", "predict", "gradient", "update"]);
      expect(steps[0].probs.every((p) => p === 0.5)).toBe(true);
      expect(steps[0].loss).toBeCloseTo(Math.LN2, 12);
      const losses = steps.at(-1)!.losses;
      losses.forEach((v, i) => i && expect(v).toBeLessThanOrEqual(losses[i - 1] + 1e-12));
    }
  });

  it("reports the model in original units", () => {
    const pts = makePoints("overlap");
    const last = buildTrainSteps(pts).at(-1)!;
    pts.forEach((p, i) => expect(predict(last.model, features(p, false))).toBeCloseTo(last.probs[i], 9));
  });

  it("can't split the ring with a line, but can with x² + y²", () => {
    expect(buildTrainSteps(makePoints("ring")).at(-1)!.acc).toBeLessThan(0.75);
    expect(buildTrainSteps(makePoints("ring"), true).at(-1)!.acc).toBe(1);
    expect(buildTrainSteps(makePoints("separable")).at(-1)!.acc).toBe(1);
  });
});

describe("the boundary", () => {
  it("is where the score equals the target, for lines and circles", () => {
    const line = { w: [1.2, -0.7], b: -1 };
    const b1 = boundaryAt(line, 0.4);
    expect(b1.kind).toBe("line");
    if (b1.kind === "line") {
      const x = 3;
      const y = -(b1.a * x + b1.c) / b1.b;
      expect(score(line, [x, y])).toBeCloseTo(0.4, 12);
    }
    const ring = { w: [2, 2, -0.2], b: -8 };
    const b2 = boundaryAt(ring);
    expect(b2.kind).toBe("circle");
    if (b2.kind === "circle") {
      for (const a of [0, 1, 2.5]) {
        const p = { x: b2.cx + b2.r * Math.cos(a), y: b2.cy + b2.r * Math.sin(a) };
        expect(score(ring, features(p, true))).toBeCloseTo(0, 9);
      }
    }
  });

  it("counts every point once at any threshold", () => {
    const c = countAt([0.1, 0.6, 0.9, 0.4], [0, 0, 1, 1], 0.5);
    expect(c).toEqual({ tp: 1, fp: 1, fn: 1, tn: 1 });
  });
});
