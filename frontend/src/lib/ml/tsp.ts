// The two travelling salesman questions, with whole-number distances:
//   "Is there a round trip of length <= budget?"  yes/no, so NP-complete
//   "What is the shortest round trip?"            NP-hard
// Towns come from the P vs NP page so both pages show the same map.

import { dist, nearestNeighbour, tourCount, TOWNS } from "./pnp";

/** Distance between two towns, rounded to a whole number of km. */
export const km = (a: number, b: number) => Math.round(dist(TOWNS[a], TOWNS[b]));

export const legsOf = (order: number[]): number[] => order.map((c, i) => km(c, order[(i + 1) % order.length]));
export const lengthOf = (order: number[]) => legsOf(order).reduce((s, d) => s + d, 0);

/** Every round trip once: town 0 first, and only one of each pair of directions. */
function* allTours(n: number): Generator<number[]> {
  const rest = Array.from({ length: n - 1 }, (_, i) => i + 1);
  function* permute(k: number): Generator<number[]> {
    if (k === rest.length) {
      if (rest[0] < rest[rest.length - 1]) yield [0, ...rest];
      return;
    }
    for (let i = k; i < rest.length; i++) {
      [rest[k], rest[i]] = [rest[i], rest[k]];
      yield* permute(k + 1);
      [rest[k], rest[i]] = [rest[i], rest[k]];
    }
  }
  yield* permute(0);
}

/**
 * The shortest round trip by whole-number lengths. Not always the one the P vs NP
 * page finds: rounding each road can change which of two close routes wins.
 */
function shortest(n: number): { order: number[]; length: number; tried: number } {
  let order: number[] = [];
  let length = Infinity;
  let tried = 0;
  for (const t of allTours(n)) {
    tried++;
    const d = lengthOf(t);
    if (d < length) [order, length] = [t, d];
  }
  return { order, length, tried };
}

/** Is this route the shortest? The plain way: compare it with every route. */
export function isShortest(order: number[]): { yes: boolean; tried: number; best: number } {
  const { length, tried } = shortest(order.length);
  return { yes: lengthOf(order) === length, tried, best: length };
}

const BEST = shortest(TOWNS.length);

export const ROUTES = [
  { id: "a", label: "Route A", order: nearestNeighbour(TOWNS).order },
  { id: "b", label: "Route B", order: BEST.order },
] as const;

export const SHORTEST = BEST.length;

/** The yes/no question. Here a stored answer plays the part of a fast solver. */
export const routeWithin = (budget: number) => SHORTEST <= budget;

/** What the questions so far have told us: the shortest length is in [low, high]. */
export interface Range {
  low: number;
  high: number;
}

/** Any finished route gives a first upper limit. */
export const START: Range = { low: 1, high: lengthOf(ROUTES[0].order) };

export function narrow(r: Range, budget: number, yes: boolean): Range {
  return yes ? { low: r.low, high: Math.min(r.high, budget) } : { low: Math.max(r.low, budget + 1), high: r.high };
}

export const middle = (r: Range) => Math.floor((r.low + r.high) / 2);

/** Most questions binary search can need for a range. */
export const maxQuestions = (r: Range) => Math.ceil(Math.log2(r.high - r.low + 1));

/** Steps to add up a route, and round trips to compare it with, for n towns. */
export const workFor = (n: number) => ({ add: n, routes: tourCount(n), heldKarp: BigInt(n) * BigInt(n) * (1n << BigInt(n)) });
