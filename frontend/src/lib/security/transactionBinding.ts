// Why an approval has to be tied to the payment it approves. A teaching model,
// not any bank's code.

export interface Payment {
  amount: number;
  payee: string;
}

/** Above this, the risk check asks for more proof. Made up for the demo. */
export const RISK_LIMIT = 10_000;

export type Outcome = "paid" | "refused";

export interface Verdict {
  outcome: Outcome;
  /** What the risk check was shown. */
  riskSees: number;
  riskFlags: boolean;
}

/**
 * `approved` is what the security check recorded, `sent` is what would leave
 * the account. When `bound`, the two must match before money moves.
 */
export function settle(approved: Payment, sent: Payment, bound: boolean): Verdict {
  const riskSees = bound ? sent.amount : approved.amount;
  const riskFlags = riskSees > RISK_LIMIT;
  const matches = approved.amount === sent.amount && approved.payee === sent.payee;
  return { outcome: (bound && !matches) || riskFlags ? "refused" : "paid", riskSees, riskFlags };
}

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
