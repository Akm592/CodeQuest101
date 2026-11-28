// Convolutional neural networks for the CNN page: convolution with stride and
// padding (and a step-by-step run of it), ReLU, pooling, the classic 3×3
// kernels, and a tiny CNN trained on 16×16 digits next to a dense network of
// similar size, so the page can compare them honestly.
//
// "Convolution" here is what every deep-learning library computes:
// cross-correlation, out[i][j] = Σ kernel[a][b] · in[i·s + a − p][j·s + b − p],
// with the kernel not flipped.

import type { BaseStep } from "../algorithms/types";
import { DIGIT_SIZE, makeDigits } from "./pca";
import { gaussian, seededRng } from "./random";

export type Grid = number[][];

export const zeros = (h: number, w: number): Grid => Array.from({ length: h }, () => new Array<number>(w).fill(0));
export const toGrid = (flat: readonly number[], size: number): Grid => Array.from({ length: size }, (_, r) => flat.slice(r * size, r * size + size));
export const flatten = (g: Grid) => g.flat();

/** Output side length: ⌊(n + 2p − k) / s⌋ + 1. */
export const outSize = (n: number, k: number, stride = 1, pad = 0) => Math.floor((n + 2 * pad - k) / stride) + 1;

export function conv2d(input: Grid, kernel: Grid, stride = 1, pad = 0, bias = 0): Grid {
  const H = input.length;
  const W = input[0].length;
  const k = kernel.length;
  const oh = outSize(H, k, stride, pad);
  const ow = outSize(W, k, stride, pad);
  const out = zeros(Math.max(0, oh), Math.max(0, ow));
  for (let i = 0; i < oh; i++)
    for (let j = 0; j < ow; j++) {
      let s = bias;
      for (let a = 0; a < k; a++) {
        const r = i * stride + a - pad;
        if (r < 0 || r >= H) continue;
        for (let b = 0; b < k; b++) {
          const c = j * stride + b - pad;
          if (c >= 0 && c < W) s += kernel[a][b] * input[r][c];
        }
      }
      out[i][j] = s;
    }
  return out;
}

export const relu = (g: Grid): Grid => g.map((row) => row.map((v) => Math.max(0, v)));

export type PoolKind = "max" | "average";

export function pool(g: Grid, kind: PoolKind = "max", size = 2): Grid {
  const oh = Math.floor(g.length / size);
  const ow = Math.floor((g[0]?.length ?? 0) / size);
  const out = zeros(oh, ow);
  for (let i = 0; i < oh; i++)
    for (let j = 0; j < ow; j++) {
      let m = -Infinity;
      let s = 0;
      for (let a = 0; a < size; a++)
        for (let b = 0; b < size; b++) {
          const v = g[i * size + a][j * size + b];
          m = Math.max(m, v);
          s += v;
        }
      out[i][j] = kind === "max" ? m : s / (size * size);
    }
  return out;
}

/** Move a picture by (dx, dy) pixels, filling with 0. */
export function shift(g: Grid, dx: number, dy: number): Grid {
  const H = g.length;
  const W = g[0].length;
  return Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => g[r - dy]?.[c - dx] ?? 0));
}

// ---------------------------------------------------------------------------
// Kernels people have used by hand for decades.

export type KernelKey = "vertical" | "horizontal" | "diagonal" | "blur" | "sharpen" | "outline";
export const KERNELS: Record<KernelKey, { label: string; grid: Grid; note: string }> = {
  vertical: {
    label: "Vertical edges",
    grid: [
      [1, 0, -1],
      [2, 0, -2],
      [1, 0, -1],
    ],
    note: "The Sobel filter: positive where ink ends going right (a left-to-right drop), negative where it starts. Flat areas cancel to 0.",
  },
  horizontal: {
    label: "Horizontal edges",
    grid: [
      [1, 2, 1],
      [0, 0, 0],
      [-1, -2, -1],
    ],
    note: "The same Sobel filter turned on its side: it lights up the tops and bottoms of strokes.",
  },
  diagonal: {
    label: "Diagonal",
    grid: [
      [2, 1, 0],
      [1, 0, -1],
      [0, -1, -2],
    ],
    note: "Responds to edges running from bottom left to top right, such as the slanted stroke of a 7.",
  },
  blur: {
    label: "Blur",
    grid: [
      [1 / 9, 1 / 9, 1 / 9],
      [1 / 9, 1 / 9, 1 / 9],
      [1 / 9, 1 / 9, 1 / 9],
    ],
    note: "Every output is the average of a 3×3 patch: the picture gets softer. All weights positive, so nothing cancels.",
  },
  sharpen: {
    label: "Sharpen",
    grid: [
      [0, -1, 0],
      [-1, 5, -1],
      [0, -1, 0],
    ],
    note: "The centre pixel minus its neighbours, plus itself: differences get exaggerated, so edges look crisper.",
  },
  outline: {
    label: "Outline",
    grid: [
      [-1, -1, -1],
      [-1, 8, -1],
      [-1, -1, -1],
    ],
    note: "The weights add up to 0, so a flat patch (all ink or all blank) gives 0 and only the outline survives.",
  },
};
export const KERNEL_KEYS = Object.keys(KERNELS) as KernelKey[];

