// Fine-tuning and LoRA, small enough to run in the browser.
//
//  - layerSteps: one input through a frozen layer plus a rank-1 adapter.
//  - startRun / advance: a real tiny network fine-tuned on a new task, either
//    by changing every number or by LoRA (arXiv 2106.09685): freeze W, train
//    B and A, use W + (alpha / r)·B·A. B starts at zero and A is random.
//  - strongest: the best rank-k copy of a change, from its singular values.
//  - loraSize / memoryGB: how many numbers are trained, and the room they take.
//
// The starting network and the adapters on the page are in loraWeights.ts.
// makeBase, and the training here, made them; lora.test.ts repeats it.

import { gaussian, seededRng } from "./random";

// ---------------------------------------------------------------------------
// The tasks: is a point above a wavy line? Each task turns the line.

export type TaskId = "old" | "new" | "third";

export const TASKS: Record<TaskId, { label: string; degrees: number }> = {
  old: { label: "Old task", degrees: 0 },
  new: { label: "New task", degrees: 60 },
  third: { label: "Another task", degrees: -60 },
};

export interface Sample {
  x: number;
  y: number;
  label: 0 | 1;
}

export function labelOf(task: TaskId, x: number, y: number): 0 | 1 {
  const a = (TASKS[task].degrees * Math.PI) / 180;
  const u = x * Math.cos(a) + y * Math.sin(a);
  const v = -x * Math.sin(a) + y * Math.cos(a);
  return v > 0.45 * Math.sin(3.2 * u) ? 1 : 0;
}

export function samples(task: TaskId, n: number, seed: number): Sample[] {
  const rng = seededRng(seed);
  return Array.from({ length: n }, () => {
    const x = rng() * 2 - 1;
    const y = rng() * 2 - 1;
    return { x, y, label: labelOf(task, x, y) };
  });
}

// ---------------------------------------------------------------------------
// The network: 2 inputs, two hidden layers of H, 1 output

export const H = 24;

/** Flat arrays, row by row. w2 is the matrix LoRA adapts. */
export interface Net {
  w1: number[]; // H × 2
  b1: number[]; // H
  w2: number[]; // H × H
  b2: number[]; // H
  w3: number[]; // H
  b3: number[]; // 1
}

const PARTS = ["w1", "b1", "w2", "b2", "w3", "b3"] as const;
export const netSize = (net: Net) => PARTS.reduce((n, p) => n + net[p].length, 0);
const copyNet = (net: Net): Net => ({ w1: [...net.w1], b1: [...net.b1], w2: [...net.w2], b2: [...net.b2], w3: [...net.w3], b3: [...net.b3] });
const zeros = (n: number): number[] => new Array<number>(n).fill(0);

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

function hidden(net: Net, x: number, y: number, h1: number[], h2: number[]): number {
  let z = net.b3[0];
  for (let i = 0; i < H; i++) h1[i] = Math.tanh(net.w1[i * 2] * x + net.w1[i * 2 + 1] * y + net.b1[i]);
  for (let i = 0; i < H; i++) {
    let s = net.b2[i];
    for (let j = 0; j < H; j++) s += net.w2[i * H + j] * h1[j];
    h2[i] = Math.tanh(s);
    z += net.w3[i] * h2[i];
  }
  return z;
}

/** The network's answer for a point: the chance that it is above the line. */
export function predict(net: Net, x: number, y: number): number {
  return sigmoid(hidden(net, x, y, zeros(H), zeros(H)));
}

export const accuracy = (net: Net, data: Sample[]): number => data.filter((s) => (predict(net, s.x, s.y) > 0.5 ? 1 : 0) === s.label).length / data.length;

/** Average gradient of the log-loss over the samples. */
export function gradients(net: Net, data: Sample[]): Net {
  const g: Net = { w1: zeros(H * 2), b1: zeros(H), w2: zeros(H * H), b2: zeros(H), w3: zeros(H), b3: [0] };
  const h1 = zeros(H);
  const h2 = zeros(H);
  const d1 = zeros(H);
  for (const s of data) {
    const e = (sigmoid(hidden(net, s.x, s.y, h1, h2)) - s.label) / data.length;
    g.b3[0] += e;
    d1.fill(0);
    for (let i = 0; i < H; i++) {
      g.w3[i] += e * h2[i];
      const d2 = e * net.w3[i] * (1 - h2[i] * h2[i]);
      g.b2[i] += d2;
      for (let j = 0; j < H; j++) {
        g.w2[i * H + j] += d2 * h1[j];
        d1[j] += d2 * net.w2[i * H + j];
      }
    }
    for (let j = 0; j < H; j++) {
      const d = d1[j] * (1 - h1[j] * h1[j]);
      g.w1[j * 2] += d * s.x;
      g.w1[j * 2 + 1] += d * s.y;
      g.b1[j] += d;
    }
  }
  return g;
}

// ---------------------------------------------------------------------------
// Adam, for any list of arrays

interface Moments {
  m: number[][];
  v: number[][];
}

