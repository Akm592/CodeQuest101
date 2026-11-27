// Logistic regression: a weighted score squashed into a probability.
//
//   z = w · x + b        (any real number, the "log-odds")
//   p = σ(z) = 1 / (1 + e^(−z))
//   loss = −[y log p + (1 − y) log(1 − p)]   (log-loss, averaged over points)
//   ∂loss/∂w = mean((p − y) · x),  ∂loss/∂b = mean(p − y)
//
// Two fitters:
//   - fitNewton: the exact answer (Newton's method), used wherever the page
//     shows "the trained model". A tiny L2 penalty keeps it finite on data a
//     line can separate perfectly.
//   - buildTrainSteps: plain batch gradient descent, one frame per epoch, for
//     the stepper.
// Both standardise the features first, as gradient descent needs, and report
// the weights back in the original units.

import type { BaseStep } from "../algorithms/types";
import { gaussian, seededRng } from "./random";

export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
export const logit = (p: number) => Math.log(p / (1 - p));

const EPS = 1e-12;
/** Log-loss of one prediction, clipped so p = 0 or 1 doesn't give infinity. */
export const pointLoss = (p: number, y: 0 | 1) => -Math.log(Math.max(EPS, y ? p : 1 - p));

export interface Model {
  w: number[];
  b: number;
}

export const score = (m: Model, x: number[]) => m.w.reduce((s, wi, i) => s + wi * x[i], m.b);
export const predict = (m: Model, x: number[]) => sigmoid(score(m, x));

export function logLoss(m: Model, X: number[][], y: (0 | 1)[]): number {
  return X.reduce((s, x, i) => s + pointLoss(predict(m, x), y[i]), 0) / X.length;
}

export function accuracy(m: Model, X: number[][], y: (0 | 1)[], threshold = 0.5): number {
  return X.filter((x, i) => (predict(m, x) >= threshold ? 1 : 0) === y[i]).length / X.length;
}

/** Gradient of the mean log-loss: mean((p − y)·x) and mean(p − y). */
export function gradient(m: Model, X: number[][], y: (0 | 1)[]): Model {
  const g = { w: m.w.map(() => 0), b: 0 };
  X.forEach((x, i) => {
    const e = predict(m, x) - y[i];
    x.forEach((v, j) => (g.w[j] += (e * v) / X.length));
    g.b += e / X.length;
  });
  return g;
}

// ---------------------------------------------------------------------------
// Standardising

interface Scaler {
  mean: number[];
  std: number[];
}

function scaler(X: number[][]): Scaler {
  const d = X[0].length;
  const mean = Array.from({ length: d }, (_, j) => X.reduce((s, x) => s + x[j], 0) / X.length);
  const std = mean.map((m, j) => Math.sqrt(X.reduce((s, x) => s + (x[j] - m) ** 2, 0) / X.length) || 1);
  return { mean, std };
}
const scale = (s: Scaler, X: number[][]) => X.map((x) => x.map((v, j) => (v - s.mean[j]) / s.std[j]));
/** A model trained on standardised features, rewritten for the original ones. */
const unscale = (s: Scaler, m: Model): Model => ({
  w: m.w.map((w, j) => w / s.std[j]),
  b: m.b - m.w.reduce((acc, w, j) => acc + (w * s.mean[j]) / s.std[j], 0),
});

// ---------------------------------------------------------------------------
// Newton's method: the exact fit