// ---------------------------------------------------------------------------
// Convolution, one output cell at a time.

export interface ConvStep extends BaseStep {
  phase: "start" | "slide" | "done";
  /** Output cell being computed. */
  row: number;
  col: number;
  /** Top-left of the window in padded-input coordinates. */
  top: number;
  left: number;
  products: Grid;
  sum: number;
  output: (number | null)[][];
}

/** A small picture with a bright vertical bar, for stepping through by hand. */
export const STEP_INPUT: Grid = [
  [0, 0, 1, 1, 0, 0],
  [0, 0, 1, 1, 0, 0],
  [0, 0, 1, 1, 0, 0],
  [0, 1, 1, 1, 1, 0],
  [0, 0, 1, 1, 0, 0],
  [0, 0, 1, 1, 0, 0],
];

export function buildConvSteps(input: Grid, kernel: Grid, stride = 1, pad = 0): ConvStep[] {
  const H = input.length;
  const k = kernel.length;
  const n = outSize(H, k, stride, pad);
  const output: (number | null)[][] = Array.from({ length: Math.max(0, n) }, () => new Array(Math.max(0, n)).fill(null));
  const at = (r: number, c: number) => input[r - pad]?.[c - pad] ?? 0;
  const steps: ConvStep[] = [
    {
      phase: "start",
      row: -1,
      col: -1,
      top: 0,
      left: 0,
      products: zeros(k, k),
      sum: 0,
      output: output.map((r) => [...r]),
      explanation: `A ${H}×${H} input${pad ? ` padded with ${pad} ring${pad > 1 ? "s" : ""} of zeros` : ""} and a ${k}×${k} kernel, moving ${stride} pixel${stride > 1 ? "s" : ""} at a time: the output is (${H} + 2·${pad} − ${k}) ÷ ${stride} + 1 = ${n} wide.`,
    },
  ];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const top = i * stride;
      const left = j * stride;
      const products = kernel.map((row, a) => row.map((w, b) => w * at(top + a, left + b)));
      const sum = products.flat().reduce((s, v) => s + v, 0);
      output[i][j] = sum;
      const lit = products.flat().filter((v) => v !== 0).length;
      steps.push({
        phase: "slide",
        row: i,
        col: j,
        top,
        left,
        products,
        sum,
        output: output.map((r) => [...r]),
        explanation: `Output (${i + 1}, ${j + 1}): lay the kernel over the window, multiply each pair and add up. ${lit === 0 ? "Every product is 0 here, so the output is 0." : `${lit} of the ${k * k} products are non-zero; they add up to ${+sum.toFixed(2)}.`}`,
      });
    }
  steps.push({
    phase: "done",
    row: -1,
    col: -1,
    top: 0,
    left: 0,
    products: zeros(k, k),
    sum: 0,
    output: output.map((r) => [...r]),
    done: true,
    explanation: `Done: ${n * n} outputs, each from the same ${k * k} weights. That re-use of one small kernel everywhere is what makes a layer convolutional.`,
  });
  return steps;
}

// ---------------------------------------------------------------------------
// A tiny CNN: conv (F filters, 3×3, no padding) → ReLU → 2×2 max pool → dense → softmax.