const LEARNING_RATE = 0.01;

const startMoments = (arrays: number[][]): Moments => ({ m: arrays.map((a) => zeros(a.length)), v: arrays.map((a) => zeros(a.length)) });

/** One Adam step, in place. `t` counts from 1. */
function adam(values: number[][], grads: number[][], { m, v }: Moments, t: number) {
  const fixM = 1 - 0.9 ** t;
  const fixV = 1 - 0.999 ** t;
  values.forEach((arr, k) => {
    for (let i = 0; i < arr.length; i++) {
      const g = grads[k][i];
      m[k][i] = 0.9 * m[k][i] + 0.1 * g;
      v[k][i] = 0.999 * v[k][i] + 0.001 * g * g;
      arr[i] -= (LEARNING_RATE * (m[k][i] / fixM)) / (Math.sqrt(v[k][i] / fixV) + 1e-8);
    }
  });
}

// ---------------------------------------------------------------------------
// Fine-tuning

/** A rank-r add-on for w2: B is H × r, A is r × H. */
export interface Adapter {
  rank: number;
  b: number[];
  a: number[];
}

/** B·A, written out as one H × H matrix. We set alpha = r, so its scale is 1. */
export function adapterChange({ rank, a, b }: Adapter): number[] {
  const out = zeros(H * H);
  for (let i = 0; i < H; i++) for (let k = 0; k < rank; k++) for (let j = 0; j < H; j++) out[i * H + j] += b[i * rank + k] * a[k * H + j];
  return out;
}

/** The network with a change added to w2. The original is left alone. */
export const withChange = (net: Net, change: number[]): Net => ({ ...net, w2: net.w2.map((w, i) => w + change[i]) });
export const plugIn = (net: Net, adapter: Adapter | null): Net => (adapter ? withChange(net, adapterChange(adapter)) : net);

export type Method = { kind: "full" } | { kind: "matrix" } | { kind: "lora"; rank: number };

export interface Run {
  method: Method;
  step: number;
  /** The frozen starting network. */
  base: Net;
  /** The network as it stands now, adapter included. */
  net: Net;
  adapter: Adapter | null;
  moments: Moments;
}

export const TRAIN_POINTS = 240;
export const RUN_STEPS = 600;
export const STARTS = 20;

/** How many numbers a method trains. */
export function trained(method: Method): number {
  if (method.kind === "lora") return 2 * H * method.rank;
  return method.kind === "matrix" ? H * H : H * 2 + H + H * H + H + H + 1;
}

const moving = (run: Pick<Run, "method" | "net" | "adapter">): number[][] => {
  if (run.adapter) return [run.adapter.b, run.adapter.a];
  return run.method.kind === "matrix" ? [run.net.w2] : PARTS.map((p) => run.net[p]);
};

export function startRun(base: Net, method: Method, seed: number): Run {
  const rng = seededRng(1000 + seed);
  const adapter: Adapter | null =
    method.kind === "lora" ? { rank: method.rank, b: zeros(H * method.rank), a: Array.from({ length: method.rank * H }, () => gaussian(rng) * 0.3) } : null;
  const run = { method, step: 0, base, net: copyNet(base), adapter };
  return { ...run, moments: startMoments(moving(run)) };
}

/** Train for some more steps. Returns a new run. */
export function advance(run: Run, data: Sample[], steps: number): Run {
  const net = copyNet(run.net);
  const adapter = run.adapter && { ...run.adapter, a: [...run.adapter.a], b: [...run.adapter.b] };
  const next: Run = { ...run, net, adapter, step: run.step + steps, moments: { m: run.moments.m.map((a) => [...a]), v: run.moments.v.map((a) => [...a]) } };
  const arrays = moving(next);
  for (let t = run.step + 1; t <= next.step; t++) {
    const g = gradients(net, data);
    if (!adapter) {
      adam(arrays, run.method.kind === "matrix" ? [g.w2] : PARTS.map((p) => g[p]), next.moments, t);
      continue;
    }
    // The gradient for B is G·Aᵀ, and for A it is Bᵀ·G.
    const { rank, a, b } = adapter;
    const gb = zeros(b.length);
    const ga = zeros(a.length);
    for (let i = 0; i < H; i++)
      for (let j = 0; j < H; j++)
        for (let k = 0; k < rank; k++) {
          gb[i * rank + k] += g.w2[i * H + j] * a[k * H + j];
          ga[k * H + j] += b[i * rank + k] * g.w2[i * H + j];
        }
    adam(arrays, [gb, ga], next.moments, t);
    net.w2 = withChange(run.base, adapterChange(adapter)).w2;
  }
  return next;
}

/** Train a network from scratch on the old task. Made the one in loraWeights.ts. */
export function makeBase(seed: number, steps: number): Net {
  const rng = seededRng(seed);
  const random = (n: number, size: number) => Array.from({ length: n }, () => gaussian(rng) * size);
  const net: Net = { w1: random(H * 2, 1), b1: zeros(H), w2: random(H * H, 0.3), b2: zeros(H), w3: random(H, 0.3), b3: [0] };
  return advance(startRun(net, { kind: "full" }, 0), samples("old", 400, 1), steps).net;
}

