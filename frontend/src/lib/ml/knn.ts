// k-nearest neighbours: classify a point by asking the k closest training
// points to vote.
//
//   - No training: the model is the data.
//   - Distance: Euclidean (straight line) or Manhattan (along the grid).
//   - Votes: one each, or weighted by 1 / distance.
//   - Ties: the class of the nearest point among the tied classes wins, so
//     every prediction is deterministic.

import type { BaseStep } from "../algorithms/types";
import { gaussian, seededRng } from "./random";

export type Metric = "euclidean" | "manhattan";

export interface LabeledPoint {
  x: number;
  y: number;
  label: number;
}

export const CLASS_NAMES = ["teal", "violet", "amber"];

export function distance(a: number[], b: number[], metric: Metric): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += metric === "euclidean" ? d * d : Math.abs(d);
  }
  return metric === "euclidean" ? Math.sqrt(s) : s;
}

export interface Neighbour {
  index: number;
  dist: number;
  label: number;
}

export interface Vote {
  /** Total vote per class. */
  tally: number[];
  winner: number;
  neighbours: Neighbour[];
}

/** All points ranked by distance (ties broken by index, so the order is stable). */
export function rank(q: number[], pts: number[][], labels: number[], metric: Metric, skip = -1): Neighbour[] {
  const out: Neighbour[] = [];
  pts.forEach((p, i) => i !== skip && out.push({ index: i, dist: distance(q, p, metric), label: labels[i] }));
  return out.sort((a, b) => a.dist - b.dist || a.index - b.index);
}

export function vote(neighbours: Neighbour[], classes: number, weighted: boolean): Vote {
  const tally = new Array(classes).fill(0);
  for (const n of neighbours) tally[n.label] += weighted ? 1 / Math.max(n.dist, 1e-9) : 1;
  const top = Math.max(...tally);
  const tied = tally.map((t, c) => (Math.abs(t - top) < 1e-12 ? c : -1)).filter((c) => c >= 0);
  const winner = tied.length === 1 ? tied[0] : neighbours.find((n) => tied.includes(n.label))!.label;
  return { tally, winner, neighbours };
}

export function classify(q: number[], pts: number[][], labels: number[], k: number, metric: Metric, weighted = false, classes = 3, skip = -1): Vote {
  return vote(rank(q, pts, labels, metric, skip).slice(0, k), classes, weighted);
}

// ---------------------------------------------------------------------------
// The playground data: three overlapping groups of different sizes (22, 16, 12).

export const PLAY_BOUNDS = 10;
const SPREAD = 1.4;
const FLIP = 0.1;

export function makePlayData(seed = 12, scale = 1): LabeledPoint[] {
  const rng = seededRng(seed);
  const groups: [number, number, number][] = [
    [3, 3.2, 22],
    [6.8, 3.8, 16],
    [5, 7, 12],
  ];
  const out: LabeledPoint[] = [];
  groups.forEach(([cx, cy, count], label) => {
    for (let i = 0; i < count * scale; i++) {
      const x = Math.min(9.7, Math.max(0.3, cx + gaussian(rng) * SPREAD));
      const y = Math.min(9.7, Math.max(0.3, cy + gaussian(rng) * SPREAD));
      // A few points carry the wrong label, as real data does. They are what k = 1 overfits to.
      const flip = rng() < FLIP;
      out.push({ x: +x.toFixed(2), y: +y.toFixed(2), label: flip ? (label + 1 + Math.floor(rng() * 2)) % 3 : label });
    }
  });
  return out;
}

export const PLAY = makePlayData();
/** A separate sample from the same groups, for measuring accuracy on new points. */
export const PLAY_TEST = makePlayData(1012, 4);

export const xy = (p: { x: number; y: number }) => [p.x, p.y];

export function accuracyAt(k: number, train: LabeledPoint[], test: LabeledPoint[], metric: Metric = "euclidean", weighted = false, leaveOneOut = false): number {
  const P = train.map(xy);
  const L = train.map((p) => p.label);
  const hits = test.filter((p, i) => classify(xy(p), P, L, k, metric, weighted, 3, leaveOneOut ? i : -1).winner === p.label).length;
  return hits / test.length;
}

// ---------------------------------------------------------------------------
// The stepper: classify one query point.

export interface KnnStep extends BaseStep {
  phase: "query" | "measure" | "sort" | "neighbour" | "vote";
  query: [number, number];
  /** Distance from the query to every point (shown from "measure" on). */
  dists?: number[];
  /** The neighbours chosen so far, nearest first. */
  chosen: Neighbour[];
  tally?: number[];
  winner?: number;
}

const f2 = (v: number) => v.toFixed(2);

