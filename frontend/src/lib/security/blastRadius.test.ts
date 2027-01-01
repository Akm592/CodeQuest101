import { describe, expect, it } from "vitest";

import { INCIDENTS, MEASURES, ranked, share } from "./blastRadius";

describe("blast radius", () => {
  it("has a different leader for each measure", () => {
    expect(MEASURES.map((m) => ranked(m.id)[0].id)).toEqual(["maharashtra", "boi", "cedge"]);
  });

  it("puts unknown figures last and gives them no bar", () => {
    for (const { id } of MEASURES) {
      const values = ranked(id).map((i) => i.readings[id].value);
      const firstUnknown = values.indexOf(null);
      if (firstUnknown >= 0) expect(values.slice(firstUnknown).every((v) => v === null)).toBe(true);
      expect(share(id, null)).toBe(0);
    }
  });

  it("keeps bars between 0 and 1, with the leader at full length", () => {
    for (const { id } of MEASURES) {
      for (const i of INCIDENTS) expect(share(id, i.readings[id].value)).toBeLessThanOrEqual(1);
      expect(share(id, ranked(id)[0].readings[id].value)).toBe(1);
    }
    expect(share("money", 0)).toBe(0);
  });
});