// ---------------------------------------------------------------------------
// The strongest patterns in a change (singular value decomposition)

export interface Patterns {
  /** Strengths, biggest first. */
  values: number[];
  left: number[][];
  right: number[][];
}

/** SVD of an n × n matrix by one-sided Jacobi rotations. */
export function patterns(m: number[], n = H): Patterns {
  // cols[j] is column j of M·V; v[j] is column j of V.
  const cols = Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, i) => m[i * n + j]));
  const v = Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, i) => (i === j ? 1 : 0)));
  const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        const a = dot(cols[p], cols[p]);
        const b = dot(cols[q], cols[q]);
        const c = dot(cols[p], cols[q]);
        if (Math.abs(c) <= 1e-12 * Math.sqrt(a * b) || c === 0) continue;
        off = 1;
        const z = (b - a) / (2 * c);
        const t = (z < 0 ? -1 : 1) / (Math.abs(z) + Math.sqrt(1 + z * z));
        const cs = 1 / Math.sqrt(1 + t * t);
        for (const set of [cols, v])
          for (let i = 0; i < n; i++) {
            const x = set[p][i];
            const y = set[q][i];
            set[p][i] = cs * (x - t * y);
            set[q][i] = cs * (t * x + y);
          }
      }
    if (!off) break;
  }
  const order = cols.map((c, j) => ({ j, s: Math.sqrt(dot(c, c)) })).sort((a, b) => b.s - a.s);
  return {
    values: order.map((o) => o.s),
    left: order.map(({ j, s }) => cols[j].map((x) => (s > 1e-12 ? x / s : 0))),
    right: order.map(({ j }) => v[j]),
  };
}

/** The best copy of the change that k patterns can make. */
export function strongest({ values, left, right }: Patterns, k: number): number[] {
  const n = values.length;
  const out = zeros(n * n);
  for (let p = 0; p < k; p++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out[i * n + j] += values[p] * left[p][i] * right[p][j];
  return out;
}

// ---------------------------------------------------------------------------
// One layer by hand: a frozen 3 × 3 matrix and a rank-1 adapter

export const EXAMPLE = {
  x: [1, 2, -1],
  w: [
    [0.5, 0.2, 0.1],
    [-0.3, 0.8, 0.4],
    [0.6, -0.1, 0.9],
  ],
  a: [0.4, 0.5, -0.1],
  b: [1, -0.5, 0.2],
};

export type LayerPhase = "frozen" | "down" | "up" | "add";

export interface LayerStep {
  phase: LayerPhase;
  title: string;
  explanation: string;
  base: number[];
  /** What A makes of the input: one number, because the rank is 1. */
  squeezed: number | null;
  change: number[] | null;
  out: number[] | null;
}

const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

export function layerSteps({ x, w, a, b } = EXAMPLE): LayerStep[] {
  const base = w.map((row) => dot(row, x));
  const squeezed = dot(a, x);
  const change = b.map((v) => v * squeezed);
  const blank = { base, squeezed: null, change: null, out: null };
  return [
    { ...blank, phase: "frozen", title: "The frozen matrix answers as before", explanation: "The input goes through W exactly as it did before fine-tuning. None of its 9 numbers will change." },
    { ...blank, phase: "down", squeezed, title: "A squeezes the input", explanation: "The same input also goes through A, which has just 3 numbers. It comes out as a single number, because the rank is 1." },
    { ...blank, phase: "up", squeezed, change, title: "B spreads it back out", explanation: "B has 3 numbers too. It turns that single number back into 3, the same size as W's answer. This is the correction." },
    { base, squeezed, change, out: base.map((v, i) => v + change[i]), phase: "add", title: "Add the two", explanation: "The correction is added to the old answer. Training only ever changes A and B, so 6 numbers learn instead of 9. In a big matrix the saving is enormous." },
  ];
}

// ---------------------------------------------------------------------------
// Size and memory

export const loraSize = (width: number, rank: number) => ({ full: width * width, lora: 2 * width * rank, share: (2 * rank) / width });

export type Plan = "full" | "lora" | "qlora";

/** Adapter size as a share of the model: the common 0.2% used in the QLoRA paper. */
export const ADAPTER_SHARE = 0.002;
/** Each trained number: 2 bytes for it, 2 for its gradient and 8 for Adam's two running averages. */
export const TRAINED_BYTES = 12;
/** QLoRA: 4 bits each, plus 0.127 bits for the constants that unpack them. */
export const PACKED_BYTES = 4.127 / 8;

/** Gigabytes for the numbers alone. Training needs more on top, for the text being processed. */
export function memoryGB(plan: Plan, billions: number): number {
  if (plan === "full") return billions * TRAINED_BYTES;
  return billions * ((plan === "lora" ? 2 : PACKED_BYTES) + ADAPTER_SHARE * TRAINED_BYTES);
}