export const N_CLASSES = 10;
export const FILTERS = 6;
const K = 3;
const CONV_OUT = DIGIT_SIZE - K + 1; // 14
const POOLED = CONV_OUT / 2; // 7
export const FEATURES = FILTERS * POOLED * POOLED; // 294

export interface Cnn {
  filters: Grid[];
  fBias: number[];
  W: number[][]; // 10 × FEATURES
  b: number[];
}

export interface CnnTrace {
  maps: Grid[]; // after ReLU, 14×14
  pooled: Grid[]; // 7×7
  probs: number[];
}

export function initCnn(seed = 1): Cnn {
  const rng = seededRng(seed);
  return {
    filters: Array.from({ length: FILTERS }, () => Array.from({ length: K }, () => Array.from({ length: K }, () => gaussian(rng) * Math.sqrt(2 / 9)))),
    fBias: new Array(FILTERS).fill(0),
    W: Array.from({ length: N_CLASSES }, () => Array.from({ length: FEATURES }, () => gaussian(rng) * Math.sqrt(1 / FEATURES))),
    b: new Array(N_CLASSES).fill(0),
  };
}

export function softmax(z: readonly number[]) {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

export function cnnForward(m: Cnn, img: Grid): CnnTrace {
  const maps = m.filters.map((f, i) => relu(conv2d(img, f, 1, 0, m.fBias[i])));
  const pooled = maps.map((g) => pool(g, "max"));
  const x = pooled.flatMap((g) => g.flat());
  const z = m.W.map((row, c) => row.reduce((s, w, i) => s + w * x[i], m.b[c]));
  return { maps, pooled, probs: softmax(z) };
}

export const predict = (probs: readonly number[]) => probs.indexOf(Math.max(...probs));

/** Gradients of the cross-entropy loss for one example. */
export function cnnGrad(m: Cnn, img: Grid, label: number) {
  const pre = m.filters.map((f, i) => conv2d(img, f, 1, 0, m.fBias[i]));
  const maps = pre.map((g) => relu(g));
  const pooled = maps.map((g) => pool(g, "max"));
  const x = pooled.flatMap((g) => g.flat());
  const z = m.W.map((row, c) => row.reduce((s, w, i) => s + w * x[i], m.b[c]));
  const p = softmax(z);
  const dz = p.map((v, c) => v - (c === label ? 1 : 0));
  const dW = dz.map((d) => x.map((xi) => d * xi));
  const dx = new Array<number>(FEATURES).fill(0);
  for (let c = 0; c < N_CLASSES; c++) if (dz[c]) for (let i = 0; i < FEATURES; i++) dx[i] += dz[c] * m.W[c][i];
  const dFilters = m.filters.map(() => zeros(K, K));
  const dFBias = new Array<number>(FILTERS).fill(0);
  for (let f = 0; f < FILTERS; f++)
    for (let i = 0; i < POOLED; i++)
      for (let j = 0; j < POOLED; j++) {
        const g = dx[f * POOLED * POOLED + i * POOLED + j];
        if (!g) continue;
        // Max pool passes the gradient to the winning cell only; ReLU only where it was positive.
        let br = 2 * i;
        let bc = 2 * j;
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) if (maps[f][2 * i + a][2 * j + b] > maps[f][br][bc]) [br, bc] = [2 * i + a, 2 * j + b];
        if (pre[f][br][bc] <= 0) continue;
        dFBias[f] += g;
        for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) dFilters[f][a][b] += g * img[br + a][bc + b];
      }
  return { dFilters, dFBias, dW, db: dz, loss: -Math.log(Math.max(p[label], 1e-12)) };
}

export interface Example {
  digit: number;
  img: Grid;
}

export function makeExamples(seed: number, perDigit: number): Example[] {
  return makeDigits(seed, perDigit).map((d) => ({ digit: d.digit, img: toGrid(d.pixels, DIGIT_SIZE) }));
}

/** Move every picture by a random whole number of pixels, up to `k` each way, as real scans would be. */
export function wander(data: Example[], seed: number, k: number): Example[] {
  const r = seededRng(seed);
  return data.map((e) => ({ ...e, img: shift(e.img, Math.floor(r() * (2 * k + 1)) - k, Math.floor(r() * (2 * k + 1)) - k) }));
}

