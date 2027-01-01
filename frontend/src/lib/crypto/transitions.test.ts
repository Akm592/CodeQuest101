import { describe, expect, it } from "vitest";

import { ALGORITHMS, statusIn } from "./transitions";

const at = (id: string, year: number) => statusIn(ALGORITHMS.find((a) => a.id === id)!, year);

describe("NIST transition timeline", () => {
  it("deprecates the small curves now and disallows them after 2027", () => {
    for (const id of ["p256", "ed25519"]) {
      expect(at(id, 2027)).toBe("deprecated");
      expect(at(id, 2028)).toBe("disallowed");
    }
  });

  it("deprecates RSA and P-384 after 2028 and disallows them after 2032", () => {
    for (const id of ["rsa", "p384"]) {
      expect([2028, 2029, 2032, 2033].map((y) => at(id, y))).toEqual(["acceptable", "deprecated", "deprecated", "disallowed"]);
    }
  });

  it("shows no end date for AES or the post-quantum algorithms", () => {
    for (const id of ["aes", "mlkem", "mldsa"]) expect(at(id, 2034)).toBe("acceptable");
  });
});
