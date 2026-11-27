// Overfitting and regularisation, on polynomial regression.
//
// Every dataset is noisy samples of one smooth curve, cos(1.5πx) on [0, 1]
// (the same curve as the Linear Regression page and scikit-learn's
// "Underfitting vs. Overfitting" example). Polynomials use t = 2x − 1, so
// powers of t stay between −1 and 1 and the high-degree fits stay well
// conditioned.
//
//   - fitRidge: least squares + λ·Σw² (L2), solved exactly by QR on an
//     augmented system. λ = 0 is plain least squares.
//   - fitLasso: least squares + λ·Σ|w| (L1), by coordinate descent.
//   - The intercept is never penalised.
//   - buildCvSteps: k-fold cross-validation choosing a degree, one frame per
//     fold, for the stepper.

import type { BaseStep } from "../algorithms/types";
import { lstsq, trueCurve } from "./polyRegression";
import { gaussian, seededRng, type Point } from "./random";

export { trueCurve } from "./polyRegression";

export const NOISE = 0.2;

/** n points spread over [0, 1] (one at a random spot in each 1/n slice), y = cos(1.5πx) + noise. */
export function sample(seed: number, n: number, noise = NOISE): Point[] {
  const rng = seededRng(seed);
  return Array.from({ length: n }, (_, i) => {
    const x = (i + rng()) / n;
    return { x, y: trueCurve(x) + gaussian(rng) * noise };
  });
}

export const TRAIN = sample(3, 15);
export const VALID = sample(1003, 30);
export const MAX_DEGREE = 14;

const t = (x: number) => 2 * x - 1;
export const powers = (x: number, degree: number) => Array.from({ length: degree + 1 }, (_, k) => t(x) ** k);

export interface Poly {
  degree: number;
  /** Coefficients of 1, t, t², … with t = 2x − 1. */
  coef: number[];
}

export const evalAt = (f: Poly, x: number) => {
  const tt = t(x);
  let s = 0;
  for (let k = f.coef.length - 1; k >= 0; k--) s = s * tt + f.coef[k];
  return s;
};

export const mse = (f: Poly, pts: Point[]) => pts.reduce((s, p) => s + (evalAt(f, p.x) - p.y) ** 2, 0) / pts.length;

/** Minimises Σ(f(x) − y)² + λ·Σ_{k≥1} w_k². With more coefficients than points and λ = 0, it picks one of the exact fits. */
export function fitRidge(pts: Point[], degree: number, lambda = 0): Poly {
  const rows = pts.map((p) => powers(p.x, degree));
  const ys = pts.map((p) => p.y);
  // A tiny ridge keeps the solve defined when there are more coefficients than points.
  const lam = Math.max(lambda, degree + 1 > pts.length ? 1e-10 : 0);
  if (lam > 0) {
    for (let k = 1; k <= degree; k++) {
      const r = new Array(degree + 1).fill(0);
      r[k] = Math.sqrt(lam);
      rows.push(r);
      ys.push(0);
    }
  }
  return { degree, coef: lstsq(rows, ys) };
}

/** Minimises (1/2)·Σ(f(x) − y)² + λ·Σ_{k≥1} |w_k| by cyclic coordinate descent. */
export function fitLasso(pts: Point[], degree: number, lambda: number, sweeps = 3000): Poly {
  const X = pts.map((p) => powers(p.x, degree));
  const y = pts.map((p) => p.y);
  const w = new Array(degree + 1).fill(0);
  const r = [...y];
  const colSq = w.map((_, k) => X.reduce((s, row) => s + row[k] * row[k], 0));
  for (let it = 0; it < sweeps; it++) {
    let biggest = 0;
    for (let k = 0; k <= degree; k++) {
      if (colSq[k] === 0) continue;
      let rho = 0;
      for (let i = 0; i < X.length; i++) rho += X[i][k] * (r[i] + X[i][k] * w[k]);
      const next = k === 0 ? rho / colSq[k] : Math.sign(rho) * Math.max(0, Math.abs(rho) - lambda) / colSq[k];
      const d = next - w[k];
      if (d !== 0) {
        for (let i = 0; i < X.length; i++) r[i] -= X[i][k] * d;
        w[k] = next;
        biggest = Math.max(biggest, Math.abs(d));
      }
    }
    if (biggest < 1e-10) break;
  }
  return { degree, coef: w };
}

// ---------------------------------------------------------------------------

export interface DegreeError {
  degree: number;
  train: number;
  valid: number;
}

export function errorByDegree(train = TRAIN, valid = VALID, max = MAX_DEGREE): DegreeError[] {
  return Array.from({ length: max + 1 }, (_, d) => {
    const f = fitRidge(train, d);
    return { degree: d, train: mse(f, train), valid: mse(f, valid) };
  });
}

