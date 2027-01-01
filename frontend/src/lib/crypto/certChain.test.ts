import { describe, expect, it } from "vitest";

import { type Chain, checkChain } from "./certChain";

const good: Chain = { site: "P-384", intermediate: "P-384", root: "RSA", publicCa: true };

describe("certificate chain after the P-256 cutoff", () => {
  it("blocks a P-256 intermediate or root from 15 March 2027, and not a day earlier", () => {
    for (const ca of ["intermediate", "root"] as const) {
      const chain: Chain = { ...good, [ca]: "P-256" };
      expect(checkChain(chain, "2027-03-14").accepted).toBe(true);
      expect(checkChain(chain, "2027-03-15")).toMatchObject({ accepted: false, blockedBy: [ca] });
    }
  });

  it("does not block a site's own P-256 key", () => {
    expect(checkChain({ ...good, site: "P-256" }, "2027-03-15").accepted).toBe(true);
  });

  it("leaves private CAs alone", () => {
    expect(checkChain({ site: "P-256", intermediate: "P-256", root: "P-256", publicCa: false }, "2027-06-01").accepted).toBe(true);
  });
});
