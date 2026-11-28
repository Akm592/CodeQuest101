// Principal Component Analysis for the PCA page: the 2-D body measurements
// with a rotating line and a power-iteration stepper, six school scores with
// and without standardising, and small handwritten-style digits rebuilt from
// a few components.
//
// Covariances divide by n − 1 (the sample covariance, as numpy's np.cov does).

import type { BaseStep } from "../algorithms/types";
import { gaussian, seededRng } from "./random";

export type Vec = number[];
export type Mat = number[][];

export function dot(a: readonly number[], b: readonly number[]) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
export const norm = (a: readonly number[]) => Math.sqrt(dot(a, a));
export const matVec = (m: Mat, v: readonly number[]) => m.map((r) => dot(r, v));

export function meanOf(X: readonly (readonly number[])[]): Vec {
  const d = X[0].length;
  const m = new Array(d).fill(0);
  for (const r of X) for (let j = 0; j < d; j++) m[j] += r[j];
  return m.map((v) => v / X.length);
}

export function covariance(X: readonly (readonly number[])[]): Mat {
  const mu = meanOf(X);
  const d = mu.length;
  const C: Mat = Array.from({ length: d }, () => new Array(d).fill(0));
  for (const r of X) {
    const c = r.map((v, j) => v - mu[j]);
    for (let i = 0; i < d; i++) {
      const ci = c[i];
      if (ci === 0) continue;
      const row = C[i];
      for (let j = i; j < d; j++) row[j] += ci * c[j];
    }
  }
  for (let i = 0; i < d; i++)
    for (let j = i; j < d; j++) {
      C[i][j] /= X.length - 1;
      C[j][i] = C[i][j];
    }
  return C;
}

/** Make the sign repeatable: the entry with the largest size is positive. */
export function fixSign(v: Vec): Vec {
  const big = v.reduce((bi, t, i) => (Math.abs(t) > Math.abs(v[bi]) + 1e-12 ? i : bi), 0);
  return v[big] < 0 ? v.map((t) => -t) : v;
}

/** Eigen-decomposition of a small symmetric matrix by cyclic Jacobi rotations; largest eigenvalue first. */
export function symmetricEigen(S: Mat): { values: number[]; vectors: Vec[] } {
  const n = S.length;
  const A = S.map((r) => [...r]);
  const V: Mat = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] ** 2;
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p];
          const vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => A[b][b] - A[a][a]);
  return { values: order.map((i) => A[i][i]), vectors: order.map((i) => fixSign(V.map((r) => r[i]))) };
}

/** Orthonormalise the columns given as rows (modified Gram–Schmidt). */
function orthonormalise(Q: Vec[]): Vec[] {
  const out: Vec[] = [];
  for (const q of Q) {
    const v = [...q];
    for (const u of out) {
      const p = dot(v, u);
      for (let j = 0; j < v.length; j++) v[j] -= p * u[j];
    }
    const n = norm(v) || 1;
    out.push(v.map((t) => t / n));
  }
  return out;
}

/**
 * The top k eigenvectors of a large symmetric matrix: power iteration on k
 * vectors at once (kept at right angles), then a small exact solve inside
 * the subspace they span to sort them out.
 */
export function topEigen(C: Mat, k: number, iterations = 25): { values: number[]; vectors: Vec[] } {
  const d = C.length;
  const rng = seededRng(99);
  let Q = orthonormalise(Array.from({ length: k }, () => Array.from({ length: d }, () => rng() - 0.5)));
  for (let it = 0; it < iterations; it++) Q = orthonormalise(Q.map((q) => matVec(C, q)));
  const CQ = Q.map((q) => matVec(C, q));
  const small = Q.map((qi) => CQ.map((cqj) => dot(qi, cqj)));
  const e = symmetricEigen(small);
  return {
    values: e.values,
    vectors: e.vectors.map((w) => fixSign(Array.from({ length: d }, (_, j) => w.reduce((s, wi, i) => s + wi * Q[i][j], 0)))),
  };
}

export interface PcaModel {
  mean: Vec;
  /** Per-feature divisor: the standard deviation if standardised, else 1. */
  scale: Vec;
  components: Vec[];
  /** Variance along each component (its eigenvalue). */
  values: number[];
  /** Total variance of the (scaled) data: the sum of all eigenvalues. */
  total: number;
  /** Share of the total variance each component keeps. */
  explained: number[];
}