export function buildKnnSteps(query: [number, number], data: LabeledPoint[], k: number, metric: Metric, weighted: boolean): KnnStep[] {
  const P = data.map(xy);
  const L = data.map((p) => p.label);
  const ranked = rank(query, P, L, metric);
  const dists = data.map((_, i) => ranked.find((r) => r.index === i)!.dist);
  const how = metric === "euclidean" ? "straight-line distance √(Δx² + Δy²)" : "Manhattan distance |Δx| + |Δy|";
  const steps: KnnStep[] = [
    { phase: "query", query, chosen: [], explanation: `A new point at (${f2(query[0])}, ${f2(query[1])}) with no label. KNN has no trained model: to classify it, it asks the training points.` },
    { phase: "measure", query, dists, chosen: [], explanation: `Measure the ${how} to all ${data.length} training points. This is the whole cost of KNN: every prediction looks at every point.` },
    {
      phase: "sort",
      query,
      dists,
      chosen: [],
      explanation: `Sort by distance. The nearest is ${f2(ranked[0].dist)} away (a ${CLASS_NAMES[ranked[0].label]} point); the farthest is ${f2(ranked.at(-1)!.dist)}.`,
    },
  ];
  const chosen: Neighbour[] = [];
  for (let i = 0; i < k; i++) {
    chosen.push(ranked[i]);
    steps.push({
      phase: "neighbour",
      query,
      dists,
      chosen: [...chosen],
      explanation: `Neighbour ${i + 1} of ${k}: a ${CLASS_NAMES[ranked[i].label]} point, ${f2(ranked[i].dist)} away.${weighted ? ` Its vote counts 1 / ${f2(ranked[i].dist)} = ${f2(1 / Math.max(ranked[i].dist, 1e-9))}.` : ""}`,
    });
  }
  const v = vote(chosen, 3, weighted);
  const tallyText = v.tally.map((t, c) => `${CLASS_NAMES[c]} ${weighted ? f2(t) : t}`).join(", ");
  const top = Math.max(...v.tally);
  const tiedNames = v.tally.map((t, c) => (Math.abs(t - top) < 1e-12 ? CLASS_NAMES[c] : null)).filter(Boolean);
  steps.push({
    phase: "vote",
    query,
    dists,
    chosen: [...chosen],
    tally: v.tally,
    winner: v.winner,
    explanation: `Count the votes: ${tallyText}. ${tiedNames.length > 1 ? `${tiedNames.join(" and ")} tie, so the nearest of the tied points decides: the new point is ${CLASS_NAMES[v.winner]}.` : `The new point is ${CLASS_NAMES[v.winner]}.`}`,
    done: true,
  });
  return steps;
}

// ---------------------------------------------------------------------------
// Scaling: age in years against income in dollars.

export interface Person {
  age: number;
  income: number;
  label: 0 | 1;
}

/** Whether someone buys depends on age (over about 45), barely on income. */
export function makePeople(seed = 4, n = 60): Person[] {
  const rng = seededRng(seed);
  return Array.from({ length: n }, () => {
    const age = Math.round(20 + rng() * 50);
    const income = Math.round((25_000 + rng() * 95_000) / 500) * 500;
    const label = (age + gaussian(rng) * 4 > 45 ? 1 : 0) as 0 | 1;
    return { age, income, label };
  });
}

export const PEOPLE = makePeople();
export const PEOPLE_TEST = makePeople(77, 120);

export interface Scaler {
  mean: [number, number];
  std: [number, number];
}

export function fitScaler(people: Person[]): Scaler {
  const m = (f: (p: Person) => number) => people.reduce((s, p) => s + f(p), 0) / people.length;
  const mean: [number, number] = [m((p) => p.age), m((p) => p.income)];
  const std: [number, number] = [Math.sqrt(m((p) => (p.age - mean[0]) ** 2)), Math.sqrt(m((p) => (p.income - mean[1]) ** 2))];
  return { mean, std };
}

export const personVec = (p: { age: number; income: number }, s: Scaler | null) => (s ? [(p.age - s.mean[0]) / s.std[0], (p.income - s.mean[1]) / s.std[1]] : [p.age, p.income]);

export function peopleAccuracy(k: number, scaled: boolean, train = PEOPLE, test = PEOPLE_TEST): number {
  const s = scaled ? fitScaler(train) : null;
  const P = train.map((p) => personVec(p, s));
  const L = train.map((p) => p.label);
  return test.filter((p) => classify(personVec(p, s), P, L, k, "euclidean", false, 2).winner === p.label).length / test.length;
}

// ---------------------------------------------------------------------------
// The curse of dimensionality

export interface DimStats {
  dims: number;
  /** Distances from one query to every point, divided by the largest. */
  relative: number[];
  /** nearest / farthest. */
  ratio: number;
}

/** n uniform points in the unit cube of `dims` dimensions, measured from one more random point. */
export function dimensionStats(dims: number, n = 400, seed = 8): DimStats {
  const rng = seededRng(seed + dims);
  const q = Array.from({ length: dims }, () => rng());
  const d = Array.from({ length: n }, () => distance(q, Array.from({ length: dims }, () => rng()), "euclidean"));
  const max = Math.max(...d);
  return { dims, relative: d.map((v) => v / max), ratio: Math.min(...d) / max };
}

export const DIMENSIONS = [1, 2, 3, 5, 10, 20, 50, 100, 300, 1000];