/** Grid on [0, 1] for averaging over x. */
const GRID = Array.from({ length: 101 }, (_, i) => i / 100);

export interface BiasVariance {
  fits: Poly[];
  /** Mean prediction at each grid point. */
  mean: number[];
  bias2: number;
  variance: number;
  noise: number;
}

/** Fit the same degree to `sets` fresh training sets and split the error into bias² and variance. */
export function biasVariance(degree: number, sets = 20, n = 15): BiasVariance {
  const fits = Array.from({ length: sets }, (_, s) => fitRidge(sample(500 + s, n), degree));
  const preds = fits.map((f) => GRID.map((x) => evalAt(f, x)));
  const mean = GRID.map((_, i) => preds.reduce((s, p) => s + p[i], 0) / sets);
  const bias2 = GRID.reduce((s, x, i) => s + (mean[i] - trueCurve(x)) ** 2, 0) / GRID.length;
  const variance = GRID.reduce((s, _, i) => s + preds.reduce((a, p) => a + (p[i] - mean[i]) ** 2, 0) / sets, 0) / GRID.length;
  return { fits, mean, bias2, variance, noise: NOISE * NOISE };
}

export const GRID_X = GRID;

/** λ on a log scale: slider position 0…100 ↦ 1e−8…1e2. */
export const lambdaAt = (pos: number) => (pos <= 0 ? 0 : 10 ** (-8 + (pos / 100) * 10));

// ---------------------------------------------------------------------------
// k-fold cross-validation, choosing a degree

export const CV_DATA = sample(7, 20);
export const CV_K = 5;
export const CV_DEGREES = [1, 2, 3, 5, 8, 12];

export interface CvStep extends BaseStep {
  phase: "split" | "fold" | "average" | "pick";
  /** Fold index of every point. */
  folds: number[];
  degree?: number;
  heldOut?: number;
  fit?: Poly;
  /** scores[d][k]: validation MSE of degree CV_DEGREES[d] on fold k (null = not run yet). */
  scores: (number | null)[][];
  means: (number | null)[];
  best?: number;
}

/** Points are dealt into folds by a seeded shuffle, so every fold spans the whole x range. */
export function foldsOf(n: number, k: number, seed = 2): number[] {
  const rng = seededRng(seed);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const folds = new Array(n).fill(0);
  order.forEach((idx, pos) => (folds[idx] = pos % k));
  return folds;
}

const f3 = (v: number) => (v >= 100 ? v.toExponential(1) : v.toFixed(3));

export function buildCvSteps(data = CV_DATA, k = CV_K, degrees = CV_DEGREES): CvStep[] {
  const folds = foldsOf(data.length, k);
  const scores: (number | null)[][] = degrees.map(() => new Array(k).fill(null));
  const means: (number | null)[] = degrees.map(() => null);
  const snap = () => ({ scores: scores.map((r) => [...r]), means: [...means] });
  const steps: CvStep[] = [
    {
      phase: "split",
      folds,
      ...snap(),
      explanation: `Deal the ${data.length} points into ${k} folds of ${data.length / k}. Each fold will take one turn as the validation set while the model trains on the other ${k - 1}.`,
    },
  ];
  degrees.forEach((degree, d) => {
    for (let h = 0; h < k; h++) {
      const train = data.filter((_, i) => folds[i] !== h);
      const held = data.filter((_, i) => folds[i] === h);
      const fit = fitRidge(train, degree);
      scores[d][h] = mse(fit, held);
      steps.push({
        phase: "fold",
        folds,
        degree,
        heldOut: h,
        fit,
        ...snap(),
        explanation: `Degree ${degree}, fold ${h + 1} of ${k}: train on the other ${train.length} points, then score on the ${held.length} it never saw. Error ${f3(scores[d][h]!)}.`,
      });
    }
    const row = scores[d] as number[];
    means[d] = row.reduce((a, b) => a + b, 0) / k;
    steps.push({
      phase: "average",
      folds,
      degree,
      ...snap(),
      explanation: `Degree ${degree}: average the ${k} fold errors → ${f3(means[d]!)}. ${Math.max(...row) > 4 * Math.min(...row) ? "The folds disagree a lot: this model's quality depends heavily on which points it gets." : "The folds roughly agree."}`,
    });
  });
  const best = (means as number[]).reduce((bi, v, i, a) => (v < a[bi] ? i : bi), 0);
  steps.push({
    phase: "pick",
    folds,
    degree: degrees[best],
    best,
    fit: fitRidge(data, degrees[best]),
    ...snap(),
    explanation: `Pick the degree with the lowest average: degree ${degrees[best]} (${f3(means[best]!)}). Then retrain it once on all ${data.length} points; that is the final model.`,
    done: true,
  });
  return steps;
}