export function fitPca(X: readonly (readonly number[])[], k = X[0].length, standardise = false): PcaModel {
  const mean = meanOf(X);
  const raw = covariance(X);
  const scale = standardise ? raw.map((r, i) => Math.sqrt(r[i]) || 1) : mean.map(() => 1);
  const C = raw.map((r, i) => r.map((v, j) => v / (scale[i] * scale[j])));
  const total = C.reduce((s, r, i) => s + r[i], 0);
  const e = k >= C.length || C.length <= 12 ? symmetricEigen(C) : topEigen(C, k);
  const values = e.values.slice(0, k).map((v) => Math.max(v, 0));
  return { mean, scale, components: e.vectors.slice(0, k), values, total, explained: values.map((v) => v / total) };
}

export const project = (m: PcaModel, x: readonly number[], k = m.components.length) => {
  const c = x.map((v, j) => (v - m.mean[j]) / m.scale[j]);
  return m.components.slice(0, k).map((u) => dot(c, u));
};

export const reconstruct = (m: PcaModel, z: readonly number[]) =>
  m.mean.map((mu, j) => mu + m.scale[j] * z.reduce((s, zi, i) => s + zi * m.components[i][j], 0));

// ---------------------------------------------------------------------------
// Body measurements: height and arm span, in centimetres.

export interface Body {
  height: number;
  span: number;
}

export function makeBodies(seed = 21, n = 40): Body[] {
  const rng = seededRng(seed);
  return Array.from({ length: n }, () => {
    const height = 171 + 8.5 * gaussian(rng);
    const span = height + 1.5 + 4 * gaussian(rng);
    return { height: +height.toFixed(1), span: +span.toFixed(1) };
  });
}

export const BODIES = makeBodies();
export const bodyVec = (b: Body): Vec => [b.height, b.span];
export const BODY_MEAN = meanOf(BODIES.map(bodyVec));
export const BODY_COV = covariance(BODIES.map(bodyVec));

export const unit = (deg: number): Vec => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
export const angleOf = (v: readonly number[]) => (((Math.atan2(v[1], v[0]) * 180) / Math.PI + 180) % 180);

/** Spread of the points along a line through the mean at this angle, and what's lost at right angles to it. */
export function lineStats(deg: number, X: Vec[] = BODIES.map(bodyVec)) {
  const mu = meanOf(X);
  const u = unit(deg);
  let along = 0;
  let across = 0;
  for (const r of X) {
    const c = [r[0] - mu[0], r[1] - mu[1]];
    const p = dot(c, u);
    along += p * p;
    across += dot(c, c) - p * p;
  }
  const d = X.length - 1;
  return { along: along / d, across: across / d, total: (along + across) / d };
}

// ---------------------------------------------------------------------------
// The stepper: PCA on the body measurements, with power iteration.

export interface PcaStep extends BaseStep {
  phase: "centre" | "covariance" | "iterate" | "component" | "project";
  centred: boolean;
  cov?: Mat;
  /** The direction power iteration has reached. */
  v?: Vec;
  iteration?: number;
  /** Components found so far. */
  found: { v: Vec; value: number }[];
  projected: boolean;
}

const f1 = (v: number) => v.toFixed(1);

