// What the design costs a month, block by block, against a budget: the
// learner's own in the sandbox, or the challenge's.

import * as React from "react";

import { MAX_BUDGET } from "../../../../lib/sysdesign/canvas/budget";
import { LLM_PRICE_NOTE, PRICE_NOTE, usd, type DesignCost } from "../../../../lib/sysdesign/cost";
import { C } from "../../../ml/colors";

interface Props {
  cost: DesignCost;
  budget: number | null;
  /** The part of the cost the budget is for. */
  spent: number;
  /** The design has an LLM, so say where its prices come from. */
  ai?: boolean;
  /** The design sends files, which is priced by the GB. */
  files?: boolean;
  /** The challenge's budget covers usage too. */
  withUsage?: boolean;
  /** Lets the learner set the budget; absent in a challenge, which has its own. */
  onBudget?: (v: number | null) => void;
}

export const CostPanel: React.FC<Props> = ({ cost, budget, spent, ai, files, withUsage, onBudget }) => {
  const id = React.useId();
  const most = Math.max(1, ...cost.items.map((i) => i.monthly ?? 0));
  const over = budget !== null && spent > budget;
  return (
    <div className="space-y-4 text-sm">
      <h2 className="text-base font-semibold text-foreground">Monthly cost</h2>
      {cost.items.length ? (
        <ul className="space-y-2.5">
          {cost.items.map((i) => (
            <li key={i.id}>
              <span className="flex justify-between gap-3 text-foreground">
                <span className="truncate">{i.label}</span>
                <span className="shrink-0 font-semibold tabular-nums">{i.monthly === null ? i.perUse : `${i.from ? "From " : ""}${usd(i.monthly)}`}</span>
              </span>
              <span aria-hidden="true" className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ink/[0.08]">
                <span className="block h-full rounded-full" style={{ width: `${((i.monthly ?? 0) / most) * 100}%`, background: cost.top === i.id ? C.amber : C.muted }} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">Add blocks to see what they cost.</p>
      )}
      <p className="flex justify-between gap-3 border-t border-border pt-3 text-base font-semibold text-foreground">
        <span>Total</span>
        <span className="tabular-nums">{usd(cost.total)}</span>
      </p>
      {onBudget ? (
        <label htmlFor={id} className="flex items-center justify-between gap-3 text-muted-foreground">
          Your monthly budget ($)
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_BUDGET}
            step={50}
            placeholder="None"
            value={budget ?? ""}
            onChange={(e) => {
              const v = Math.min(MAX_BUDGET, Math.round(Number(e.target.value)));
              onBudget(v > 0 ? v : null);
            }}
            className="h-11 w-28 rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
      ) : (
        budget !== null && (
          <p className="flex justify-between gap-3 text-muted-foreground">
            <span>This challenge's budget, {withUsage ? "with usage" : "before usage"}</span>
            <span className="font-semibold tabular-nums text-foreground">{usd(budget)}</span>
          </p>
        )
      )}
      {budget !== null && (
        <p role="status" className="font-semibold" style={{ color: over ? C.redText : C.green }}>
          {over ? `${usd(spent - budget)} over budget` : `${usd(budget - spent)} left in the budget`}
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {cost.measured ? "Includes usage, as if the last run's traffic went on all month." : "Run traffic to add usage costs."} {ai && `${LLM_PRICE_NOTE} `}{files && "Data sent is priced at the first step; big senders pay less for each GB. "}{PRICE_NOTE}
      </p>
    </div>
  );
};
