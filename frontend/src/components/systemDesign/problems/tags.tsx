import { CheckCircle2, CircleDashed } from "lucide-react";
import * as React from "react";

import type { ProblemStatus } from "../../../lib/sysdesign/problems/progress";
import type { Problem } from "../../../lib/sysdesign/problems/types";
import { C } from "../../ml/colors";

const DIFFICULTY: Record<Problem["difficulty"], { label: string; color: string }> = {
  easy: { label: "Easy", color: C.green },
  medium: { label: "Medium", color: C.amber },
  hard: { label: "Hard", color: C.red },
};

export const DifficultyTag: React.FC<{ d: Problem["difficulty"] }> = ({ d }) => (
  <span className="rounded-full border px-2 py-0.5 text-xs font-medium text-foreground" style={{ borderColor: DIFFICULTY[d].color }}>
    {DIFFICULTY[d].label}
  </span>
);

export const StatusTag: React.FC<{ status?: ProblemStatus }> = ({ status }) =>
  status === "accepted" ? (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
      <CheckCircle2 className="h-3.5 w-3.5" style={{ color: C.green }} aria-hidden /> Accepted
    </span>
  ) : status === "tried" ? (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
      <CircleDashed className="h-3.5 w-3.5" aria-hidden /> Tried
    </span>
  ) : null;

export const BetaTag: React.FC = () => <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary">Beta</span>;
