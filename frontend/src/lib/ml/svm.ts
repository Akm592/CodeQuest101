// Support vector machines for the SVM page: an exact solver (SMO) for linear
// and kernel SVMs, the "turn the street" margin for a chosen direction, a
// hinge-loss gradient-descent run for the stepper, and the datasets.
//
// Labels are −1 (teal) and +1 (amber). The decision function is
// f(x) = Σ αᵢ yᵢ K(xᵢ, x) + b, and the class is the sign of f.

import type { BaseStep } from "../algorithms/types";
import { gaussian, seededRng } from "./random";

export type Vec2 = [number, number];
export interface SvmPoint {
  x: number;
  y: number;
  /** −1 or +1 */
  label: number;
}
export type KernelName = "linear" | "poly" | "rbf";
export interface Kernel {
  name: KernelName;
  /** RBF width (bigger = more local) or polynomial scale. */
  gamma: number;
  degree: number;
}

export const LINEAR: Kernel = { name: "linear", gamma: 1, degree: 1 };

export function kernelValue(k: Kernel, a: readonly number[], b: readonly number[]) {
  if (k.name === "rbf") return Math.exp(-k.gamma * ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2));
  const d = a[0] * b[0] + a[1] * b[1];
  return k.name === "poly" ? (k.gamma * d + 1) ** k.degree : d;
}

export const xy = (p: SvmPoint): Vec2 => [p.x, p.y];

export interface SvmModel {
  kernel: Kernel;
  C: number;
  points: Vec2[];
  labels: number[];
  alpha: number[];
  b: number;
  /** Only for the linear kernel: the weight vector. */
  w?: Vec2;
}

export function decision(m: SvmModel, q: readonly number[]) {
  if (m.w) return m.w[0] * q[0] + m.w[1] * q[1] + m.b;
  let f = m.b;
  for (let i = 0; i < m.points.length; i++) if (m.alpha[i] > 0) f += m.alpha[i] * m.labels[i] * kernelValue(m.kernel, m.points[i], q);
  return f;
}

/** Indices with α > 0: the points that hold the boundary up. */
export const supportVectors = (m: SvmModel) => m.alpha.flatMap((a, i) => (a > 1e-7 ? [i] : []));

/** Width of the street (from the f = −1 line to the f = +1 line), linear kernel only. */
export const marginWidth = (m: SvmModel) => (m.w ? 2 / Math.hypot(m.w[0], m.w[1]) : NaN);

/**
 * Sequential minimal optimisation (Platt, 1998): repeatedly pick two α's
 * that break the optimality conditions and solve for that pair exactly.
 * Deterministic: the pair choice never uses randomness.
 */
