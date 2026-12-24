// Mixture of experts, small enough to run in the browser.
//
//  - routeSteps: one word through a top-2 layer, as in Mixtral
//    (arXiv 2401.04088): score, keep the best, softmax, mix.
//  - makeModel / train / evaluate: a real tiny model, 4 linear experts and a
//    linear router, 1 expert per input as in Switch Transformer
//    (arXiv 2101.03961), with that paper's load balancing loss.
//  - fillExperts: expert capacity, the same paper's Equation 3.
//  - modelSize: Mixtral's sizes with the number of experts changed.

import { seededRng } from "./random";

export function softmax(xs: number[]): number[] {
  const m = Math.max(...xs);
  const e = xs.map((x) => Math.exp(x - m));
  const total = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / total);
}

/** Indices of the k highest scores, best first. */
export const topK = (scores: number[], k: number): number[] =>
  scores
    .map((_, i) => i)
    .sort((a, b) => scores[b] - scores[a] || a - b)
    .slice(0, k);

// ---------------------------------------------------------------------------
// One word through the layer

/** Made-up router scores for the words of one sentence, one per expert. */
export const WORDS: { word: string; scores: number[] }[] = [
  { word: "The", scores: [0.4, 2.1, -0.3, 0.2, 1.5, -1.1, 0.6, -0.5] },
  { word: "bank", scores: [1.8, -0.4, 0.3, 2.6, -0.9, 0.1, 0.7, -1.2] },
  { word: "raised", scores: [-0.6, 0.5, 2.4, 0.8, -0.2, 1.9, -1.0, 0.3] },
  { word: "its", scores: [0.1, 1.9, -0.7, -0.2, 2.2, 0.4, -0.8, 0.0] },
  { word: "rates", scores: [1.2, -0.9, 0.6, 2.0, 0.3, -0.4, -0.1, 0.9] },
];

export type RoutePhase = "score" | "keep" | "share" | "mix";

export interface RouteStep {
  phase: RoutePhase;
  title: string;
  explanation: string;
  scores: number[];
  /** The chosen experts, best first. Empty until they are chosen. */
  chosen: number[];
  /** Their shares, in the same order. Empty until softmax. */
  shares: number[];
}

export function routeSteps({ word, scores }: { word: string; scores: number[] }): RouteStep[] {
  const chosen = topK(scores, 2);
  const shares = softmax(chosen.map((i) => scores[i]));
  const [a, b] = chosen.map((i) => i + 1);
  const pct = shares.map((s) => Math.round(s * 100));
  return [
    {
      phase: "score",
      title: "The router scores every expert",
      explanation: `The router is one small layer. It looks at the word “${word}” in its sentence and gives each expert a score.`,
      scores,
      chosen: [],
      shares: [],
    },
    {
      phase: "keep",
      title: "Only the best 2 are kept",
      explanation: `Experts ${a} and ${b} score highest. The other ${scores.length - 2} do no work at all for this word. That is where the saving comes from.`,
      scores,
      chosen,
      shares: [],
    },
    {
      phase: "share",
      title: "The 2 scores become shares",
      explanation: `Softmax turns the two scores into shares that add up to 100%: ${pct[0]}% and ${pct[1]}%.`,
      scores,
      chosen,
      shares,
    },
    {
      phase: "mix",
      title: "The answers are mixed",
      explanation:
        "Both experts work on the word. Their answers are added together, each counted by its share. The next layer has its own router and its own experts, and may choose differently.",
      scores,
      chosen,
      shares,
    },
  ];
}

/** The whole sentence at once: each word's two experts, and how many words each expert gets. */
export function routeSentence(): { picks: number[][]; load: number[] } {
  const picks = WORDS.map((w) => topK(w.scores, 2));
  return { picks, load: WORDS[0].scores.map((_, e) => picks.filter((p) => p.includes(e)).length) };
}

// ---------------------------------------------------------------------------
// A tiny model that really trains

export const EXPERTS = 4;
export const TOTAL_STEPS = 1500;
export const STARTS = 30;
/** Below this share of the inputs, we say an expert has almost no work. */
export const IDLE_SHARE = 0.05;
const BATCH = 64;
const RATE = 0.1;

export const PUSHES = [
  { label: "No push", alpha: 0 },
  { label: "A gentle push", alpha: 0.1 },
  { label: "Too strong a push", alpha: 1 },
] as const;

type Row = [number, number, number];

export interface MoeModel {
  router: Row[];
  experts: Row[];
  /** Where the random numbers for the next batch start. */
  rng: number;
  step: number;
}

/** The answer to learn: a different simple rule in each quarter of the map. */
const RULES: Row[] = [
  [1.5, 0.5, 1],
  [-1.5, 0.5, -1],
  [0.5, -1.5, 1],
  [-0.5, 1.5, -1],
];
const line = (w: Row, x: number, y: number) => w[0] * x + w[1] * y + w[2];
export const target = (x: number, y: number) => line(RULES[(x > 0 ? 1 : 0) + (y > 0 ? 2 : 0)], x, y);

// seededRng moves its state on by this much for each number it gives.
const RNG_STEP = 0x6d2b79f5;

export function makeModel(seed: number): MoeModel {
  const rng = seededRng(seed);
  const row = (size: number): Row => [(rng() * 2 - 1) * size, (rng() * 2 - 1) * size, (rng() * 2 - 1) * size];
  const router: Row[] = [];
  const experts: Row[] = [];
  for (let k = 0; k < EXPERTS; k++) {
    router.push(row(0.5));
    experts.push(row(0.3));
  }
  return { router, experts, rng: (seed + EXPERTS * 6 * RNG_STEP) >>> 0, step: 0 };
}

