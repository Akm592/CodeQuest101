// One Transformer layer from "Attention Is All You Need" (Vaswani et al., 2017),
// small enough to print every number.
//
// The computation is the paper's:
//   x      = embedding(token) · √d_model + PE(position)                (§3.4, §3.5)
//   head_i = softmax(x W_Qᵢ (x W_Kᵢ)ᵀ / √d_k [+ mask]) · x W_Vᵢ        (Eq. 1)
//   attn   = concat(head_1 … head_h) · W_O                             (§3.2.2)
//   a      = LayerNorm(x + attn)                                       (§3.1, "Add & Norm")
//   ffn    = max(0, a W₁ + b₁) W₂ + b₂                                 (Eq. 2)
//   out    = LayerNorm(a + ffn)
//   PE(pos, 2i) = sin(pos / 10000^(2i/d_model)), PE(pos, 2i+1) = cos(…)
//
// What is not the paper's: the sizes (d_model 8, 2 heads, d_ff 32 instead of
// 512, 8, 2048) and the weights, which are seeded random numbers, not trained.
// The page says so: the lesson is the path the data takes and the shape at
// each stage, not what these particular numbers mean. Dropout is left out,
// as it is at inference time.

import type { BaseStep } from "../algorithms/types";
import { gaussian, seededRng } from "./random";

export type Matrix = number[][];

export const D_MODEL = 8;
export const HEADS = 2;
export const D_K = D_MODEL / HEADS;
export const D_FF = 4 * D_MODEL; // the paper's ratio: 2048 = 4 × 512
export const LN_EPS = 1e-6;

// ---------------------------------------------------------------------------
// Matrix helpers.

export const matmul = (a: Matrix, b: Matrix): Matrix => a.map((row) => b[0].map((_, j) => row.reduce((s, v, k) => s + v * b[k][j], 0)));
export const transpose = (a: Matrix): Matrix => a[0].map((_, j) => a.map((r) => r[j]));
export const add = (a: Matrix, b: Matrix): Matrix => a.map((r, i) => r.map((v, j) => v + b[i][j]));
const addRow = (a: Matrix, b: number[]): Matrix => a.map((r) => r.map((v, j) => v + b[j]));
const scale = (a: Matrix, s: number): Matrix => a.map((r) => r.map((v) => v * s));
export const cols = (a: Matrix, from: number, to: number): Matrix => a.map((r) => r.slice(from, to));
const hconcat = (ms: Matrix[]): Matrix => ms[0].map((_, i) => ms.flatMap((m) => m[i]));

export function softmaxRow(xs: number[]): number[] {
  const m = Math.max(...xs);
  const ex = xs.map((x) => (x === -Infinity ? 0 : Math.exp(x - m)));
  const total = ex.reduce((a, b) => a + b, 0);
  return ex.map((e) => e / total);
}

/** Normalise each row to mean 0 and variance 1 (then γ = 1, β = 0, as at initialisation). */
export function layerNorm(a: Matrix, eps = LN_EPS): Matrix {
  return a.map((r) => {
    const mean = r.reduce((s, v) => s + v, 0) / r.length;
    const variance = r.reduce((s, v) => s + (v - mean) ** 2, 0) / r.length;
    return r.map((v) => (v - mean) / Math.sqrt(variance + eps));
  });
}

export const relu = (a: Matrix): Matrix => a.map((r) => r.map((v) => Math.max(0, v)));

// ---------------------------------------------------------------------------
// Positional encoding.

export function positionalEncoding(positions: number, d = D_MODEL): Matrix {
  return Array.from({ length: positions }, (_, pos) =>
    Array.from({ length: d }, (_, j) => {
      const i = Math.floor(j / 2);
      const angle = pos / 10000 ** ((2 * i) / d);
      return j % 2 === 0 ? Math.sin(angle) : Math.cos(angle);
    }),
  );
}

// ---------------------------------------------------------------------------
// Weights: seeded, scaled like a standard initialisation (≈ 1/√fan-in).

export interface LayerWeights {
  embedding: Map<string, number[]>;
  wq: Matrix[];
  wk: Matrix[];
  wv: Matrix[];
  wo: Matrix;
  w1: Matrix;
  b1: number[];
  w2: Matrix;
  b2: number[];
}

function randomMatrix(rows: number, columns: number, rng: () => number, std: number): Matrix {
  return Array.from({ length: rows }, () => Array.from({ length: columns }, () => gaussian(rng) * std));
}

export const VOCAB = ["the", "cat", "sat", "on", "mat", "dog", "chased", "ball", "a", "it", "was", "tired"] as const;

