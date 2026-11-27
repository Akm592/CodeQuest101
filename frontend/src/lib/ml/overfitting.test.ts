import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  biasVariance,
  buildCvSteps,
  CV_DATA,
  CV_DEGREES,
  CV_K,
  errorByDegree,
  evalAt,
  fitLasso,
  fitRidge,
  foldsOf,
  lambdaAt,
  mse,
  powers,
  sample,
  TRAIN,
  VALID,
} from "./overfitting";

describe("the fits", () => {
  it("recovers an exact polynomial", () => {
    const pts = Array.from({ length: 12 }, (_, i) => ({ x: i / 11, y: 1 - 2 * (i / 11) + 3 * (i / 11) ** 3 }));
    const f = fitRidge(pts, 3);
    expect(mse(f, pts)).toBeLessThan(1e-20);
    for (const x of [0.13, 0.5, 0.97]) expect(evalAt(f, x)).toBeCloseTo(1 - 2 * x + 3 * x ** 3, 9);
  });

  it("passes through every point when there are as many coefficients as points", () => {
    expect(mse(fitRidge(TRAIN, TRAIN.length - 1), TRAIN)).toBeLessThan(1e-12);
  });

  it("ridge is the minimum of its own loss: the gradient is zero", () => {
    const lambda = 0.01;
    const f = fitRidge(TRAIN, 6, lambda);
    const g = f.coef.map((_, k) => TRAIN.reduce((s, p) => s + 2 * (evalAt(f, p.x) - p.y) * powers(p.x, 6)[k], 0) + (k ? 2 * lambda * f.coef[k] : 0));
    for (const v of g) expect(Math.abs(v)).toBeLessThan(1e-8);
  });

  it("ridge shrinks the weights as λ grows, and lasso sets some exactly to zero", () => {
    const size = (l: number) => Math.hypot(...fitRidge(TRAIN, 12, l).coef.slice(1));
    expect(size(1e-6)).toBeGreaterThan(size(1e-3));
    expect(size(1e-3)).toBeGreaterThan(size(1));
    const lasso = fitLasso(TRAIN, 12, 0.01);
    expect(lasso.coef.filter((c) => c === 0).length).toBeGreaterThan(3);
    expect(fitRidge(TRAIN, 12, 0.01).coef.filter((c) => c === 0)).toHaveLength(0);
  });

  it("lasso satisfies its optimality conditions", () => {
    const lambda = 0.05;
    const f = fitLasso(TRAIN, 8, lambda);
    f.coef.forEach((w, k) => {
      const g = TRAIN.reduce((s, p) => s + (evalAt(f, p.x) - p.y) * powers(p.x, 8)[k], 0);
      if (k === 0) expect(Math.abs(g)).toBeLessThan(1e-6);
      else if (w !== 0) expect(g + lambda * Math.sign(w)).toBeCloseTo(0, 5);
      else expect(Math.abs(g)).toBeLessThanOrEqual(lambda + 1e-6);
    });
  });
});

describe("the story the page tells", () => {
  const e = errorByDegree();
  it("training error only falls with degree, validation error is U-shaped", () => {
    e.forEach((d, i) => i && expect(d.train).toBeLessThanOrEqual(e[i - 1].train + 1e-12));
    const best = e.reduce((b, d) => (d.valid < b.valid ? d : b));
    expect(best.degree).toBeGreaterThanOrEqual(2);
    expect(best.degree).toBeLessThanOrEqual(6);
    expect(e[0].valid).toBeGreaterThan(5 * best.valid);
    expect(e[14].valid).toBeGreaterThan(100 * best.valid);
  });

  it("low degree is all bias, high degree is all variance", () => {
    const lo = biasVariance(1);
    const mid = biasVariance(3);
    const hi = biasVariance(12);
    expect(lo.bias2).toBeGreaterThan(5 * lo.variance);
    expect(hi.variance).toBeGreaterThan(10 * hi.bias2);
    expect(mid.bias2 + mid.variance).toBeLessThan(Math.min(lo.bias2 + lo.variance, hi.bias2 + hi.variance));
  });

  it("a little regularisation beats none, and too much underfits", () => {
    const v = (pos: number) => mse(fitRidge(TRAIN, 12, lambdaAt(pos)), VALID);
    expect(lambdaAt(0)).toBe(0);
    expect(v(60)).toBeLessThan(v(0) / 10);
    expect(v(100)).toBeGreaterThan(5 * v(60));
  });

  it("more data tames the same degree-12 model", () => {
    const at = (n: number) => mse(fitRidge(sample(40, n), 12), VALID);
    expect(at(15)).toBeGreaterThan(10);
    expect(at(200)).toBeLessThan(0.06);
  });
});

describe("cross-validation", () => {
  it("puts every point in exactly one fold, evenly", () => {
    const f = foldsOf(20, 5);
    for (let k = 0; k < 5; k++) expect(f.filter((x) => x === k)).toHaveLength(4);
  });

  it("scores every degree on every fold, then picks the lowest average", () => {
    const steps = buildCvSteps();
    assertStepInvariants(steps);
    expect(steps).toHaveLength(1 + CV_DEGREES.length * (CV_K + 1) + 1);
    const last = steps.at(-1)!;
    expect(last.scores.flat().every((s) => s !== null)).toBe(true);
    const means = last.means as number[];
    expect(means[last.best!]).toBe(Math.min(...means));
    expect(CV_DEGREES[last.best!]).toBe(3);
    // Each fold score is the error on points the fit never saw.
    const s = steps.find((x) => x.phase === "fold" && x.degree === 12 && x.heldOut === 2)!;
    const held = CV_DATA.filter((_, i) => s.folds[i] === 2);
    expect(mse(s.fit!, held)).toBeCloseTo(s.scores[CV_DEGREES.indexOf(12)][2]!, 12);
  });
});
