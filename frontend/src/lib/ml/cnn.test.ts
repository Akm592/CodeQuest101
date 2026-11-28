import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  buildConvSteps,
  cnnGrad,
  cnnAccuracy,
  cnnForward,
  cnnParams,
  COMPARISON,
  conv2d,
  denseAccuracy,
  denseParams,
  initCnn,
  KERNEL_KEYS,
  KERNELS,
  makeCnnTrainer,
  makeExamples,
  outSize,
  pool,
  shift,
  STEP_INPUT,
  TRAIN_SPEC,
  trainCnn,
  trainDense,
  trainingData,
  wander,
  type Grid,
} from "./cnn";
import { seededRng } from "./random";

const randomGrid = (rng: () => number, h: number, w = h): Grid => Array.from({ length: h }, () => Array.from({ length: w }, () => Math.round((rng() * 4 - 2) * 10) / 10));

describe("convolution", () => {
  it("matches the textbook sum for every stride and padding", () => {
    const rng = seededRng(4);
    for (let t = 0; t < 40; t++) {
      const n = 3 + Math.floor(rng() * 6);
      const k = 1 + Math.floor(rng() * Math.min(3, n));
      const s = 1 + Math.floor(rng() * 2);
      const p = Math.floor(rng() * 2);
      const x = randomGrid(rng, n);
      const w = randomGrid(rng, k);
      const out = conv2d(x, w, s, p);
      const padded = Array.from({ length: n + 2 * p }, (_, r) => Array.from({ length: n + 2 * p }, (_, c) => x[r - p]?.[c - p] ?? 0));
      const size = Math.floor((n + 2 * p - k) / s) + 1;
      expect(out.length).toBe(size);
      expect(outSize(n, k, s, p)).toBe(size);
      for (let i = 0; i < size; i++)
        for (let j = 0; j < size; j++) {
          let sum = 0;
          for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) sum += w[a][b] * padded[i * s + a][j * s + b];
          expect(out[i][j]).toBeCloseTo(sum, 10);
        }
    }
  });

  it("is equivariant: moving the picture moves the feature map", () => {
    const img = makeExamples(3, 1)[4].img;
    const a = conv2d(img, KERNELS.vertical.grid);
    const b = conv2d(shift(img, 1, 0), KERNELS.vertical.grid);
    // Away from the edges, b is a moved one to the right.
    for (let i = 0; i < a.length; i++) for (let j = 1; j < a.length - 1; j++) expect(b[i][j + 1]).toBeCloseTo(a[i][j], 10);
  });

  it("has kernels that behave as their notes say", () => {
    const flat: Grid = Array.from({ length: 5 }, () => new Array(5).fill(1));
    expect(conv2d(flat, KERNELS.outline.grid)[1][1]).toBeCloseTo(0, 12);
    expect(conv2d(flat, KERNELS.vertical.grid)[1][1]).toBeCloseTo(0, 12);
    expect(conv2d(flat, KERNELS.blur.grid)[1][1]).toBeCloseTo(1, 12);
    expect(KERNEL_KEYS.every((k) => KERNELS[k].grid.length === 3)).toBe(true);
  });

  it("pools by max and by average", () => {
    const g = [
      [1, 2, 0, 0],
      [3, 4, 0, 1],
      [5, 0, 2, 2],
      [0, 0, 2, 2],
    ];
    expect(pool(g, "max")).toEqual([
      [4, 1],
      [5, 2],
    ]);
    expect(pool(g, "average")).toEqual([
      [2.5, 0.25],
      [1.25, 2],
    ]);
  });

  it("steps through every output cell and ends with the full convolution", () => {
    for (const [s, p] of [
      [1, 0],
      [2, 0],
      [1, 1],
      [2, 1],
    ]) {
      const steps = buildConvSteps(STEP_INPUT, KERNELS.vertical.grid, s, p);
      assertStepInvariants(steps, { snapshot: (st) => st.output });
      const n = outSize(6, 3, s, p);
      expect(steps).toHaveLength(n * n + 2);
      expect(steps.at(-1)!.output).toEqual(conv2d(STEP_INPUT, KERNELS.vertical.grid, s, p));
    }
  });
});