function solve(A: number[][], v: number[]): number[] {
  const n = v.length;
  const M = A.map((row, i) => [...row, v[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Minimises mean log-loss + (l2/2)·|w|² exactly. */
export function fitNewton(X: number[][], y: (0 | 1)[], l2 = 1e-4): Model {
  const s = scaler(X);
  const Z = scale(s, X).map((x) => [...x, 1]);
  const d = Z[0].length;
  let beta = new Array(d).fill(0);
  for (let it = 0; it < 50; it++) {
    const g = new Array(d).fill(0);
    const H = Array.from({ length: d }, () => new Array(d).fill(0));
    for (let i = 0; i < Z.length; i++) {
      const p = sigmoid(Z[i].reduce((acc, v, j) => acc + v * beta[j], 0));
      const r = p * (1 - p);
      for (let j = 0; j < d; j++) {
        g[j] += ((p - y[i]) * Z[i][j]) / Z.length;
        for (let k = 0; k < d; k++) H[j][k] += (r * Z[i][j] * Z[i][k]) / Z.length;
      }
    }
    for (let j = 0; j < d - 1; j++) {
      g[j] += l2 * beta[j];
      H[j][j] += l2;
    }
    const delta = solve(H, g);
    beta = beta.map((b, j) => b - delta[j]);
    if (Math.max(...delta.map(Math.abs)) < 1e-10) break;
  }
  return unscale(s, { w: beta.slice(0, -1), b: beta[d - 1] });
}

// ---------------------------------------------------------------------------
// One feature: hours studied → passed the exam

export interface Student {
  hours: number;
  passed: 0 | 1;
}

export const STUDENTS: Student[] = [
  ...[0.5, 1, 1.5, 2, 2.5, 3, 4, 5.5].map((hours) => ({ hours, passed: 0 as const })),
  ...[3.5, 4.5, 5, 6, 6.5, 7, 8, 9].map((hours) => ({ hours, passed: 1 as const })),
];
/** Three keen students far to the right. They pull a straight line, not a sigmoid. */
export const KEEN: Student[] = [16, 18, 20].map((hours) => ({ hours, passed: 1 as const }));

export const studentsXY = (list: Student[]) => ({ X: list.map((s) => [s.hours]), y: list.map((s) => s.passed) });

/** Least squares on the 0/1 labels: the "just use linear regression" answer. */
export function linearFit(list: Student[]): { slope: number; intercept: number } {
  const n = list.length;
  const mx = list.reduce((s, p) => s + p.hours, 0) / n;
  const my = list.reduce((s, p) => s + p.passed, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const p of list) {
    sxy += (p.hours - mx) * (p.passed - my);
    sxx += (p.hours - mx) ** 2;
  }
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx };
}

// ---------------------------------------------------------------------------
// Two features, for the stepper

export type Dataset2Key = "overlap" | "separable" | "ring";

export interface Point2 {
  x: number;
  y: number;
  label: 0 | 1;
}

export const DATASETS_2D: Record<Dataset2Key, { label: string; blurb: string }> = {
  overlap: { label: "Overlapping", blurb: "Two groups that overlap a little, like most real data." },
  separable: { label: "Separable", blurb: "A straight line can split these perfectly." },
  ring: { label: "Ring", blurb: "One class inside a ring of the other. No straight line can split them." },
};

const clamp = (v: number) => Math.min(9.7, Math.max(0.3, v));

export function makePoints(key: Dataset2Key): Point2[] {
  const rng = seededRng(key === "overlap" ? 7 : key === "separable" ? 11 : 5);
  if (key === "ring") {
    return Array.from({ length: 36 }, (_, i) => {
      const inner = i % 2 === 0;
      const a = rng() * Math.PI * 2;
      const r = inner ? rng() * 1.6 : 2.9 + rng() * 1.5;
      return { x: +clamp(5 + r * Math.cos(a)).toFixed(2), y: +clamp(5 + r * Math.sin(a)).toFixed(2), label: inner ? 1 : 0 };
    });
  }
  const [c0, c1, spread] = key === "overlap" ? [[3.6, 3.8], [6.4, 6.3], 1.35] : [[3, 3.4], [7, 6.8], 0.85];
  return Array.from({ length: 30 }, (_, i) => {
    const label = (i % 2) as 0 | 1;
    const c = label ? c1 : c0;
    return { x: +clamp(c[0] + gaussian(rng) * spread).toFixed(2), y: +clamp(c[1] + gaussian(rng) * spread).toFixed(2), label };
  });
}

/** The features the model sees. With `squares`, it also gets x² + y². */
export const features = (p: { x: number; y: number }, squares: boolean) => (squares ? [p.x, p.y, p.x * p.x + p.y * p.y] : [p.x, p.y]);

export interface TrainStep extends BaseStep {
  phase: "init" | "predict" | "gradient" | "update" | "done";
  epoch: number;
  /** In original units. */
  model: Model;
  probs: number[];
  loss: number;
  acc: number;
  losses: number[];
  grad?: Model;
}

export const TRAIN_EPOCHS = 50;
export const TRAIN_LR = 3;

const r3 = (v: number) => (Math.abs(v) < 0.0005 ? "0" : v.toFixed(3));

export function describeModel(m: Model): string {
  const names = ["x", "y", "(x² + y²)"];
  const terms = m.w.map((w, i) => `${w < 0 ? "−" : "+"} ${Math.abs(w).toFixed(2)}·${names[i]}`);
  const first = terms[0].startsWith("+ ") ? terms[0].slice(2) : `−${terms[0].slice(2)}`;
  return `z = ${[first, ...terms.slice(1)].join(" ")} ${m.b < 0 ? "−" : "+"} ${Math.abs(m.b).toFixed(2)}`;
}

/** Batch gradient descent on standardised features, one frame per epoch (the first epoch in three parts). */
export function buildTrainSteps(points: Point2[], squares = false, epochs = TRAIN_EPOCHS, lr = TRAIN_LR): TrainStep[] {
  const X = points.map((p) => features(p, squares));
  const y = points.map((p) => p.label);
  const s = scaler(X);
  const Z = scale(s, X);
  let m: Model = { w: X[0].map(() => 0), b: 0 };
  const losses: number[] = [];
  const frame = (phase: TrainStep["phase"], epoch: number, explanation: string, grad?: Model, done = false): TrainStep => {
    const orig = unscale(s, m);
    const probs = Z.map((z) => predict(m, z));
    return { phase, epoch, model: { w: [...orig.w], b: orig.b }, probs, loss: logLoss(m, Z, y), acc: accuracy(m, Z, y), losses: [...losses], grad: grad && { w: [...grad.w], b: grad.b }, explanation, done };
  };
  losses.push(logLoss(m, Z, y));
  const steps: TrainStep[] = [
    frame("init", 0, `Start with every weight at 0. Then z = 0 for every point, so every prediction is σ(0) = 0.5: the model has no opinion yet. Log-loss is ln 2 ≈ ${r3(losses[0])}.`),
  ];
  for (let e = 1; e <= epochs; e++) {
    const g = gradient(m, Z, y);
    if (e === 1) {
      steps.push(frame("predict", 0, `Predict: for each point, z = w·x + b, then p = σ(z). All ${points.length} are still 0.5, so each one's loss is −ln 0.5 = ${r3(losses[0])}.`));
      steps.push(
        frame(
          "gradient",
          0,
          `Gradient: average (p − y) × feature over all points. Class-1 points have p − y = −0.5 and pull the weights toward them; class-0 points push the other way. Gradient: [${g.w.map(r3).join(", ")}], bias ${r3(g.b)}.`,
          g,
        ),
      );
    }
    m = { w: m.w.map((w, j) => w - lr * g.w[j]), b: m.b - lr * g.b };
    losses.push(logLoss(m, Z, y));
    const f = frame("update", e, "", g);
    f.explanation =
      e === 1
        ? `Update: step against the gradient (learning rate ${lr}). The boundary appears, and the loss falls from ${r3(losses[0])} to ${r3(f.loss)}.`
        : `Epoch ${e}: predict, compute the gradient, step. Loss ${r3(f.loss)}, accuracy ${Math.round(f.acc * 100)}%.`;
    steps.push(f);
  }
  const last = steps[steps.length - 1];
  const closing =
    last.acc === 1
      ? " Every point is already right, yet the loss can still be pushed lower by growing the weights, making the sigmoid ever steeper. On separable data plain logistic regression never settles: regularisation is what stops it."
      : last.acc < 0.75
        ? " A straight boundary can't do better here. Give the model a better feature, or use a model that can bend."
        : " The loss has nearly stopped falling: the boundary has settled where the two groups' probabilities balance.";
  steps.push({ ...frame("done", epochs, `Trained for ${epochs} epochs: loss ${r3(last.loss)}, accuracy ${Math.round(last.acc * 100)}%.${closing}`), done: true });
  return steps;
}

/** Where w·[x, y, (x²+y²)] + b = z crosses the plot, as a line or a circle (or nothing). */
export type Boundary = { kind: "line"; a: number; b: number; c: number } | { kind: "circle"; cx: number; cy: number; r: number } | { kind: "none" };

export function boundaryAt(m: Model, z = 0): Boundary {
  const [w1, w2, w3 = 0] = m.w;
  const c = m.b - z;
  if (Math.abs(w3) > 1e-9) {
    const cx = -w1 / (2 * w3);
    const cy = -w2 / (2 * w3);
    const r2 = cx * cx + cy * cy - c / w3;
    return r2 > 0 ? { kind: "circle", cx, cy, r: Math.sqrt(r2) } : { kind: "none" };
  }
  if (Math.abs(w1) < 1e-9 && Math.abs(w2) < 1e-9) return { kind: "none" };
  return { kind: "line", a: w1, b: w2, c };
}

// ---------------------------------------------------------------------------
// Thresholds

export interface Counts {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
}

export function countAt(probs: number[], labels: (0 | 1)[], threshold: number): Counts {
  const c = { tp: 0, fp: 0, fn: 0, tn: 0 };
  probs.forEach((p, i) => {
    const yes = p >= threshold;
    if (yes && labels[i]) c.tp++;
    else if (yes) c.fp++;
    else if (labels[i]) c.fn++;
    else c.tn++;
  });
  return c;
}
