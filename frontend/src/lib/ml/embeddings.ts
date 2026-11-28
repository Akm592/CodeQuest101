// Embeddings: words as vectors, closeness as similarity.
//
// Two sets of vectors on this page:
//   - A toy vocabulary with six named dimensions, set by hand so every number
//     can be read and the arithmetic checked by eye. Real embeddings learn
//     hundreds of dimensions that have no names; the page says so.
//   - Real 384-dimensional vectors from the MiniLM sentence model, recorded
//     for the RAG page's handbook passages and questions (lib/ml/ragData.ts).
//
// Similarity is cosine similarity throughout; 2-D maps are a principal
// component projection, computed here by power iteration.

import type { BaseStep } from "../algorithms/types";
import { RAG_DATA } from "./ragData";
import { cosineSimilarity } from "./vectorMath";

export { cosineSimilarity } from "./vectorMath";

export const DIMS = ["royal", "male", "female", "grown-up", "animal", "food"] as const;

export type Group = "royalty" | "people" | "animals" | "food";

export interface ToyWord {
  word: string;
  group: Group;
  v: number[];
}

/** Hand-set: royal, male, female, grown-up, animal, food. */
export const TOY: ToyWord[] = [
  { word: "king", group: "royalty", v: [1, 1, 0, 1, 0, 0] },
  { word: "queen", group: "royalty", v: [1, 0, 1, 1, 0, 0] },
  { word: "prince", group: "royalty", v: [1, 1, 0, 0.2, 0, 0] },
  { word: "princess", group: "royalty", v: [1, 0, 1, 0.2, 0, 0] },
  { word: "man", group: "people", v: [0, 1, 0, 1, 0, 0] },
  { word: "woman", group: "people", v: [0, 0, 1, 1, 0, 0] },
  { word: "boy", group: "people", v: [0, 1, 0, 0.2, 0, 0] },
  { word: "girl", group: "people", v: [0, 0, 1, 0.2, 0, 0] },
  { word: "dog", group: "animals", v: [0, 0.1, 0.1, 0.8, 1, 0] },
  { word: "puppy", group: "animals", v: [0, 0.1, 0.1, 0.1, 1, 0] },
  { word: "cat", group: "animals", v: [0, 0.1, 0.1, 0.8, 0.9, 0] },
  { word: "kitten", group: "animals", v: [0, 0.1, 0.1, 0.1, 0.9, 0] },
  { word: "apple", group: "food", v: [0, 0, 0, 0, 0, 1] },
  { word: "bread", group: "food", v: [0, 0, 0, 0.1, 0, 0.95] },
  { word: "pizza", group: "food", v: [0, 0, 0, 0.2, 0, 0.9] },
];

export const toyVector = (word: string) => {
  const w = TOY.find((t) => t.word === word);
  if (!w) throw new RangeError(`“${word}” is not in the toy vocabulary.`);
  return w.v;
};

// ---------------------------------------------------------------------------
// Vector helpers.