describe("the tiny CNN", () => {
  it("back-propagates the right gradients (finite differences)", () => {
    const ex = makeExamples(8, 1)[3];
    // Biases away from 0, so no blank pixel sits exactly on ReLU's corner, where a finite difference isn't a derivative.
    const m0 = { ...initCnn(3), fBias: [0.1, -0.1, 0.05, -0.05, 0.12, -0.08] };
    const lossOf = (m: typeof m0) => -Math.log(cnnForward(m, ex.img).probs[ex.digit]);
    const g = cnnGrad(m0, ex.img, ex.digit);
    const h = 1e-6;
    for (let f = 0; f < 6; f++)
      for (const [a, b] of [
        [0, 0],
        [1, 1],
        [2, 1],
      ]) {
        const bump = (d: number) => ({ ...m0, filters: m0.filters.map((F, i) => (i === f ? F.map((r, x) => r.map((v, y) => (x === a && y === b ? v + d : v))) : F)) });
        expect(g.dFilters[f][a][b]).toBeCloseTo((lossOf(bump(h)) - lossOf(bump(-h))) / (2 * h), 5);
      }
    for (let f = 0; f < 6; f++) {
      const bump = (d: number) => ({ ...m0, fBias: m0.fBias.map((v, i) => (i === f ? v + d : v)) });
      expect(g.dFBias[f]).toBeCloseTo((lossOf(bump(h)) - lossOf(bump(-h))) / (2 * h), 5);
    }
    for (const [c, q] of [
      [ex.digit, 10],
      [3, 200],
    ]) {
      const bump = (d: number) => ({ ...m0, W: m0.W.map((r, i) => (i === c ? r.map((v, j) => (j === q ? v + d : v)) : r)) });
      expect(g.dW[c][q]).toBeCloseTo((lossOf(bump(h)) - lossOf(bump(-h))) / (2 * h), 5);
    }
  });

  it("takes the first training step against the gradient", () => {
    const ex = makeExamples(8, 1).slice(0, 3);
    const m0 = initCnn(3);
    const lr = 1e-3;
    const after = makeCnnTrainer(ex, 3, lr, ex.length).epoch().model;
    const mean = (pick: (g: ReturnType<typeof cnnGrad>) => number) => ex.reduce((s, e) => s + pick(cnnGrad(m0, e.img, e.digit)), 0) / ex.length;
    expect((m0.W[3][40] - after.W[3][40]) / lr).toBeCloseTo(mean((g) => g.dW[3][40]), 8);
    expect((m0.filters[2][1][1] - after.filters[2][1][1]) / lr).toBeCloseTo(mean((g) => g.dFilters[2][1][1]), 8);
  });

  it("learns the page's wandering digits, as the page's training run shows", () => {
    const { train, test } = trainingData();
    const t = makeCnnTrainer(train);
    let acc = 0;
    for (let e = 0; e < TRAIN_SPEC.epochs; e++) acc = cnnAccuracy(t.epoch().model, test);
    expect(acc).toBeGreaterThan(0.8);
  });

  it("gives the comparison numbers the page prints", () => {
    const { train } = trainingData();
    const test = wander(makeExamples(TRAIN_SPEC.testSeed, COMPARISON.testPerDigit), TRAIN_SPEC.testWanderSeed, TRAIN_SPEC.wander);
    const got = COMPARISON.rows.map((r) =>
      r.hidden ? denseAccuracy(trainDense(train, COMPARISON.epochs, r.hidden), test) : cnnAccuracy(trainCnn(train, COMPARISON.epochs).at(-1)!.model, test),
    );
    COMPARISON.rows.forEach((r, i) => expect(got[i]).toBeCloseTo(r.accuracy, 6));
    expect(cnnParams()).toBe(3010);
    expect(denseParams(12)).toBe(3214);
    expect(denseParams(32)).toBe(8554);
  }, 60000);
});
