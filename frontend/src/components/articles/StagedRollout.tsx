// The same bad change, sent everywhere at once or in groups: how many regions
// have it by the time somebody notices.

import * as React from "react";

import { NOTICED, type Plan, PLANS, REGIONS, regionsHit } from "../../lib/security/stagedRollout";
import { C } from "../ml/colors";
import { Segmented } from "../ml/shared";
import { Surface } from "../ui/surface";

export default function StagedRollout() {
  const [plan, setPlan] = React.useState<Plan>("once");
  const [noticed, setNoticed] = React.useState(2);
  const hit = regionsHit(plan, noticed);
  const after = NOTICED.find((n) => n.value === noticed)?.label;

  let why: string;
  if (plan === "once") why = "However fast you spot the problem, it's already everywhere.";
  else if (hit === REGIONS) why = "The groups went out faster than anyone could see the damage. Going in stages didn't help.";
  else if (hit === 1) why = "Only the first group has it. Everyone else is safe, because the next group was still waiting.";
  else why = "The first two groups got it before the alarm. The rest never receive it.";

  return (
    <Surface variant="card" radius="2xl" className="my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <div>
        <p className="font-semibold text-foreground">You're about to run something on every server. It has a hidden problem.</p>
        <p className="mt-1 text-sm text-muted-foreground">Each square is a region: a group of data centres. Choose how to send it out.</p>
      </div>
      <Segmented label="Send it" value={plan} options={PLANS} onChange={setPlan} />
      <Segmented label="Someone notices after" value={noticed} options={NOTICED} onChange={setNoticed} />
      <div className="flex flex-wrap gap-1.5" role="img" aria-label={`${hit} of ${REGIONS} regions hit`}>
        {Array.from({ length: REGIONS }, (_, i) => (
          <span key={i} className="h-5 w-5 rounded transition-colors duration-300 motion-reduce:transition-none" style={{ background: i < hit ? C.red : C.teal, opacity: i < hit ? 1 : 0.45 }} />
        ))}
      </div>
      <div className="rounded-xl border border-border bg-ink/[0.03] p-3" aria-live="polite">
        <p className="font-semibold" style={{ color: hit > 4 ? C.redText : undefined }}>
          {hit} of {REGIONS} regions hit after {after}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{why}</p>
      </div>
      <p className="text-xs text-muted-foreground">A simplified model, not Microsoft's real schedule. A region that's hit isn't fully down: in December, no region lost more than 10% of its storage servers.</p>
    </Surface>
  );
}
