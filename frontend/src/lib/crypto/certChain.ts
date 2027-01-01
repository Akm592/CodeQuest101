// Will the major browsers accept a website's certificate chain after they stop
// trusting P-256 certificate authorities? Rules: Chrome Root Program (3 December
// 2026), Microsoft Edge (4 December), Mozilla and Apple (10 December). Only public
// CAs are covered. Windows itself drops P-256 roots earlier, on 23 February 2027.

export type KeyType = "P-256" | "P-384" | "RSA";
export const KEY_TYPES: KeyType[] = ["P-256", "P-384", "RSA"];

/** The day the browsers stop trusting P-256 CA keys. ISO dates compare as strings. */
export const CUTOFF = "2027-03-15";

export interface Chain {
  site: KeyType;
  intermediate: KeyType;
  root: KeyType;
  /** False for a company's own internal CA. */
  publicCa: boolean;
}

export interface ChainResult {
  accepted: boolean;
  /** Certificates that cause the block. */
  blockedBy: ("intermediate" | "root")[];
  title: string;
  detail: string;
}

export function checkChain(chain: Chain, date: string): ChainResult {
  const weak = (["intermediate", "root"] as const).filter((c) => chain[c] === "P-256");
  if (chain.publicCa && date >= CUTOFF && weak.length > 0) {
    return {
      accepted: false,
      blockedBy: weak,
      title: "Blocked by this rule",
      detail: `Visitors would see a warning. The ${weak.join(" and the ")} ${weak.length > 1 ? "use" : "uses"} P-256. Ask your CA or host for a certificate from a different chain.`,
    };
  }
  const ok = { accepted: true, blockedBy: [] as ChainResult["blockedBy"], title: "Passes this rule" };
  if (!chain.publicCa) return { ...ok, title: "Not covered by this rule", detail: "The browsers announced this for public CAs. Your company's own devices and policies may be stricter." };
  if (weak.length > 0) return { ...ok, title: "Passes this rule until 15 March", detail: "From 15 March 2027, the same chain will be blocked." };
  if (chain.site === "P-256") return { ...ok, detail: "Your site's own P-256 key doesn't trigger the block. Chrome still recommends moving it to something stronger." };
  return { ...ok, detail: "No certificate authority in this chain uses P-256." };
}