export function makeWeights(seed = 3): LayerWeights {
  const rng = seededRng(seed);
  const embedding = new Map<string, number[]>();
  // Embeddings start small (≈ 1/√d_model), and the paper multiplies them by √d_model (§3.4, which gives no reason; a common explanation is to match their scale to the positional encoding).
  for (const w of VOCAB) embedding.set(w, randomMatrix(1, D_MODEL, rng, 1 / Math.sqrt(D_MODEL))[0]);
  const proj = () => randomMatrix(D_MODEL, D_K, rng, 1 / Math.sqrt(D_MODEL));
  return {
    embedding,
    wq: Array.from({ length: HEADS }, proj),
    wk: Array.from({ length: HEADS }, proj),
    wv: Array.from({ length: HEADS }, proj),
    wo: randomMatrix(D_MODEL, D_MODEL, rng, 1 / Math.sqrt(D_MODEL)),
    w1: randomMatrix(D_MODEL, D_FF, rng, 1 / Math.sqrt(D_MODEL)),
    b1: randomMatrix(1, D_FF, rng, 0.1)[0],
    w2: randomMatrix(D_FF, D_MODEL, rng, 1 / Math.sqrt(D_FF)),
    b2: randomMatrix(1, D_MODEL, rng, 0.1)[0],
  };
}

// ---------------------------------------------------------------------------
// The forward pass, keeping every intermediate.

export interface HeadTrace {
  q: Matrix;
  k: Matrix;
  v: Matrix;
  /** Q Kᵀ / √d_k, with −∞ where the mask hides a word. */
  scores: Matrix;
  weights: Matrix;
  out: Matrix;
}

export interface LayerTrace {
  tokens: string[];
  embedded: Matrix;
  scaled: Matrix;
  pe: Matrix;
  x: Matrix;
  heads: HeadTrace[];
  concat: Matrix;
  attn: Matrix;
  residual1: Matrix;
  norm1: Matrix;
  hidden: Matrix;
  ffn: Matrix;
  residual2: Matrix;
  out: Matrix;
}

export interface LayerOptions {
  /** Hide later words (decoder self-attention). */
  causal: boolean;
  /** Add positional encoding (off shows why it is needed). */
  positions: boolean;
}

export function tokenizeSentence(sentence: string): string[] {
  return sentence.toLowerCase().match(/[a-z]+/g) ?? [];
}

export function encoderLayer(tokens: readonly string[], w: LayerWeights, opts: LayerOptions): LayerTrace {
  const unknown = tokens.find((t) => !w.embedding.has(t));
  if (unknown) throw new RangeError(`“${unknown}” is not in this toy vocabulary.`);
  const embedded = tokens.map((t) => [...w.embedding.get(t)!]);
  const scaled = scale(embedded, Math.sqrt(D_MODEL));
  const pe = positionalEncoding(tokens.length);
  const x = opts.positions ? add(scaled, pe) : scaled;

  const heads: HeadTrace[] = w.wq.map((_, h) => {
    const q = matmul(x, w.wq[h]);
    const k = matmul(x, w.wk[h]);
    const v = matmul(x, w.wv[h]);
    const scores = matmul(q, transpose(k)).map((r, i) => r.map((s, j) => (opts.causal && j > i ? -Infinity : s / Math.sqrt(D_K))));
    const weights = scores.map(softmaxRow);
    return { q, k, v, scores, weights, out: matmul(weights, v) };
  });

  const concat = hconcat(heads.map((h) => h.out));
  const attn = matmul(concat, w.wo);
  const residual1 = add(x, attn);
  const norm1 = layerNorm(residual1);
  const hidden = relu(addRow(matmul(norm1, w.w1), w.b1));
  const ffn = addRow(matmul(hidden, w.w2), w.b2);
  const residual2 = add(norm1, ffn);
  return { tokens: [...tokens], embedded, scaled, pe, x, heads, concat, attn, residual1, norm1, hidden, ffn, residual2, out: layerNorm(residual2) };
}

// ---------------------------------------------------------------------------
// The paper's sizes, and what they cost.

export interface ModelSize {
  label: string;
  layers: number;
  dModel: number;
  dFf: number;
  heads: number;
  vocab: number;
}

/** Table 3 of the paper; the vocabulary is the shared English–German one of about 37,000 tokens. */
export const PAPER_MODELS: ModelSize[] = [
  { label: "Transformer (base)", layers: 6, dModel: 512, dFf: 2048, heads: 8, vocab: 37000 },
  { label: "Transformer (big)", layers: 6, dModel: 1024, dFf: 4096, heads: 16, vocab: 37000 },
];

/** Weights and biases in each part, counted from the formulas above. */
export function parameterCount(m: ModelSize) {
  const d = m.dModel;
  const attention = 4 * d * d; // W_Q, W_K, W_V, W_O, all heads together; the paper's attention has no biases
  const ffn = d * m.dFf + m.dFf + m.dFf * d + d;
  const norm = 2 * d; // γ and β
  const encoderLayer = attention + ffn + 2 * norm;
  const decoderLayer = 2 * attention + ffn + 3 * norm; // self-attention + cross-attention
  const embeddings = m.vocab * d; // shared by both embeddings and the output layer, as in the paper
  return {
    attention,
    ffn,
    norm,
    encoderLayer,
    decoderLayer,
    embeddings,
    total: embeddings + m.layers * (encoderLayer + decoderLayer),
  };
}

