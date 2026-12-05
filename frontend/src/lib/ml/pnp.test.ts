import { describe, expect, it } from "vitest";

import {
  assignmentFromClique,
  bigLabel,
  bruteForceTour,
  findClique,
  type Formula,
  nearestNeighbour,
  SAT_FORMULA,
  satisfied,
  solveSat,
  stepsFor,
  timeLabel,
  toCliqueGraph,
  TOWNS,
  tourCount,
  tourLength,
  UNSAT_FORMULA,
  verifyTour,
} from "./pnp";

describe("travelling salesman", () => {
  it("counts distinct round trips as (n-1)!/2", () => {
    expect(tourCount(4)).toBe(3n);
    expect(tourCount(8)).toBe(2520n);
    expect(tourCount(10)).toBe(181440n);
  });

  it("brute force tries exactly tourCount routes and finds the shortest", () => {
    const best = bruteForceTour(TOWNS);
    expect(BigInt(best.tried)).toBe(tourCount(TOWNS.length));
    expect(best.length).toBeCloseTo(tourLength(TOWNS, best.order), 9);
    // No single swap of two towns beats it.
    for (let i = 1; i < 8; i++)
      for (let j = i + 1; j < 8; j++) {
        const o = [...best.order];
        [o[i], o[j]] = [o[j], o[i]];
        expect(tourLength(TOWNS, o)).toBeGreaterThanOrEqual(best.length - 1e-9);
      }
  });

  it("nearest neighbour is valid and never shorter than the optimum", () => {
    const nn = nearestNeighbour(TOWNS);
    expect(new Set(nn.order).size).toBe(TOWNS.length);
    expect(nn.length).toBeGreaterThanOrEqual(bruteForceTour(TOWNS).length - 1e-9);
  });

  it("verifies in about 2n steps and explains each failure", () => {
    const best = bruteForceTour(TOWNS);
    const good = verifyTour(TOWNS, best.order, best.length + 1);
    expect(good.ok).toBe(true);
    expect(good.steps).toBe(16);
    expect(verifyTour(TOWNS, best.order, best.length - 1).ok).toBe(false);
    expect(verifyTour(TOWNS, [0, 1, 2], 1e9).reason).toMatch(/5 towns are not visited/);
    expect(verifyTour(TOWNS, [0, 1, 2, 3, 4, 5, 6, 6], 1e9).reason).toMatch(/not visited|twice/);
  });
});

describe("growth", () => {
  it("computes exact step counts", () => {
    expect(stepsFor("n2", 12)).toBe(144n);
    expect(stepsFor("2n", 10)).toBe(1024n);
    expect(stepsFor("nfact", 10)).toBe(3628800n);
  });

  it("describes huge numbers and times in words", () => {
    expect(bigLabel(1024n)).toBe("1,024");
    expect(bigLabel(stepsFor("2n", 60))).toBe("1.15 × 10^18");
    expect(timeLabel(stepsFor("n2", 60))).toBe("instant");
    expect(timeLabel(stepsFor("2n", 60))).toMatch(/years/);
    expect(timeLabel(stepsFor("nfact", 30))).toMatch(/age of the universe/);
  });
});

describe("3-SAT to Clique", () => {
  it("builds one node per literal and joins only compatible nodes from different clauses", () => {
    const g = toCliqueGraph(SAT_FORMULA);
    expect(g.nodes).toHaveLength(9);
    expect(g.k).toBe(3);
    for (const [a, b] of g.edges) {
      expect(g.nodes[a].clause).not.toBe(g.nodes[b].clause);
      const la = g.nodes[a].lit;
      const lb = g.nodes[b].lit;
      expect(la.v === lb.v && la.neg !== lb.neg).toBe(false);
    }
  });

  it("finds a clique exactly when the formula is satisfiable, and it decodes to a real solution", () => {
    const sat = toCliqueGraph(SAT_FORMULA);
    const clique = findClique(sat)!;
    expect(clique).not.toBeNull();
    expect(satisfied(SAT_FORMULA, assignmentFromClique(sat, clique, 3))).toBe(true);
    expect(solveSat(UNSAT_FORMULA)).toBeNull();
    expect(findClique(toCliqueGraph(UNSAT_FORMULA))).toBeNull();
  });

  it("agrees with brute-force SAT on every small random formula", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let t = 0; t < 300; t++) {
      const clauses = 2 + Math.floor(rnd() * 4);
      const f: Formula = Array.from({ length: clauses }, () =>
        Array.from({ length: 3 }, () => ({ v: 1 + Math.floor(rnd() * 3), neg: rnd() < 0.5 })),
      );
      expect(findClique(toCliqueGraph(f)) !== null).toBe(solveSat(f) !== null);
    }
  });
});
