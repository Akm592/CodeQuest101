import { describe, expect, it } from "vitest";

import { isShortest, lengthOf, maxQuestions, middle, narrow, ROUTES, routeWithin, SHORTEST, START, workFor } from "./tsp";

describe("the two travelling salesman questions", () => {
  it("compares a route with every round trip", () => {
    expect(isShortest(ROUTES[0].order)).toEqual({ yes: false, tried: 2520, best: SHORTEST });
    expect(isShortest(ROUTES[1].order).yes).toBe(true);
    expect(lengthOf(ROUTES[1].order)).toBe(SHORTEST);
  });

  it("finds the shortest length with yes/no questions alone", () => {
    let r = START;
    let asked = 0;
    while (r.low < r.high) {
      const budget = middle(r);
      r = narrow(r, budget, routeWithin(budget));
      asked++;
      expect(r.low).toBeLessThanOrEqual(SHORTEST);
      expect(r.high).toBeGreaterThanOrEqual(SHORTEST);
    }
    expect(r.low).toBe(SHORTEST);
    expect(asked).toBeLessThanOrEqual(maxQuestions(START));
    expect(maxQuestions(START)).toBe(9);
  });

  it("matches the figures quoted in the article", () => {
    expect(workFor(20).routes).toBe(60822550204416000n);
    expect(workFor(20).heldKarp).toBe(419430400n);
  });
});