export function fitSvm(data: readonly SvmPoint[], C: number, kernel: Kernel = LINEAR, tol = 1e-4): SvmModel {
  const X = data.map(xy);
  const y = data.map((p) => p.label);
  const n = X.length;
  const K = X.map((a) => X.map((b) => kernelValue(kernel, a, b)));
  const alpha = new Array(n).fill(0);
  let b = 0;
  // f[i] = current decision value at point i
  const f = new Array(n).fill(0);
  const eps = 1e-9;

  const takeStep = (i1: number, i2: number) => {
    if (i1 === i2) return false;
    const a1 = alpha[i1];
    const a2 = alpha[i2];
    const y1 = y[i1];
    const y2 = y[i2];
    const E1 = f[i1] - y1;
    const E2 = f[i2] - y2;
    const s = y1 * y2;
    const L = y1 !== y2 ? Math.max(0, a2 - a1) : Math.max(0, a1 + a2 - C);
    const H = y1 !== y2 ? Math.min(C, C + a2 - a1) : Math.min(C, a1 + a2);
    if (H - L < 1e-12) return false;
    const eta = K[i1][i1] + K[i2][i2] - 2 * K[i1][i2];
    if (eta <= 1e-12) return false;
    let n2 = a2 + (y2 * (E1 - E2)) / eta;
    n2 = Math.min(H, Math.max(L, n2));
    if (Math.abs(n2 - a2) < eps * (n2 + a2 + eps)) return false;
    const n1 = a1 + s * (a2 - n2);
    const d1 = y1 * (n1 - a1);
    const d2 = y2 * (n2 - a2);
    const b1 = b - E1 - d1 * K[i1][i1] - d2 * K[i1][i2];
    const b2 = b - E2 - d1 * K[i1][i2] - d2 * K[i2][i2];
    const nb = n1 > 1e-12 && n1 < C - 1e-12 ? b1 : n2 > 1e-12 && n2 < C - 1e-12 ? b2 : (b1 + b2) / 2;
    for (let k = 0; k < n; k++) f[k] += d1 * K[i1][k] + d2 * K[i2][k] + (nb - b);
    alpha[i1] = n1;
    alpha[i2] = n2;
    b = nb;
    return true;
  };

  const examine = (i2: number) => {
    const r2 = (f[i2] - y[i2]) * y[i2];
    if (!((r2 < -tol && alpha[i2] < C) || (r2 > tol && alpha[i2] > 0))) return 0;
    const E2 = f[i2] - y[i2];
    const free = alpha.flatMap((a, i) => (a > 1e-12 && a < C - 1e-12 ? [i] : []));
    if (free.length > 1) {
      let best = -1;
      let gap = -1;
      for (const i of free) {
        const g = Math.abs(f[i] - y[i] - E2);
        if (g > gap) {
          gap = g;
          best = i;
        }
      }
      if (takeStep(best, i2)) return 1;
    }
    for (let t = 0; t < free.length; t++) if (takeStep(free[(i2 + t) % free.length], i2)) return 1;
    for (let t = 0; t < n; t++) if (takeStep((i2 + t) % n, i2)) return 1;
    return 0;
  };

  let examineAll = true;
  let changed = 0;
  for (let loop = 0; loop < 20000 && (changed > 0 || examineAll); loop++) {
    changed = 0;
    if (examineAll) for (let i = 0; i < n; i++) changed += examine(i);
    else for (let i = 0; i < n; i++) if (alpha[i] > 1e-12 && alpha[i] < C - 1e-12) changed += examine(i);
    if (examineAll) examineAll = false;
    else if (changed === 0) examineAll = true;
  }

  const model: SvmModel = { kernel, C, points: X, labels: y, alpha, b };
  if (kernel.name === "linear") {
    const w: Vec2 = [0, 0];
    alpha.forEach((a, i) => {
      w[0] += a * y[i] * X[i][0];
      w[1] += a * y[i] * X[i][1];
    });
    model.w = w;
  }
  return model;
}

export const accuracy = (m: SvmModel, data: readonly SvmPoint[]) => data.filter((p) => Math.sign(decision(m, xy(p)) || 1) === p.label).length / data.length;

// ---------------------------------------------------------------------------
// The playground: two separable groups.

export const PLAY: SvmPoint[] = [
  [1.6, 2.4], [2.4, 1.2], [2.8, 3.4], [1.2, 4.2], [3.6, 2.2], [2.2, 5.6], [4.0, 4.0], [3.4, 0.9], [1.0, 1.4], [4.8, 1.8],
].map(([x, y]) => ({ x, y, label: -1 }))
  .concat(
    [
      [6.4, 7.2], [7.6, 6.0], [5.6, 8.4], [8.4, 8.0], [6.8, 4.8], [8.6, 5.4], [7.2, 9.0], [5.8, 6.4], [9.0, 7.0], [4.8, 7.4],
    ].map(([x, y]) => ({ x, y, label: 1 })),
  );

/** A near-hard margin: C so large that no point is allowed inside the street. */
export const HARD_C = 1e4;