export const dot = (a: readonly number[], b: readonly number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
export const norm = (a: readonly number[]) => Math.hypot(...a);
export const addV = (a: readonly number[], b: readonly number[]) => a.map((v, i) => v + b[i]);
export const subV = (a: readonly number[], b: readonly number[]) => a.map((v, i) => v - b[i]);

export interface Neighbour {
  word: string;
  score: number;
}

/** Every other word, most similar first (cosine), ties alphabetical. */
export function neighbours(v: readonly number[], vocab: readonly ToyWord[] = TOY, exclude: readonly string[] = []): Neighbour[] {
  return vocab
    .filter((t) => !exclude.includes(t.word))
    .map((t) => ({ word: t.word, score: cosineSimilarity(v, t.v) }))
    .sort((a, b) => b.score - a.score || a.word.localeCompare(b.word));
}

/** a − b + c, and its nearest word other than the three inputs (as in word2vec's analogy test). */
export function analogy(a: string, b: string, c: string) {
  const target = addV(subV(toyVector(a), toyVector(b)), toyVector(c));
  return { target, ranked: neighbours(target, TOY, [a, b, c]) };
}

export const ANALOGIES: [string, string, string][] = [
  ["king", "man", "woman"],
  ["prince", "boy", "girl"],
  ["puppy", "dog", "cat"],
  ["queen", "woman", "man"],
];

// ---------------------------------------------------------------------------
// Projecting to two dimensions: the two directions along which the points
// spread out most (principal components), found by power iteration.

function topDirection(x: number[][], iterations = 300): number[] {
  const d = x[0].length;
  // A fixed, uneven start, so the result is repeatable.
  let v = Array.from({ length: d }, (_, i) => 1 + ((i * 7) % 5) / 10);
  for (let it = 0; it < iterations; it++) {
    const xv = x.map((r) => dot(r, v));
    const next = Array.from({ length: d }, (_, j) => x.reduce((s, r, i) => s + r[j] * xv[i], 0));
    const n = norm(next);
    if (n === 0) return v.map(() => 0);
    v = next.map((t) => t / n);
  }
  // Fix the sign so the picture doesn't flip between runs: largest entry positive.
  const big = v.reduce((bi, t, i) => (Math.abs(t) > Math.abs(v[bi]) ? i : bi), 0);
  return v[big] < 0 ? v.map((t) => -t) : v;
}

export interface Projection {
  mean: number[];
  axes: [number[], number[]];
  /** Share of the total spread each axis keeps. */
  explained: [number, number];
  project: (v: readonly number[]) => [number, number];
}

export function pca2(vectors: readonly (readonly number[])[]): Projection {
  const d = vectors[0].length;
  const mean = Array.from({ length: d }, (_, j) => vectors.reduce((s, v) => s + v[j], 0) / vectors.length);
  const x = vectors.map((v) => subV(v, mean));
  const a1 = topDirection(x);
  const x2 = x.map((r) => {
    const p = dot(r, a1);
    return r.map((t, j) => t - p * a1[j]);
  });
  const a2 = topDirection(x2);
  const total = x.reduce((s, r) => s + dot(r, r), 0) || 1;
  const spread = (a: number[]) => x.reduce((s, r) => s + dot(r, a) ** 2, 0) / total;
  return {
    mean,
    axes: [a1, a2],
    explained: [spread(a1), spread(a2)],
    project: (v) => {
      const c = subV(v, mean);
      return [dot(c, a1), dot(c, a2)];
    },
  };
}

// ---------------------------------------------------------------------------
// Real embeddings: MiniLM vectors of the handbook passages and questions.

export interface RealPoint {
  id: string;
  kind: "passage" | "question";
  /** Document id for passages; "question" for questions. */
  topic: string;
  label: string;
  text: string;
  v: number[];
}

export const REAL_MODEL = RAG_DATA.metadata.model;
export const REAL_DIMS = RAG_DATA.metadata.dimensions;

export const REAL_TOPICS = RAG_DATA.documents.map((d) => ({ id: d.id, title: d.title.replace(/^.*·\s*/, "") }));

export function realPoints(): RealPoint[] {
  const config = RAG_DATA.configurations.find((c) => c.chunkSize === 2 && c.overlap === 0)!;
  const passages: RealPoint[] = config.chunks.map((c) => ({ id: c.id, kind: "passage", topic: c.documentId, label: c.source.replace(/^.*·\s*/, ""), text: c.text, v: c.embedding }));
  const questions: RealPoint[] = RAG_DATA.queries.map((q) => ({ id: q.id, kind: "question", topic: "question", label: q.label, text: q.text, v: RAG_DATA.queryEmbeddings[q.id] }));
  return [...passages, ...questions];
}

// ---------------------------------------------------------------------------
// The stepper: find the nearest words to one word.

export interface EmbedStep extends BaseStep {
  phase: "lookup" | "compare" | "rank";
  /** Words compared so far, in TOY order (excluding the query). */
  compared: Neighbour[];
  /** The word compared in this step. */
  current?: string;
}

const f3 = (v: number) => v.toFixed(3);

export function buildNeighbourSteps(word: string): EmbedStep[] {
  const q = toyVector(word);
  const others = TOY.filter((t) => t.word !== word);
  const steps: EmbedStep[] = [
    {
      phase: "lookup",
      compared: [],
      explanation: `Look up “${word}” in the embedding table: [${q.join(", ")}]. Each number is how much of one feature the word has.`,
    },
  ];
  const compared: Neighbour[] = [];
  for (const t of others) {
    const score = cosineSimilarity(q, t.v);
    compared.push({ word: t.word, score });
    steps.push({
      phase: "compare",
      compared: [...compared],
      current: t.word,
      explanation: `Compare with “${t.word}”: cosine similarity ${f3(score)}. ${score > 0.8 ? "Pointing almost the same way: very similar." : score > 0.3 ? "Partly the same direction: somewhat related." : score > 0.01 ? "Nearly at right angles: barely related." : "At right angles: nothing in common in this toy space."}`,
    });
  }
  const ranked = [...compared].sort((a, b) => b.score - a.score || a.word.localeCompare(b.word));
  steps.push({
    phase: "rank",
    compared,
    explanation: `Sort by similarity. The nearest words to “${word}” are ${ranked
      .slice(0, 3)
      .map((n) => `“${n.word}” (${f3(n.score)})`)
      .join(", ")}. That ranking is what search, recommendations and RAG retrieval use.`,
    done: true,
  });
  return steps;
}
