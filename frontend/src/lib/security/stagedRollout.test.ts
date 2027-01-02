import { describe, expect, it } from "vitest";

import { NOTICED, PLANS, REGIONS, regionsHit } from "./stagedRollout";

describe("a bad change reaching the regions", () => {
  it("hits everything when it goes everywhere at once, however fast it is noticed", () => {
    for (const n of NOTICED) expect(regionsHit("once", n.value)).toBe(REGIONS);
  });

  it("hits what the page says it does", () => {
    const table = PLANS.map((p) => NOTICED.map((n) => regionsHit(p.value, n.value)));
    expect(table).toEqual([
      [57, 57, 57],
      [1, 4, 57],
      [1, 1, 4],
    ]);
  });

  it("never does better when the problem is noticed later", () => {
    for (const p of PLANS) for (let h = 1; h < 200; h++) expect(regionsHit(p.value, h + 1)).toBeGreaterThanOrEqual(regionsHit(p.value, h));
  });
});
