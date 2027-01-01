import { describe, expect, it } from "vitest";

import { lockBit, publicRows, rowsMatching, SECRET, solveFirstTwo, unlockBit } from "./latticeToy";

describe("toy lattice lock", () => {
  it("falls to school algebra when there is no noise", () => {
    const rows = publicRows(0);
    expect(solveFirstTwo(rows)).toEqual(SECRET);
    expect(rowsMatching(rows, SECRET)).toBe(rows.length);
  });

  it("gives a wrong secret once any noise is added", () => {
    for (const level of [1, 2, 3]) {
      const rows = publicRows(level);
      const guess = solveFirstTwo(rows);
      expect(guess).not.toEqual(SECRET);
      expect(rowsMatching(rows, guess)).toBe(2);
    }
  });

  it("still lets the owner of the secret read the bit", () => {
    for (const level of [0, 1, 2, 3]) for (const bit of [0, 1] as const) expect(unlockBit(lockBit(bit, publicRows(level)), SECRET).bit).toBe(bit);
  });
});