/**
 * For a street whose normal points at `deg` degrees: the widest street of
 * that direction that still separates the classes (half-width; negative if
 * none does), and where its centre line sits.
 */
export function streetAt(deg: number, data: readonly SvmPoint[]) {
  const t = (deg * Math.PI) / 180;
  const n: Vec2 = [Math.cos(t), Math.sin(t)];
  let lo = Infinity; // smallest projection of a +1 point
  let hi = -Infinity; // largest projection of a −1 point
  data.forEach((p) => {
    const s = n[0] * p.x + n[1] * p.y;
    if (p.label > 0) lo = Math.min(lo, s);
    else hi = Math.max(hi, s);
  });
  return { normal: n, half: (lo - hi) / 2, centre: (lo + hi) / 2 };
}

// ---------------------------------------------------------------------------
// Soft margin: overlapping groups and one stray point.

function blob(rng: () => number, cx: number, cy: number, s: number, n: number, label: number): SvmPoint[] {
  return Array.from({ length: n }, () => ({ x: +(cx + s * gaussian(rng)).toFixed(2), y: +(cy + s * gaussian(rng)).toFixed(2), label }));
}

export function makeSoftData(seed = 9, n = 18) {
  const rng = seededRng(seed);
  return [...blob(rng, 3.6, 3.8, 1.05, n, -1), ...blob(rng, 6.4, 6.2, 1.05, n, 1)].map((p) => ({ ...p, x: Math.min(9.8, Math.max(0.2, p.x)), y: Math.min(9.8, Math.max(0.2, p.y)) }));
}

/** The stray amber point, on the teal side of the gap. */
export const STRAY: SvmPoint = { x: 4.2, y: 4.8, label: 1 };
export const SOFT = [...makeSoftData(), STRAY];
export const SOFT_TEST = makeSoftData(509, 100);

/** C from a slider position 0…40: 10^(−2 + pos/10), so 0.01 … 100. */
export const cAt = (pos: number) => 10 ** (-2 + pos / 10);

// ---------------------------------------------------------------------------
// Kernels: a disc of amber inside a ring of teal. No straight line works.

export function makeRing(seed = 3, n = 70): SvmPoint[] {
  const rng = seededRng(seed);
  return Array.from({ length: n }, (_, i) => {
    const inner = i % 2 === 0;
    const r = inner ? Math.abs(1.15 * Math.sqrt(rng()) + 0.2 * gaussian(rng)) : 1.55 + 1.0 * rng() + 0.2 * gaussian(rng);
    const a = 2 * Math.PI * rng();
    return { x: +(r * Math.cos(a)).toFixed(2), y: +(r * Math.sin(a)).toFixed(2), label: inner ? 1 : -1 };
  });
}

export const RING = makeRing();
export const RING_TEST = makeRing(303, 300);
export const RING_BOUND = 3;

/** γ from a slider position 0…40: 10^(−1.5 + pos/16), so about 0.03 … 10. */
export const gammaAt = (pos: number) => 10 ** (-1.5 + pos / 16);

// ---------------------------------------------------------------------------
// The stepper: soft-margin SVM by gradient descent on the hinge loss.
//
// Loss = λ/2·|w|² + mean over points of max(0, 1 − y·f(x)). Only points
// with y·f(x) < 1 (on the wrong side or inside the street) push on the line;
// every other point contributes nothing. That is why only support vectors matter.

export const TRAIN_LAMBDA = 0.02;
export const TRAIN_EPOCHS = 300;
const SHOWN = new Set([1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50, 75, 100, 150, 200, 300]);

export interface SvmTrainStep extends BaseStep {
  phase: "init" | "score" | "update" | "done";
  epoch: number;
  w: Vec2;
  b: number;
  /** Points with y·f < 1 at this moment. */
  pushing: number[];
  loss: number;
  /** Loss after each shown epoch so far. */
  history: number[];
}