/** The paper's learning-rate schedule (Eq. 3): warm up linearly, then decay as 1/√step. */
export const learningRate = (step: number, dModel = 512, warmup = 4000) => dModel ** -0.5 * Math.min(step ** -0.5, step * warmup ** -1.5);

// ---------------------------------------------------------------------------
// The stepper: one sentence through one layer.

export type LayerPhase = "tokens" | "embed" | "position" | "qkv" | "scores" | "softmax" | "mix" | "concat" | "addnorm1" | "ffn" | "addnorm2";

export interface LayerStep extends BaseStep {
  phase: LayerPhase;
  trace: LayerTrace;
  /** The head shown in attention steps. */
  head: number;
}

const f2 = (v: number) => v.toFixed(2);

export function buildLayerSteps(tokens: readonly string[], w: LayerWeights, opts: LayerOptions, head = 0): LayerStep[] {
  const t = encoderLayer(tokens, w, opts);
  const n = tokens.length;
  const shape = (rows: number, c: number) => `${rows} × ${c}`;
  const mk = (phase: LayerPhase, explanation: string, done = false): LayerStep => ({ phase, trace: t, head, explanation, done });
  const hw = t.heads[head].weights;
  const lastRow = hw[n - 1];
  const top = lastRow.indexOf(Math.max(...lastRow));
  const mean = (r: number[]) => r.reduce((s, v) => s + v, 0) / r.length;
  return [
    mk("tokens", `The sentence arrives as ${n} tokens: ${tokens.map((x) => `“${x}”`).join(", ")}. A real model would get their ids from a tokenizer.`),
    mk("embed", `Look up each token's embedding: a row of ${D_MODEL} numbers. The paper then multiplies them by √d_model = √${D_MODEL} ≈ ${f2(Math.sqrt(D_MODEL))}. The input is now a ${shape(n, D_MODEL)} matrix, one row per token.`),
    mk(
      "position",
      opts.positions
        ? `Attention has no idea of word order, so add a positional encoding: a fixed pattern of sines and cosines, different for every position. Same shape, ${shape(n, D_MODEL)}.`
        : "Positional encoding is switched off. Without it, attention treats the sentence as a bag of words: shuffle the words and each one's output is unchanged, just reordered (with the causal mask on, each word still sees which words came before it, but not their order).",
    ),
    mk("qkv", `Each of the ${HEADS} heads multiplies the input by its own W_Q, W_K and W_V (${D_MODEL} × ${D_K} each), giving queries, keys and values of shape ${shape(n, D_K)}. Head ${head + 1} is shown.`),
    mk(
      "scores",
      `Score every query against every key: Q Kᵀ ÷ √d_k = √${D_K} = ${f2(Math.sqrt(D_K))}. That's a ${shape(n, n)} table: row i says how well word i's query matches each word's key.` +
        (opts.causal ? " With the causal mask, every score above the diagonal becomes −∞: a word can't look at words after it." : ""),
    ),
    mk("softmax", `Softmax turns each row into shares that add up to 1. Here the last word, “${tokens[n - 1]}”, puts ${Math.round(lastRow[top] * 100)}% of its attention on “${tokens[top]}”. These weights are random, not trained, so the pattern itself means nothing yet.`),
    mk("mix", `Each word's output is the weighted average of every word's value: weights (${shape(n, n)}) × V (${shape(n, D_K)}) = ${shape(n, D_K)}. Every head does this at the same time, with its own weights.`),
    mk("concat", `Put the ${HEADS} heads' outputs side by side (${HEADS} × ${D_K} = ${D_MODEL} columns) and multiply by W_O (${D_MODEL} × ${D_MODEL}). The attention result is back to ${shape(n, D_MODEL)}, the same shape as the input.`),
    mk("addnorm1", `Add & Norm: add the input back on (the residual connection), then normalise each row to mean 0 and variance 1. Row 1's mean goes from ${f2(mean(t.residual1[0]))} to ${f2(mean(t.norm1[0]))}.`),
    mk("ffn", `The feed-forward network runs on each word separately: widen to d_ff = ${D_FF} numbers, apply ReLU (negatives become 0: ${Math.round((t.hidden.flat().filter((v) => v === 0).length / t.hidden.flat().length) * 100)}% of them here), then shrink back to ${D_MODEL}.`),
    mk("addnorm2", `Add & Norm again. The output is ${shape(n, D_MODEL)}, exactly the shape that came in, so the paper stacks ${PAPER_MODELS[0].layers} of these layers, each feeding the next.`, true),
  ];
}
