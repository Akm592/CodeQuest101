// The sandbox budget the learner sets for themselves, kept in this browser.

import * as React from "react";

import { localKey, readJson, writeJson } from "../../progress/account";

const KEY = "cq.playgroundBudget.v1";
export const MAX_BUDGET = 1_000_000;

/** Null when no budget is set. */
export function useBudget(account: string | null): [number | null, (v: number | null) => void] {
  const [budget, setBudget] = React.useState<number | null>(() => {
    const v = readJson<{ monthly?: unknown }>(localKey(KEY, account), {}).monthly;
    return typeof v === "number" && v > 0 && v <= MAX_BUDGET ? v : null;
  });
  const set = (v: number | null) => {
    setBudget(v);
    writeJson(localKey(KEY, account), { monthly: v });
  };
  return [budget, set];
}