export function buildPcaSteps(X: Vec[] = BODIES.map(bodyVec), start: Vec = [1, 0]): PcaStep[] {
  const mu = meanOf(X);
  const C = covariance(X);
  const total = C[0][0] + C[1][1];
  const steps: PcaStep[] = [
    {
      phase: "centre",
      centred: false,
      found: [],
      projected: false,
      explanation: `${X.length} people, height and arm span in cm. First find the average person: ${f1(mu[0])} cm tall with a ${f1(mu[1])} cm span (the cross).`,
    },
    {
      phase: "centre",
      centred: true,
      found: [],
      projected: false,
      explanation: "Centre the data: subtract the average from everyone, so the cross becomes the origin. PCA looks for directions through this centre.",
    },
    {
      phase: "covariance",
      centred: true,
      cov: C,
      found: [],
      projected: false,
      explanation: `Covariance matrix: height varies by ${f1(C[0][0])} cm², span by ${f1(C[1][1])} cm², and the two move together (covariance ${f1(C[0][1])}). Its eigenvectors are the principal components.`,
    },
  ];
  let v = start.map((t) => t / norm(start));
  steps.push({
    phase: "iterate",
    centred: true,
    cov: C,
    v,
    iteration: 0,
    found: [],
    projected: false,
    explanation: `Power iteration: start from any direction, here ${f1(angleOf(v))}° (straight across). Multiplying by the covariance matrix will pull it toward the direction of most spread.`,
  });
  for (let it = 1; it <= 12; it++) {
    const next = matVec(C, v);
    const n = norm(next);
    const nv = next.map((t) => t / n);
    const from = angleOf(v);
    const turn = angleOf(nv) - from;
    v = nv;
    steps.push({
      phase: "iterate",
      centred: true,
      cov: C,
      v,
      iteration: it,
      found: [],
      projected: false,
      explanation:
        Math.abs(turn) > 0.05
          ? `Iteration ${it}: multiply by the covariance matrix and rescale to length 1. The arrow swings from ${f1(from)}° to ${f1(angleOf(v))}°.`
          : `Iteration ${it}: the arrow barely moves (${Math.abs(turn).toFixed(3)}°). It has settled on the direction of most spread.`,
    });
    if (Math.abs(turn) <= 0.05) break;
  }
  const e = symmetricEigen(C);
  const pc1 = fixSign(v);
  const l1 = dot(pc1, matVec(C, pc1));
  const pc2 = fixSign([-pc1[1], pc1[0]]);
  const l2 = dot(pc2, matVec(C, pc2));
  steps.push({
    phase: "component",
    centred: true,
    cov: C,
    v: pc1,
    found: [{ v: pc1, value: l1 }],
    projected: false,
    explanation: `PC1 = (${pc1[0].toFixed(3)}, ${pc1[1].toFixed(3)}), at ${f1(angleOf(pc1))}°. The spread along it, its eigenvalue, is ${f1(l1)} cm²: ${((l1 / total) * 100).toFixed(1)}% of the total ${f1(total)}. It reads as “overall size”.`,
  });
  steps.push({
    phase: "component",
    centred: true,
    cov: C,
    found: [
      { v: pc1, value: l1 },
      { v: pc2, value: l2 },
    ],
    projected: false,
    explanation: `PC2 is at right angles to PC1. (With more features: remove PC1's share from the data and iterate again.) Spread ${f1(l2)} cm², the remaining ${((l2 / total) * 100).toFixed(1)}%: arms long or short for your height.`,
  });
  steps.push({
    phase: "project",
    centred: true,
    cov: C,
    found: [
      { v: pc1, value: l1 },
      { v: pc2, value: l2 },
    ],
    projected: true,
    done: true,
    explanation: `Keep only PC1: drop every point onto the line. Each person is now one number instead of two, and ${((e.values[0] / total) * 100).toFixed(0)}% of the variation survives.`,
  });
  return steps;
}

// ---------------------------------------------------------------------------
// Six school scores: a general factor, a science one and a humanities one.

export const SUBJECTS = ["Maths", "Physics", "Chemistry", "English", "History", "Reading"] as const;
export const SUBJECT_UNITS = ["/100", "/100", "/100", "/100", "/100", "words/min"] as const;

export interface Student {
  scores: number[];
  /** 0 if their science average is higher, 1 if humanities. */
  leaning: 0 | 1;
}

export function makeStudents(seed = 5, n = 120): Student[] {
  const rng = seededRng(seed);
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  return Array.from({ length: n }, () => {
    const g = gaussian(rng);
    const s = gaussian(rng);
    const h = gaussian(rng);
    const noise = () => 4 * gaussian(rng);
    const scores = [
      clamp(62 + 6 * g + 8 * s + noise()),
      clamp(58 + 6 * g + 9 * s + noise()),
      clamp(60 + 6 * g + 7 * s + noise()),
      clamp(66 + 6 * g + 8 * h + noise()),
      clamp(61 + 6 * g + 9 * h + noise()),
      240 + 30 * g + 25 * h + 25 * gaussian(rng),
    ].map((v) => Math.round(v));
    const sci = (scores[0] + scores[1] + scores[2]) / 3;
    const hum = (scores[3] + scores[4]) / 2;
    return { scores, leaning: sci >= hum ? 0 : 1 };
  });
}

export const STUDENTS = makeStudents();
const STUDENT_X = STUDENTS.map((s) => s.scores);
export const SCORE_PCA = { raw: fitPca(STUDENT_X), standard: fitPca(STUDENT_X, 6, true) };

// ---------------------------------------------------------------------------
// Digits: 16 × 16 pictures drawn from strokes with random slant, size,
// position and pen width.

export const DIGIT_SIZE = 16;

