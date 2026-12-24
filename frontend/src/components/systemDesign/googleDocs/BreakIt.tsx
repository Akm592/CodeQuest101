// "Break it yourself": pick a problem, decide what the system should do, and
// see what that does to the document.

import * as React from "react";

import { type DocsScenario, SCENARIOS, type Verdict } from "../../../lib/sysdesign/googleDocs";
import { cn } from "../../../lib/utils";
import { C } from "../../ml/colors";
import { SectionTitle } from "../../ml/mathBlocks";
import { Surface } from "../../ui/surface";

const VERDICT_COLOR: Record<Verdict, string> = { good: C.green, meh: C.amber, bad: C.redText };

const choice = (on: boolean) =>
  cn("min-h-11 border-[1.5px] text-sm text-foreground transition-colors", on ? "border-primary bg-primary/10" : "border-ink/20 hover:bg-ink/[0.05]");

const BreakIt: React.FC = () => {
  const [scenario, setScenario] = React.useState<DocsScenario>(SCENARIOS[0]);
  const [pick, setPick] = React.useState<string | null>(null);
  const chosen = scenario.choices.find((c) => c.id === pick);
  return (
    <section aria-labelledby="gd-break-title" className="space-y-4">
      <SectionTitle id="gd-break-title" kicker="Break it yourself" title="Something went wrong. What do you do?">
        <p>Pick a problem, make the call, and see what it does to the document.</p>
      </SectionTitle>
      <Surface variant="card" radius="2xl" className="space-y-5 p-4 sm:p-5">
        <div className="space-y-2">
          <h3 className="font-semibold text-foreground">1. Pick what goes wrong</h3>
          <div className="flex flex-wrap gap-2">
            {SCENARIOS.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === scenario.id}
                onClick={() => {
                  setScenario(s);
                  setPick(null);
                }}
                className={cn(choice(s.id === scenario.id), "rounded-full px-4")}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1 rounded-xl border border-ink/[0.06] bg-well/20 px-4 py-3" aria-live="polite">
          <p className="font-semibold text-foreground">{scenario.what}</p>
          <p className="text-sm text-muted-foreground">{scenario.know}</p>
        </div>

        <div className="space-y-2">
          <h3 className="font-semibold text-foreground">2. What do you do?</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            {scenario.choices.map((c) => (
              <button key={c.id} type="button" aria-pressed={c.id === pick} onClick={() => setPick(c.id)} className={cn(choice(c.id === pick), "rounded-xl px-4 py-2.5 text-left font-semibold")}>
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div aria-live="polite">
          {chosen ? (
            <div className="space-y-3">
              <h3 className="font-semibold text-foreground">3. What your choice does</h3>
              <div className="space-y-1 rounded-xl border-[1.5px] px-4 py-3" style={{ borderColor: VERDICT_COLOR[chosen.verdict] }}>
                <p className="font-semibold" style={{ color: VERDICT_COLOR[chosen.verdict] }}>
                  {chosen.result}
                </p>
                <p className="text-sm leading-relaxed text-foreground">{chosen.why}</p>
              </div>
              <div className="space-y-1.5">
                <p className="flex flex-wrap items-center gap-2 font-semibold" style={{ color: pick === scenario.right ? C.green : C.amber }}>
                  {pick === scenario.right ? "That's the right call:" : "The right call is different:"}
                  <span className="rounded-full border border-ink/20 px-2.5 py-0.5 text-xs font-normal text-muted-foreground">
                    {scenario.source === "published" ? "What Google does, published" : "The usual design; Google hasn't published this part"}
                  </span>
                </p>
                <ol className="list-decimal space-y-1 pl-5 text-sm leading-relaxed text-foreground marker:text-primary">
                  {scenario.handling.map((h) => (
                    <li key={h.explanation}>{h.explanation}</li>
                  ))}
                </ol>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">The goal never changes: no words lost, none doubled, and one document for everyone.</p>
          )}
        </div>
      </Surface>
    </section>
  );
};

export default BreakIt;
