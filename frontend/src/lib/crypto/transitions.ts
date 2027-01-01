// NIST's transition timelines, as published on 30 December 2026:
// https://csrc.nist.gov/projects/crypto-transitions/timelines
// Statuses are for protecting new data (signing, agreeing on keys, encrypting).

export type Status = "acceptable" | "deprecated" | "disallowed";

export interface Algorithm {
  id: string;
  label: string;
  job: string;
  /** First year of each status. Missing means NIST shows no such date. */
  deprecated?: number;
  disallowed?: number;
  replacement: string;
}

export const FIRST_YEAR = 2027;
export const LAST_YEAR = 2034;

const SIGN = "ML-DSA or SLH-DSA";

export const ALGORITHMS: Algorithm[] = [
  { id: "p256", label: "P-256", job: "Signatures and key agreement", deprecated: 2027, disallowed: 2028, replacement: `ML-KEM for keys, ${SIGN} for signatures` },
  { id: "ed25519", label: "Ed25519", job: "Signatures", deprecated: 2027, disallowed: 2028, replacement: SIGN },
  { id: "p384", label: "P-384", job: "Signatures and key agreement", deprecated: 2029, disallowed: 2033, replacement: `ML-KEM for keys, ${SIGN} for signatures` },
  { id: "rsa", label: "RSA (2048+)", job: "Signatures and key exchange", deprecated: 2029, disallowed: 2033, replacement: `ML-KEM for keys, ${SIGN} for signatures` },
  { id: "aes", label: "AES", job: "Encrypting the data itself (approved modes)", replacement: "Nothing to replace" },
  { id: "mlkem", label: "ML-KEM", job: "Key agreement (post-quantum)", replacement: "Nothing to replace" },
  { id: "mldsa", label: "ML-DSA", job: "Signatures (post-quantum)", replacement: "Nothing to replace" },
];

export function statusIn(a: Algorithm, year: number): Status {
  if (a.disallowed !== undefined && year >= a.disallowed) return "disallowed";
  if (a.deprecated !== undefined && year >= a.deprecated) return "deprecated";
  return "acceptable";
}
