import { describe, expect, it } from "vitest";

import {
  decodeText,
  decrypt,
  encodeText,
  encrypt,
  factorByTrialDivision,
  gcd,
  isPrime,
  makeKey,
  modInverse,
  modPow,
  multiplySteps,
  trialDivisionSteps,
} from "./rsaToy";

const key = (p: number, q: number) => {
  const k = makeKey(p, q);
  if ("error" in k) throw new Error(k.error);
  return k;
};

describe("modular arithmetic", () => {
  it("modPow agrees with naive repeated multiplication", () => {
    for (const [b, e, m] of [[4n, 13n, 497n], [7n, 0n, 13n], [2n, 10n, 1000n], [123n, 45n, 67n]]) {
      let naive = 1n;
      for (let i = 0n; i < e; i++) naive = (naive * b) % m;
      expect(modPow(b, e, m)).toBe(naive);
    }
  });

  it("modInverse gives a*d ≡ 1 and refuses when gcd ≠ 1", () => {
    for (const [a, m] of [[17n, 3120n], [3n, 11n], [7n, 40n]]) expect((a * modInverse(a, m)!) % m).toBe(1n);
    expect(modInverse(6n, 9n)).toBeNull();
    expect(gcd(48n, 18n)).toBe(6n);
  });

  it("recognises primes", () => {
    expect([1, 2, 3, 4, 53, 61, 91, 97].filter(isPrime)).toEqual([2, 3, 53, 61, 97]);
  });
});

describe("toy RSA", () => {
  it("reproduces the textbook example: p=61, q=53 → n=3233, φ=3120, e=17, d=2753; 65 ↔ 2790", () => {
    const k = key(61, 53);
    expect([k.n, k.phi, k.e, k.d]).toEqual([3233n, 3120n, 17n, 2753n]);
    expect(encrypt(65n, k)).toBe(2790n);
    expect(decrypt(2790n, k)).toBe(65n);
  });

  it("decrypting an encryption returns every message below n", () => {
    for (const [p, q] of [[5, 11], [7, 13], [11, 17], [13, 19]] as const) {
      const k = key(p, q);
      for (let m = 0n; m < k.n; m++) expect(decrypt(encrypt(m, k), k)).toBe(m);
    }
  });

  it("round-trips text, one letter per block", () => {
    const k = key(61, 53);
    const blocks = encodeText("Hello, RSA!");
    expect(decodeText(blocks)).toBe("HELLORSA");
    expect(decodeText(blocks.map((b) => decrypt(encrypt(b, k), k)))).toBe("HELLORSA");
  });

  it("rejects bad primes", () => {
    expect(makeKey(9, 11)).toHaveProperty("error");
    expect(makeKey(7, 7)).toHaveProperty("error");
    expect(makeKey(2, 3)).toHaveProperty("error");
  });
});

describe("factoring", () => {
  it("breaks a toy modulus by trial division and recovers the private key", () => {
    const k = key(61, 53);
    const f = factorByTrialDivision(Number(k.n))!;
    expect([f.p, f.q]).toEqual([53, 61]);
    expect(f.steps).toBe(52);
    expect(key(f.p, f.q).d).toBe(k.d);
  });

  it("finds nothing in a prime", () => {
    expect(factorByTrialDivision(97)).toBeNull();
  });

  it("shows the gap: multiplying stays tiny while trial division doubles every two bits", () => {
    expect(multiplySteps(2048)).toBe(1024n * 1024n);
    expect(trialDivisionSteps(2048)).toBe(1n << 1024n);
    expect(trialDivisionSteps(34)).toBe(131072n);
  });
});
