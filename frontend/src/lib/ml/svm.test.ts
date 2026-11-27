import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  accuracy,
  buildSvmTrainSteps,
  cAt,
  decision,
  fitSvm,
  gammaAt,
  HARD_C,
  hingeLoss,
  marginWidth,
  PLAY,
  RING,
  RING_TEST,
  SOFT,
  SOFT_TEST,
  streetAt,
  supportVectors,
  type SvmPoint,
  xy,
} from "./svm";

const pts = (rows: number[][]): SvmPoint[] => rows.map(([x, y, label]) => ({ x, y, label }));

describe("the solver", () => {
  it("solves the page's worked example exactly", () => {
    const m = fitSvm(pts([[1, 2, -1], [2, 1, -1], [3, 4, 1], [4, 3, 1]]), HARD_C);
    expect(m.w![0]).toBeCloseTo(0.5, 6);
    expect(m.w![1]).toBeCloseTo(0.5, 6);
    expect(m.b).toBeCloseTo(-2.5, 6);
    expect(marginWidth(m)).toBeCloseTo(2 * Math.SQRT2, 6);
  });

  it("satisfies the optimality conditions on the playground", () => {
    const m = fitSvm(PLAY, HARD_C);
    expect(accuracy(m, PLAY)).toBe(1);
    // Σ α y = 0, every point at y·f ≥ 1, and support vectors exactly on the edge.
    expect(m.alpha.reduce((s, a, i) => s + a * m.labels[i], 0)).toBeCloseTo(0, 8);
    PLAY.forEach((p, i) => {
      const yf = p.label * decision(m, xy(p));
      expect(yf).toBeGreaterThan(1 - 1e-3);
      if (m.alpha[i] > 1e-7) expect(yf).toBeCloseTo(1, 3);
    });
  });

  it("the widest street over all directions is the SVM's", () => {
    const m = fitSvm(PLAY, HARD_C);
    let best = { half: -Infinity, deg: 0 };
    for (let d = 0; d < 360; d += 0.1) {
      const s = streetAt(d, PLAY);
      if (s.half > best.half) best = { half: s.half, deg: d };
    }
    expect(2 * best.half).toBeCloseTo(marginWidth(m), 2);
    expect(Math.abs(best.deg - (Math.atan2(m.w![1], m.w![0]) * 180) / Math.PI)).toBeLessThan(0.2);
  });

  it("only support vectors matter: dropping another point changes nothing", () => {
    const m = fitSvm(PLAY, HARD_C);
    const sv = new Set(supportVectors(m));
    const other = PLAY.findIndex((_, i) => !sv.has(i));
    const m2 = fitSvm(PLAY.filter((_, i) => i !== other), HARD_C);
    expect(m2.w![0]).toBeCloseTo(m.w![0], 4);
    expect(m2.b).toBeCloseTo(m.b, 3);
    const m3 = fitSvm(PLAY.filter((_, i) => i !== [...sv][0]), HARD_C);
    expect(marginWidth(m3)).toBeGreaterThan(marginWidth(m) + 0.05);
  });
});

describe("the story the page tells", () => {
  it("small C: wide street, many support vectors; large C: narrow street and worse on new points", () => {
    const small = fitSvm(SOFT, cAt(0));
    const big = fitSvm(SOFT, cAt(40));
    expect(marginWidth(small)).toBeGreaterThan(3 * marginWidth(big));
    expect(supportVectors(small).length).toBeGreaterThan(supportVectors(big).length);
    expect(accuracy(small, SOFT_TEST)).toBeGreaterThan(accuracy(big, SOFT_TEST));
  });

  it("no straight line fits the ring, a kernel does, and a huge γ starts memorising", () => {
    expect(accuracy(fitSvm(RING, 1), RING_TEST)).toBeLessThan(0.75);
    expect(accuracy(fitSvm(RING, 1, { name: "poly", gamma: 1, degree: 2 }), RING_TEST)).toBeGreaterThan(0.9);
    const rbf = (pos: number) => fitSvm(RING, 10, { name: "rbf", gamma: gammaAt(pos), degree: 1 });
    expect(accuracy(rbf(16), RING_TEST)).toBeGreaterThan(0.95);
    expect(supportVectors(rbf(40)).length).toBeGreaterThan(2 * supportVectors(rbf(16)).length);
  });
});

describe("the stepper", () => {
  it("lowers the hinge loss and lands near the exact answer", () => {
    const steps = buildSvmTrainSteps();
    assertStepInvariants(steps);
    expect(steps[0].phase).toBe("init");
    expect(steps.at(-1)!.phase).toBe("done");
    const last = steps.at(-1)!;
    expect(last.loss).toBeLessThan(steps[0].loss / 20);
    const exact = fitSvm(PLAY, 1 / (PLAY.length * 0.02));
    const ang = (w: number[]) => (Math.atan2(w[1], w[0]) * 180) / Math.PI;
    expect(Math.abs(ang(last.w) - ang(exact.w!))).toBeLessThan(1.5);
    expect(accuracy({ ...exact, w: last.w, b: last.b }, PLAY)).toBe(1);
    expect(hingeLoss(last.w, last.b, PLAY)).toBeCloseTo(last.loss, 10);
  });
});