/** The page's training data: 50 of each digit to learn from, 20 of each to test on, all wandering up to 3 pixels. */
export const TRAIN_SPEC = { seed: 101, perDigit: 50, wanderSeed: 5, testSeed: 202, testPerDigit: 20, testWanderSeed: 9, wander: 3, epochs: 12 };
let dataCache: { train: Example[]; test: Example[] } | null = null;
export function trainingData() {
  if (!dataCache) {
    const s = TRAIN_SPEC;
    dataCache = { train: wander(makeExamples(s.seed, s.perDigit), s.wanderSeed, s.wander), test: wander(makeExamples(s.testSeed, s.testPerDigit), s.testWanderSeed, s.wander) };
  }
  return dataCache;
}

/**
 * Measured, not assumed: test accuracy on 400 wandering digits after 15 epochs
 * on the 500 above, for the CNN and two dense networks. cnn.test.ts re-runs
 * the training and checks these numbers.
 */
export const COMPARISON = {
  testPerDigit: 40,
  epochs: 15,
  rows: [
    { name: "Tiny CNN", hidden: 0, accuracy: 0.8775 },
    { name: "Dense, 12 hidden", hidden: 12, accuracy: 0.735 },
    { name: "Dense, 32 hidden", hidden: 32, accuracy: 0.9125 },
  ],
};

export interface CnnTrainer {
  /** Run one more pass over the training set; returns the model and mean loss of that pass. */
  epoch(): { model: Cnn; loss: number };
  readonly model: Cnn;
}

/** Mini-batch SGD with momentum, one epoch at a time, so a page can train without freezing. */
export function makeCnnTrainer(train: Example[], seed = 1, lr = 0.05, batch = 20): CnnTrainer {
  let m = initCnn(seed);
  const rng = seededRng(seed + 7);
  const vel = { filters: m.filters.map(() => zeros(K, K)), fBias: new Array(FILTERS).fill(0), W: m.W.map((r) => r.map(() => 0)), b: new Array(N_CLASSES).fill(0) };
  const idx = train.map((_, i) => i);
  return {
    get model() {
      return m;
    },
    epoch() {
      for (let i = idx.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
      let total = 0;
      for (let s = 0; s < idx.length; s += batch) {
        const part = idx.slice(s, s + batch);
        const acc = { filters: m.filters.map(() => zeros(K, K)), fBias: new Array(FILTERS).fill(0), W: m.W.map((r) => r.map(() => 0)), b: new Array(N_CLASSES).fill(0) };
        for (const i of part) {
          const g = cnnGrad(m, train[i].img, train[i].digit);
          total += g.loss;
          for (let f = 0; f < FILTERS; f++) {
            acc.fBias[f] += g.dFBias[f];
            for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) acc.filters[f][a][b] += g.dFilters[f][a][b];
          }
          for (let c = 0; c < N_CLASSES; c++) {
            acc.b[c] += g.db[c];
            for (let q = 0; q < FEATURES; q++) acc.W[c][q] += g.dW[c][q];
          }
        }
        const n = part.length;
        const mu = 0.9;
        const upd = (v: number, gr: number) => mu * v - (lr * gr) / n;
        m = {
          filters: m.filters.map((f, fi) => f.map((row, a) => row.map((w, b) => w + (vel.filters[fi][a][b] = upd(vel.filters[fi][a][b], acc.filters[fi][a][b]))))),
          fBias: m.fBias.map((w, fi) => w + (vel.fBias[fi] = upd(vel.fBias[fi], acc.fBias[fi]))),
          W: m.W.map((row, c) => row.map((w, q) => w + (vel.W[c][q] = upd(vel.W[c][q], acc.W[c][q])))),
          b: m.b.map((w, c) => w + (vel.b[c] = upd(vel.b[c], acc.b[c]))),
        };
      }
      return { model: m, loss: total / idx.length };
    },
  };
}

/** Train for a number of epochs; returns the model after each one. */
export function trainCnn(train: Example[], epochs: number, seed = 1, lr = 0.05, batch = 20) {
  const t = makeCnnTrainer(train, seed, lr, batch);
  return Array.from({ length: epochs }, () => t.epoch());
}

export function cnnAccuracy(m: Cnn, data: Example[]) {
  return data.filter((d) => predict(cnnForward(m, d.img).probs) === d.digit).length / data.length;
}