export function hingeLoss(w: Vec2, b: number, data: readonly SvmPoint[], lambda = TRAIN_LAMBDA) {
  const h = data.reduce((s, p) => s + Math.max(0, 1 - p.label * (w[0] * p.x + w[1] * p.y + b)), 0) / data.length;
  return (lambda / 2) * (w[0] ** 2 + w[1] ** 2) + h;
}

const f2 = (v: number) => v.toFixed(2);
const desc = (w: Vec2, b: number) => `${f2(w[0])}·x + ${f2(w[1])}·y ${b < 0 ? "−" : "+"} ${f2(Math.abs(b))}`;

export function buildSvmTrainSteps(data: readonly SvmPoint[] = PLAY, lambda = TRAIN_LAMBDA, lr0 = 0.1): SvmTrainStep[] {
  let w: Vec2 = [0, 0];
  let b = 0;
  // Train with the intercept measured from the middle of the data (bc), which
  // keeps the steps well behaved; b = bc − w·mean is what the page shows.
  const mx = data.reduce((s, p) => s + p.x, 0) / data.length;
  const my = data.reduce((s, p) => s + p.y, 0) / data.length;
  let bc = 0;
  const steps: SvmTrainStep[] = [];
  const pushingOf = () => data.flatMap((p, i) => (p.label * (w[0] * p.x + w[1] * p.y + b) < 1 ? [i] : []));
  const history: number[] = [hingeLoss(w, b, data, lambda)];
  steps.push({
    phase: "init",
    epoch: 0,
    w,
    b,
    pushing: pushingOf(),
    loss: history[0],
    history: [...history],
    explanation: `Start with w = (0, 0), b = 0: f is 0 everywhere, so every point is “inside the street” and the hinge loss is ${f2(history[0])}.`,
  });
  for (let t = 1; t <= TRAIN_EPOCHS; t++) {
    const pushing = pushingOf();
    const lr = lr0 / Math.sqrt(t);
    if (SHOWN.has(t) && t <= 3) {
      steps.push({
        phase: "score",
        epoch: t,
        w,
        b,
        pushing,
        loss: hingeLoss(w, b, data, lambda),
        history: [...history],
        explanation: `Epoch ${t}: score every point. ${pushing.length} of ${data.length} have y·f(x) < 1 (wrong side, or inside the street). Only these push on the line; the rest add nothing.`,
      });
    }
    let gw0 = lambda * w[0];
    let gw1 = lambda * w[1];
    let gb = 0;
    for (const i of pushing) {
      gw0 -= (data[i].label * data[i].x) / data.length;
      gw1 -= (data[i].label * data[i].y) / data.length;
      gb -= data[i].label / data.length;
    }
    w = [w[0] - lr * gw0, w[1] - lr * gw1];
    bc -= lr * gb;
    b = bc - w[0] * mx - w[1] * my;
    if (SHOWN.has(t)) {
      const loss = hingeLoss(w, b, data, lambda);
      history.push(loss);
      const now = pushingOf();
      steps.push({
        phase: t === TRAIN_EPOCHS ? "done" : "update",
        epoch: t,
        w,
        b,
        pushing: now,
        loss,
        history: [...history],
        done: t === TRAIN_EPOCHS || undefined,
        explanation:
          t === TRAIN_EPOCHS
            ? `Done after ${t} epochs: f = ${desc(w, b)}. The street is ${f2(2 / Math.hypot(w[0], w[1]))} wide. The ${now.length} points still touching it are the support vectors; move any other point and nothing changes.`
            : t <= 3
              ? `Update: move w and b to push those ${pushing.length} points out of the street, and shrink w a little (the λ term), which widens the street. Loss ${f2(loss)}.`
              : `Epoch ${t}: ${now.length} point${now.length === 1 ? "" : "s"} still inside the street or touching it. Loss ${f2(loss)}. Steps get smaller as training goes on.`,
      });
    }
  }
  return steps;
}