const loop = (cx: number, cy: number, rx: number, ry: number, n = 16): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => [cx + rx * Math.sin((2 * Math.PI * i) / n), cy - ry * Math.cos((2 * Math.PI * i) / n)]);

const STROKES: [number, number][][][] = [
  [loop(0.5, 0.5, 0.26, 0.37)],
  [[[0.36, 0.26], [0.53, 0.12], [0.53, 0.88]]],
  [[[0.26, 0.3], [0.36, 0.15], [0.58, 0.12], [0.73, 0.26], [0.7, 0.44], [0.26, 0.88], [0.78, 0.88]]],
  [[[0.26, 0.17], [0.7, 0.15], [0.46, 0.44], [0.68, 0.53], [0.73, 0.73], [0.56, 0.88], [0.26, 0.84]]],
  [[[0.62, 0.88], [0.62, 0.12], [0.22, 0.64], [0.8, 0.64]]],
  [[[0.74, 0.13], [0.33, 0.13], [0.29, 0.45], [0.58, 0.41], [0.75, 0.58], [0.71, 0.81], [0.5, 0.89], [0.26, 0.82]]],
  [[[0.68, 0.13], [0.42, 0.28], [0.29, 0.58], [0.34, 0.84], [0.58, 0.89], [0.73, 0.71], [0.62, 0.52], [0.38, 0.53], [0.29, 0.64]]],
  [[[0.22, 0.14], [0.78, 0.14], [0.42, 0.88]]],
  [loop(0.5, 0.3, 0.19, 0.17), loop(0.5, 0.68, 0.24, 0.21)],
  [loop(0.5, 0.33, 0.22, 0.2), [[0.72, 0.33], [0.66, 0.65], [0.58, 0.88]]],
];

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** One picture of `digit`, row by row, ink from 0 to 1. */
export function drawDigit(digit: number, rng: () => number): Vec {
  const j = (a: number) => (rng() * 2 - 1) * a;
  const sc = 0.88 + j(0.08);
  const slant = j(0.18);
  const rot = j(0.08);
  const sx = j(0.05);
  const sy = j(0.04);
  const pen = 0.062 + j(0.016);
  const tf = ([x, y]: [number, number]): [number, number] => {
    let u = (x - 0.5) * sc;
    const v = (y - 0.5) * sc;
    u -= slant * v;
    return [0.5 + sx + u * Math.cos(rot) - v * Math.sin(rot), 0.5 + sy + u * Math.sin(rot) + v * Math.cos(rot)];
  };
  const strokes = STROKES[digit].map((s) => s.map(tf));
  const out: Vec = [];
  for (let r = 0; r < DIGIT_SIZE; r++)
    for (let c = 0; c < DIGIT_SIZE; c++) {
      const px = (c + 0.5) / DIGIT_SIZE;
      const py = (r + 0.5) / DIGIT_SIZE;
      let d = Infinity;
      for (const s of strokes) for (let i = 1; i < s.length; i++) d = Math.min(d, segDist(px, py, s[i - 1][0], s[i - 1][1], s[i][0], s[i][1]));
      out.push(+Math.max(0, Math.min(1, 1 - (d - pen) / 0.045)).toFixed(3));
    }
  return out;
}

export function makeDigits(seed: number, perDigit: number): { digit: number; pixels: Vec }[] {
  const rng = seededRng(seed);
  const out: { digit: number; pixels: Vec }[] = [];
  for (let i = 0; i < perDigit; i++) for (let d = 0; d < 10; d++) out.push({ digit: d, pixels: drawDigit(d, rng) });
  return out;
}

export const MAX_COMPONENTS = 40;

let digitCache: { train: { digit: number; pixels: Vec }[]; test: { digit: number; pixels: Vec }[]; model: PcaModel } | null = null;

/** 300 training digits, one new example of each digit, and the PCA fitted to the training set. Built on first use. */
export function digitData() {
  if (!digitCache) {
    const train = makeDigits(31, 30);
    const test = makeDigits(731, 1);
    digitCache = { train, test, model: fitPca(train.map((t) => t.pixels), MAX_COMPONENTS) };
  }
  return digitCache;
}

/** Mean squared pixel error of rebuilding x from its first k components. */
export function reconstructionError(m: PcaModel, x: Vec, k: number) {
  const r = reconstruct(m, project(m, x, k));
  return r.reduce((s, v, i) => s + (v - x[i]) ** 2, 0) / x.length;
}