// ---------------------------------------------------------------------------
// The dense comparison: one hidden layer of H units on all 256 pixels.

export interface Dense {
  W1: number[][];
  b1: number[];
  W2: number[][];
  b2: number[];
}

export function denseForward(m: Dense, img: Grid) {
  const x = img.flat();
  const h = m.W1.map((row, j) => Math.max(0, row.reduce((s, w, i) => s + w * x[i], m.b1[j])));
  return softmax(m.W2.map((row, c) => row.reduce((s, w, j) => s + w * h[j], m.b2[c])));
}

export function trainDense(train: Example[], epochs: number, hidden: number, seed = 1, lr = 0.05, batch = 20): Dense {
  const rng = seededRng(seed);
  const D = DIGIT_SIZE * DIGIT_SIZE;
  let m: Dense = {
    W1: Array.from({ length: hidden }, () => Array.from({ length: D }, () => gaussian(rng) * Math.sqrt(2 / D))),
    b1: new Array(hidden).fill(0),
    W2: Array.from({ length: N_CLASSES }, () => Array.from({ length: hidden }, () => gaussian(rng) * Math.sqrt(1 / hidden))),
    b2: new Array(N_CLASSES).fill(0),
  };
  const vel = { W1: m.W1.map((r) => r.map(() => 0)), b1: m.b1.map(() => 0), W2: m.W2.map((r) => r.map(() => 0)), b2: m.b2.map(() => 0) };
  const idx = train.map((_, i) => i);
  const shuffle = seededRng(seed + 7);
  for (let e = 0; e < epochs; e++) {
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(shuffle() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    for (let s = 0; s < idx.length; s += batch) {
      const part = idx.slice(s, s + batch);
      const g = { W1: m.W1.map((r) => r.map(() => 0)), b1: m.b1.map(() => 0), W2: m.W2.map((r) => r.map(() => 0)), b2: m.b2.map(() => 0) };
      for (const i of part) {
        const x = train[i].img.flat();
        const pre = m.W1.map((row, j) => row.reduce((s2, w, q) => s2 + w * x[q], m.b1[j]));
        const h = pre.map((v) => Math.max(0, v));
        const p = softmax(m.W2.map((row, c) => row.reduce((s2, w, j) => s2 + w * h[j], m.b2[c])));
        const dz = p.map((v, c) => v - (c === train[i].digit ? 1 : 0));
        const dh = h.map((_, j) => (pre[j] > 0 ? dz.reduce((s2, d, c) => s2 + d * m.W2[c][j], 0) : 0));
        for (let c = 0; c < N_CLASSES; c++) {
          g.b2[c] += dz[c];
          for (let j = 0; j < hidden; j++) g.W2[c][j] += dz[c] * h[j];
        }
        for (let j = 0; j < hidden; j++) {
          if (!dh[j]) continue;
          g.b1[j] += dh[j];
          for (let q = 0; q < D; q++) g.W1[j][q] += dh[j] * x[q];
        }
      }
      const n = part.length;
      const mu = 0.9;
      const upd = (v: number, gr: number) => mu * v - (lr * gr) / n;
      m = {
        W1: m.W1.map((row, j) => row.map((w, q) => w + (vel.W1[j][q] = upd(vel.W1[j][q], g.W1[j][q])))),
        b1: m.b1.map((w, j) => w + (vel.b1[j] = upd(vel.b1[j], g.b1[j]))),
        W2: m.W2.map((row, c) => row.map((w, j) => w + (vel.W2[c][j] = upd(vel.W2[c][j], g.W2[c][j])))),
        b2: m.b2.map((w, c) => w + (vel.b2[c] = upd(vel.b2[c], g.b2[c]))),
      };
    }
  }
  return m;
}

export function denseAccuracy(m: Dense, data: Example[]) {
  return data.filter((d) => predict(denseForward(m, d.img)) === d.digit).length / data.length;
}

export const cnnParams = () => FILTERS * (K * K + 1) + N_CLASSES * (FEATURES + 1);
export const denseParams = (hidden: number) => hidden * (DIGIT_SIZE * DIGIT_SIZE + 1) + N_CLASSES * (hidden + 1);
