// P vs NP: the maths behind the page, as plain functions so every number the
// page shows is computed (and tested), not typed in.
//
// Running example: a delivery route through towns (Travelling Salesman).
// The decision version, "is there a round trip of length <= budget?", is in NP:
// given a route you can check it in n steps. Finding one by brute force means
// trying (n-1)!/2 routes.

export interface City {
  name: string;
  x: number;
  y: number;
}

/** Eight towns on a 0-100 map. Fixed so the page is the same every visit. */
export const TOWNS: City[] = [
  { name: "A", x: 14, y: 30 },
  { name: "B", x: 38, y: 12 },
  { name: "C", x: 70, y: 18 },
  { name: "D", x: 90, y: 46 },
  { name: "E", x: 72, y: 82 },
  { name: "F", x: 44, y: 66 },
  { name: "G", x: 20, y: 80 },
  { name: "H", x: 46, y: 40 },
];

export const dist = (a: City, b: City) => Math.hypot(a.x - b.x, a.y - b.y);

/** Length of the round trip that visits `order` and returns to its start. */
export function tourLength(cities: City[], order: number[]): number {
  let total = 0;
  for (let i = 0; i < order.length; i++) total += dist(cities[order[i]], cities[order[(i + 1) % order.length]]);
  return total;
}

export interface Verdict {
  ok: boolean;
  /** Why not, in plain words. */
  reason: string;
  length: number;
  /** How many small steps the check took: one per leg plus one per town ticked off. */
  steps: number;
}

/** The NP verifier: is `order` a valid round trip of length <= budget? Takes about 2n steps. */
export function verifyTour(cities: City[], order: number[], budget: number): Verdict {
  const n = cities.length;
  const seen = new Set<number>();
  for (const c of order) seen.add(c);
  const length = tourLength(cities, order);
  const steps = order.length * 2;
  if (order.length !== n || seen.size !== n) {
    const missing = n - seen.size;
    return { ok: false, reason: missing > 0 ? `${missing} town${missing === 1 ? " is" : "s are"} not visited yet.` : "A town is visited twice.", length, steps };
  }
  if (length > budget) return { ok: false, reason: `Every town is visited, but ${length.toFixed(0)} is over the budget of ${budget.toFixed(0)}.`, length, steps };
  return { ok: true, reason: `Every town is visited once and ${length.toFixed(0)} is within the budget of ${budget.toFixed(0)}.`, length, steps };
}

/** Distinct round trips through n towns: fix the start, ignore direction. */
export function tourCount(n: number): bigint {
  if (n < 3) return 1n;
  let f = 1n;
  for (let i = 2; i <= n - 1; i++) f *= BigInt(i);
  return f / 2n;
}

export interface Best {
  order: number[];
  length: number;
  /** Routes tried. Equals tourCount(n) for n >= 3 when nothing is pruned. */
  tried: number;
}

/** Try every route (start fixed at town 0). Only meant for the page's small n. */
export function bruteForceTour(cities: City[]): Best {
  const n = cities.length;
  const rest = Array.from({ length: n - 1 }, (_, i) => i + 1);
  let best: number[] = [0, ...rest];
  let bestLen = Infinity;
  let tried = 0;
  const permute = (k: number) => {
    if (k === rest.length) {
      // Each tour appears twice (once per direction): count only one.
      if (rest.length > 1 && rest[0] > rest[rest.length - 1]) return;
      tried++;
      const order = [0, ...rest];
      const len = tourLength(cities, order);
      if (len < bestLen) {
        bestLen = len;
        best = order;
      }
      return;
    }
    for (let i = k; i < rest.length; i++) {
      [rest[k], rest[i]] = [rest[i], rest[k]];
      permute(k + 1);
      [rest[k], rest[i]] = [rest[i], rest[k]];
    }
  };
  permute(0);
  return { order: best, length: bestLen, tried };
}

/** Always go to the nearest unvisited town: instant, but not always shortest. */
export function nearestNeighbour(cities: City[]): { order: number[]; length: number } {
  const order = [0];
  const left = new Set(cities.map((_, i) => i).slice(1));
  while (left.size) {
    const here = cities[order[order.length - 1]];
    let next = -1;
    let nd = Infinity;
    for (const c of left) {
      const d = dist(here, cities[c]);
      if (d < nd) {
        nd = d;
        next = c;
      }
    }
    order.push(next);
    left.delete(next);
  }
  return { order, length: tourLength(cities, order) };
}

// ---------------------------------------------------------------------------
// Growth rates

export type GrowthKey = "n2" | "2n" | "nfact";

export const GROWTH: { key: GrowthKey; label: string; formula: string; fast: boolean }[] = [
  { key: "n2", label: "n²", formula: "n × n", fast: true },
  { key: "2n", label: "2ⁿ", formula: "2 × 2 × … × 2", fast: false },
  { key: "nfact", label: "n!", formula: "n × (n−1) × … × 1", fast: false },
];

/** Steps an algorithm of that growth takes on input size n. */
export function stepsFor(key: GrowthKey, n: number): bigint {
  const N = BigInt(n);
  if (key === "n2") return N * N;
  if (key === "2n") return 1n << N;
  let f = 1n;
  for (let i = 2n; i <= N; i++) f *= i;
  return f;
}

/** log10 of a bigint, accurate for the huge values the page shows. */
export function log10Big(v: bigint): number {
  if (v <= 0n) return 0;
  const s = v.toString();
  if (s.length <= 15) return Math.log10(Number(v));
  return s.length - 1 + Math.log10(Number(`${s[0]}.${s.slice(1, 15)}`));
}

