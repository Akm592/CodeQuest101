// An approval for ₹1 and a payment for much more: what happens when the two
// are tied together, and when they aren't.

import * as React from "react";

import { RISK_LIMIT, rupees, settle } from "../../lib/security/transactionBinding";
import { C } from "../ml/colors";
import { Segmented, Stat } from "../ml/shared";
import { Surface } from "../ui/surface";

const APPROVED = { amount: 1, payee: "A friend" };
const AMOUNTS = [1, 5_000, 500_000];

export default function OneRupeeCheck() {
  const [amount, setAmount] = React.useState(500_000);
  const [bound, setBound] = React.useState<"no" | "yes">("no");
  const changed = amount !== APPROVED.amount;
  const sent = { amount, payee: changed ? "A stranger" : APPROVED.payee };
  const v = settle(APPROVED, sent, bound === "yes");
  const paid = v.outcome === "paid";

  let why: string;
  if (!changed) why = "The payment is exactly what was approved, so it should go through.";
  else if (paid) why = `The code was correct, so the bank said yes. Nobody asked what it was a yes to. The risk check saw ${rupees(v.riskSees)} and had no reason to worry.`;
  else why = `The approval says ${rupees(APPROVED.amount)} to a friend. The payment says ${rupees(amount)} to a stranger. They don't match, so nothing leaves.`;

  return (
    <Surface variant="card" radius="2xl" className="my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <div>
        <p className="font-semibold text-foreground">You approve ₹1. What actually leaves?</p>
        <p className="mt-1 text-sm text-muted-foreground">The approval is for {rupees(APPROVED.amount)} to a friend. Change what gets sent, then change how the bank checks it.</p>
      </div>
      <Segmented label="Payment that reaches the bank" value={amount} options={AMOUNTS.map((a) => ({ value: a, label: a === 1 ? "₹1, unchanged" : rupees(a) }))} onChange={setAmount} />
      <Segmented
        label="What the bank checks"
        value={bound}
        options={[
          { value: "no", label: "Only that the code is right" },
          { value: "yes", label: "Code, amount and payee together" },
        ]}
        onChange={setBound}
      />
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Stat label="Approved" value={`${rupees(APPROVED.amount)} → ${APPROVED.payee}`} />
        <Stat label="Sent to the bank" value={`${rupees(sent.amount)} → ${sent.payee}`} />
        <Stat label="Amount the risk check sees" value={rupees(v.riskSees)} />
      </dl>
      <div className="rounded-xl border border-border bg-ink/[0.03] p-3" aria-live="polite">
        <p className="font-semibold" style={{ color: paid && changed ? C.redText : undefined }}>
          {paid ? `${rupees(amount)} leaves the account` : "Payment refused"}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{why}</p>
      </div>
      <p className="text-xs text-muted-foreground">A simplified model of the idea, not Bank of India's system. Here the risk check asks for more proof above {rupees(RISK_LIMIT)}.</p>
    </Surface>
  );
}
