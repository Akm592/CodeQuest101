import { describe, expect, it } from "vitest";

import { RISK_LIMIT, rupees, settle } from "./transactionBinding";

const approved = { amount: 1, payee: "A friend" };

describe("transaction binding", () => {
  it("lets a changed payment through when the approval isn't tied to it", () => {
    expect(settle(approved, { amount: 500_000, payee: "A stranger" }, false)).toEqual({ outcome: "paid", riskSees: 1, riskFlags: false });
  });

  it("refuses any change when it is tied", () => {
    expect(settle(approved, { amount: 2, payee: "A friend" }, true).outcome).toBe("refused");
    expect(settle(approved, { amount: 1, payee: "A stranger" }, true).outcome).toBe("refused");
    expect(settle(approved, approved, true).outcome).toBe("paid");
  });

  it("shows the risk check the real amount when tied", () => {
    const big = { amount: RISK_LIMIT + 1, payee: "A friend" };
    expect(settle(approved, big, true)).toMatchObject({ riskSees: big.amount, riskFlags: true });
    expect(rupees(500_000)).toBe("₹5,00,000");
  });
});