/** "1.2 × 10^18" style, or the plain number when small. */
export function bigLabel(v: bigint): string {
  const s = v.toString();
  if (s.length <= 9) return Number(v).toLocaleString("en-US");
  return `${s[0]}.${s.slice(1, 3)} × 10^${s.length - 1}`;
}

const SECOND = 1e9; // a fast computer: a billion steps a second

/** Plain-words running time at a billion steps a second. */
export function timeLabel(v: bigint): string {
  const seconds = Math.pow(10, log10Big(v) - Math.log10(SECOND));
  if (seconds < 1e-3) return "instant";
  if (seconds < 1) return "a blink";
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)} seconds`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} minutes`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} hours`;
  const days = seconds / 86400;
  if (days < 365) return `${Math.round(days)} days`;
  const years = days / 365;
  if (years < 1e6) return `${Math.round(years).toLocaleString("en-US")} years`;
  const age = years / 13.8e9;
  if (age < 1) return `${(years / 1e6).toFixed(0)} million years`;
  if (age < 1e6) return `${age < 10 ? age.toFixed(1) : Math.round(age).toLocaleString("en-US")}× the age of the universe`;
  return "longer than the universe will last";
}

// ---------------------------------------------------------------------------
// 3-SAT -> Clique: the textbook reduction (Karp, 1972)

/** A literal: variable index (1-based) and whether it is negated. */
export interface Literal {
  v: number;
  neg: boolean;
}
export type Formula = Literal[][];

export const litLabel = (l: Literal) => `${l.neg ? "¬" : ""}${"xyz"[l.v - 1] ?? `x${l.v}`}`;

/** (x ∨ y ∨ ¬z) ∧ (¬x ∨ y ∨ z) ∧ (x ∨ ¬y ∨ z): satisfiable. */
export const SAT_FORMULA: Formula = [
  [{ v: 1, neg: false }, { v: 2, neg: false }, { v: 3, neg: true }],
  [{ v: 1, neg: true }, { v: 2, neg: false }, { v: 3, neg: false }],
  [{ v: 1, neg: false }, { v: 2, neg: true }, { v: 3, neg: false }],
];

/** (x ∨ y) ∧ (x ∨ ¬y) ∧ (¬x ∨ y) ∧ (¬x ∨ ¬y): every assignment breaks one clause. */
export const UNSAT_FORMULA: Formula = [
  [{ v: 1, neg: false }, { v: 2, neg: false }],
  [{ v: 1, neg: false }, { v: 2, neg: true }],
  [{ v: 1, neg: true }, { v: 2, neg: false }],
  [{ v: 1, neg: true }, { v: 2, neg: true }],
];

export function formulaVars(f: Formula): number {
  return Math.max(...f.flat().map((l) => l.v));
}

export function satisfied(f: Formula, assignment: boolean[]): boolean {
  return f.every((clause) => clause.some((l) => assignment[l.v - 1] !== l.neg));
}

/** Try all 2^n assignments. Returns the first that works, or null. */
export function solveSat(f: Formula): boolean[] | null {
  const n = formulaVars(f);
  for (let m = 0; m < 1 << n; m++) {
    const a = Array.from({ length: n }, (_, i) => Boolean((m >> i) & 1));
    if (satisfied(f, a)) return a;
  }
  return null;
}

export interface CliqueGraph {
  /** One node per literal occurrence: [clause, position]. */
  nodes: { clause: number; pos: number; lit: Literal }[];
  edges: [number, number][];
  /** A clique this big exists exactly when the formula is satisfiable. */
  k: number;
}

/**
 * Build the graph: one node per literal in each clause. Join two nodes when
 * they sit in different clauses and do not contradict each other (x and ¬x).
 */
export function toCliqueGraph(f: Formula): CliqueGraph {
  const nodes = f.flatMap((clause, c) => clause.map((lit, pos) => ({ clause: c, pos, lit })));
  const edges: [number, number][] = [];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      if (a.clause === b.clause) continue;
      if (a.lit.v === b.lit.v && a.lit.neg !== b.lit.neg) continue;
      edges.push([i, j]);
    }
  }
  return { nodes, edges, k: f.length };
}

/** Find a clique of size k (one node per clause), or null. */
export function findClique(g: CliqueGraph): number[] | null {
  const adj = new Set(g.edges.map(([a, b]) => `${a},${b}`));
  const linked = (a: number, b: number) => adj.has(a < b ? `${a},${b}` : `${b},${a}`);
  const byClause: number[][] = Array.from({ length: g.k }, () => []);
  g.nodes.forEach((n, i) => byClause[n.clause].push(i));
  const pick: number[] = [];
  const go = (c: number): boolean => {
    if (c === g.k) return true;
    for (const cand of byClause[c]) {
      if (pick.every((p) => linked(p, cand))) {
        pick.push(cand);
        if (go(c + 1)) return true;
        pick.pop();
      }
    }
    return false;
  };
  return go(0) ? [...pick] : null;
}

/** Turn a clique back into a satisfying assignment (unset variables default to false). */
export function assignmentFromClique(g: CliqueGraph, clique: number[], vars: number): boolean[] {
  const a = Array.from({ length: vars }, () => false);
  for (const i of clique) {
    const { lit } = g.nodes[i];
    a[lit.v - 1] = !lit.neg;
  }
  return a;
}
