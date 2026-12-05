// A toy RSA for the article, using BigInt so the numbers are exact.
// Real RSA uses a 2048-bit modulus (two 1,024-bit primes), padding (OAEP) and vetted libraries.
// This is the textbook version, for seeing how the pieces fit.

export const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));

/** base^exp mod m by repeated squaring: about log2(exp) steps, so fast even for huge exponents. */
export function modPow(base: bigint, exp: bigint, m: bigint): bigint {
  let result = 1n;
  let b = ((base % m) + m) % m;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return result;
}

/** The d with a*d ≡ 1 (mod m), by the extended Euclidean algorithm; null when gcd(a, m) ≠ 1. */
export function modInverse(a: bigint, m: bigint): bigint | null {
  let [r0, r1] = [m, ((a % m) + m) % m];
  let [t0, t1] = [0n, 1n];
  while (r1 !== 0n) {
    const q = r0 / r1;
    [r0, r1] = [r1, r0 - q * r1];
    [t0, t1] = [t1, t0 - q * t1];
  }
  return r0 === 1n ? ((t0 % m) + m) % m : null;
}

export function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
}

export interface RsaKey {
  p: bigint;
  q: bigint;
  /** Public modulus p × q. */
  n: bigint;
  /** (p − 1)(q − 1): the secret that makes d computable. */
  phi: bigint;
  /** Public exponent. */
  e: bigint;
  /** Private exponent. */
  d: bigint;
}

/** Public exponents to try, in order: 65537 is the near-universal real-world choice. */
const E_CHOICES = [65537n, 17n, 7n, 5n, 3n];

export function makeKey(p: number, q: number): RsaKey | { error: string } {
  if (!isPrime(p) || !isPrime(q)) return { error: "Both numbers must be prime." };
  if (p === q) return { error: "Pick two different primes." };
  const [P, Q] = [BigInt(p), BigInt(q)];
  const phi = (P - 1n) * (Q - 1n);
  const e = E_CHOICES.find((c) => c < phi && gcd(c, phi) === 1n);
  if (e === undefined) return { error: "These primes are too small to build a key." };
  return { p: P, q: Q, n: P * Q, phi, e, d: modInverse(e, phi)! };
}

export const encrypt = (m: bigint, key: Pick<RsaKey, "e" | "n">) => modPow(m, key.e, key.n);
export const decrypt = (c: bigint, key: Pick<RsaKey, "d" | "n">) => modPow(c, key.d, key.n);

/** A=1 … Z=26; other characters are dropped. Each letter is its own block (insecure: for illustration). */
export const encodeText = (text: string): bigint[] =>
  [...text.toUpperCase()].filter((c) => c >= "A" && c <= "Z").map((c) => BigInt(c.charCodeAt(0) - 64));

export const decodeText = (blocks: bigint[]): string => blocks.map((b) => (b >= 1n && b <= 26n ? String.fromCharCode(64 + Number(b)) : "?")).join("");

export interface FactorResult {
  p: number;
  q: number;
  /** Divisions tried before finding a factor. */
  steps: number;
}

/** Trial division, the simplest factoring method: try 2, 3, 4, … up to √n. */
export function factorByTrialDivision(n: number): FactorResult | null {
  let steps = 0;
  for (let i = 2; i * i <= n; i++) {
    steps++;
    if (n % i === 0) return { p: i, q: n / i, steps };
  }
  return null;
}

/** Worst-case trial-division steps for a `bits`-bit modulus: about √n = 2^(bits/2). */
export const trialDivisionSteps = (bits: number): bigint => 1n << BigInt(Math.ceil(bits / 2));

/** Steps to multiply two (bits/2)-bit primes with schoolbook multiplication: about (bits/2)². */
export const multiplySteps = (bits: number): bigint => BigInt(Math.ceil(bits / 2)) ** 2n;