/** The router's probabilities for one input, and the expert it goes to. */
export function route(m: MoeModel, x: number, y: number): { probs: number[]; expert: number } {
  const probs = softmax(m.router.map((w) => line(w, x, y)));
  return { probs, expert: topK(probs, 1)[0] };
}

/** The chosen expert's answer, times its probability, so the router learns too. */
export function predict(m: MoeModel, x: number, y: number): number {
  const { probs, expert } = route(m, x, y);
  return probs[expert] * line(m.experts[expert], x, y);
}

/**
 * Plain gradient descent on: mean squared error + alpha · N · Σ fᵢPᵢ, where fᵢ is
 * the share of the batch sent to expert i and Pᵢ its mean router probability.
 * Returns a new model; the one passed in is not changed.
 */
export function train(m: MoeModel, alpha: number, steps: number): MoeModel {
  const router = m.router.map((r): Row => [...r]);
  const experts = m.experts.map((r): Row => [...r]);
  const now: MoeModel = { router, experts, rng: m.rng, step: m.step };
  const rng = seededRng(m.rng);
  for (let s = 0; s < steps; s++) {
    const batch = Array.from({ length: BATCH }, () => {
      const x = rng() * 2 - 1;
      const y = rng() * 2 - 1;
      return { x, y, ...route(now, x, y) };
    });
    const f = Array.from({ length: EXPERTS }, (_, k) => batch.filter((p) => p.expert === k).length / BATCH);
    const gRouter = router.map((): Row => [0, 0, 0]);
    const gExperts = experts.map((): Row => [0, 0, 0]);
    for (const { x, y, probs, expert } of batch) {
      const input: Row = [x, y, 1];
      const answer = line(experts[expert], x, y);
      const error = probs[expert] * answer - target(x, y);
      const meanLoad = probs.reduce((sum, p, k) => sum + p * f[k], 0);
      for (let j = 0; j < 3; j++) {
        gExperts[expert][j] += (2 * error * probs[expert] * input[j]) / BATCH;
        for (let k = 0; k < EXPERTS; k++) {
          const fromError = 2 * error * answer * probs[expert] * ((k === expert ? 1 : 0) - probs[k]);
          const fromBalance = alpha * EXPERTS * probs[k] * (f[k] - meanLoad);
          gRouter[k][j] += ((fromError + fromBalance) * input[j]) / BATCH;
        }
      }
    }
    for (let k = 0; k < EXPERTS; k++) {
      for (let j = 0; j < 3; j++) {
        router[k][j] -= RATE * gRouter[k][j];
        experts[k][j] -= RATE * gExperts[k][j];
      }
    }
  }
  return { router, experts, rng: (m.rng + steps * BATCH * 2 * RNG_STEP) >>> 0, step: m.step + steps };
}

/** Mean squared error, and each expert's share of the inputs, on an even grid. */
export function evaluate(m: MoeModel, n = 32): { loss: number; share: number[] } {
  let loss = 0;
  const share = Array<number>(EXPERTS).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = ((i + 0.5) / n) * 2 - 1;
      const y = ((j + 0.5) / n) * 2 - 1;
      loss += (predict(m, x, y) - target(x, y)) ** 2 / (n * n);
      share[route(m, x, y).expert] += 1 / (n * n);
    }
  }
  return { loss, share };
}

// ---------------------------------------------------------------------------
// Expert capacity

export const BATCH_WORDS = 16;
export const SPREADS = [
  { label: "Evenly", load: [4, 4, 4, 4] },
  { label: "A bit uneven", load: [6, 4, 4, 2] },
  { label: "Very uneven", load: [9, 4, 2, 1] },
];
export const FACTORS = [1, 1.25, 1.5, 2];

/** Places per expert = words ÷ experts × capacity factor; words over that skip. */
export function fillExperts(load: number[], factor: number): { capacity: number; skipped: number; empty: number } {
  const words = load.reduce((a, b) => a + b, 0);
  const capacity = Math.ceil((words / load.length) * factor);
  return {
    capacity,
    skipped: load.reduce((sum, n) => sum + Math.max(0, n - capacity), 0),
    empty: load.reduce((sum, n) => sum + Math.max(0, capacity - n), 0),
  };
}

export interface PlacedWord {
  expert: number;
  /** Its place inside the expert, or null when the expert is full. */
  place: number | null;
  /** Its place in the line of skipped words, or null when it got in. */
  skip: number | null;
}

/** The words in the order they arrive, taking turns between experts, and where each ends up. */
export function placeWords(load: number[], factor: number): PlacedWord[] {
  const { capacity } = fillExperts(load, factor);
  const words: PlacedWord[] = [];
  let skipped = 0;
  for (let n = 0; n < Math.max(...load); n++) {
    load.forEach((count, expert) => {
      if (n >= count) return;
      words.push(n < capacity ? { expert, place: n, skip: null } : { expert, place: null, skip: skipped++ });
    });
  }
  return words;
}

// ---------------------------------------------------------------------------
// Size: Mixtral 8x7B's own sizes (Table 1), with the experts changed

const MIXTRAL = { layers: 32, dim: 4096, hidden: 14336, kvHeads: 8, headDim: 128, vocab: 32000 };

export function modelSize(experts: number, used: number): { total: number; active: number; memoryGB: number } {
  const { layers, dim, hidden, kvHeads, headDim, vocab } = MIXTRAL;
  const attention = 2 * dim * dim + 2 * dim * kvHeads * headDim;
  const shared = layers * attention + 2 * vocab * dim;
  const expert = layers * 3 * dim * hidden;
  const total = shared + experts * expert;
  return { total, active: shared + Math.min(used, experts) * expert, memoryGB: (total * 2) / 1e9 };
}
