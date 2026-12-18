// "Break it yourself": pick a failure, decide what the switch should do, and
// see what that does to the money in every case that could be true.

import * as React from "react";

import { ACTIONS, type ActionId, inr, type Scenario, SCENARIOS, type Verdict } from "../../../lib/sysdesign/upi";
import { cn } from "../../../lib/utils";
import { C } from "../../ml/colors";
import { SectionTitle } from "../../ml/mathBlocks";
import { Surface } from "../../ui/surface";

const VERDICT_COLOR: Record<Verdict, string> = { good: C.green, meh: C.amber, bad: C.redText };

const choice = (on: boolean) =>
  cn("min-h-11 border-[1.5px] text-sm text-foreground transition-colors", on ? "border-primary bg-primary/10" : "border-ink/20 hover:bg-ink/[0.05]");

const BreakIt: React.FC<{ scenario: Scenario; action: ActionId | null; onScenario: (s: Scenario) => void; onAction: (a: ActionId) => void }> = ({ scenario, action, onScenario, onAction }) => (
  <section aria-labelledby="upi-break-title" className="space-y-4">
    <SectionTitle id="upi-break-title" kicker="Break it yourself" title="You are the switch. Something went wrong.">
      <p>This is the hard part of UPI. Choose a failure, decide what to do, and see whether money appears or disappears.</p>
    </SectionTitle>
    <Surface variant="card" radius="2xl" className="space-y-5 p-4 sm:p-5">
      <div className="space-y-2">
        <h3 className="font-semibold text-foreground">1. Pick what goes wrong</h3>
        <div className="flex flex-wrap gap-2">
          {SCENARIOS.map((s) => (
            <button key={s.id} type="button" aria-pressed={s.id === scenario.id} onClick={() => onScenario(s)} className={cn(choice(s.id === scenario.id), "rounded-full px-4")}>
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
          {ACTIONS.map((a) => (
            <button key={a.id} type="button" aria-pressed={a.id === action} onClick={() => onAction(a.id)} className={cn(choice(a.id === action), "rounded-xl px-4 py-2.5 text-left")}>
              <span className="block font-semibold">{a.name}</span>
              <span className="block text-[13px] text-muted-foreground">{a.detail}</span>
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite">
        {action ? (
          <div className="space-y-3">
            <h3 className="font-semibold text-foreground">3. What your choice does</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {scenario.worlds[action].map((w) => (
                <div key={w.name} className="space-y-1.5 rounded-xl border-[1.5px] px-4 py-3" style={{ borderColor: VERDICT_COLOR[w.verdict] }}>
                  <p className="text-[13px] text-muted-foreground">{w.name}</p>
                  <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-foreground">
                    {(
                      [
                        ["Asha", w.asha],
                        ["Ravi", w.ravi],
                        ["Total", w.asha + w.ravi],
                      ] as const
                    ).map(([label, n]) => (
                      <span key={label}>
                        {label} <span className="font-mono font-semibold tabular-nums">{inr(n)}</span>
                      </span>
                    ))}
                  </p>
                  <p className="font-semibold" style={{ color: VERDICT_COLOR[w.verdict] }}>
                    {w.text}
                  </p>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <p className="font-semibold" style={{ color: action === scenario.right ? C.green : C.amber }}>
                {action === scenario.right ? "That's what UPI does:" : "UPI does something else:"}
              </p>
              <ol className="list-decimal space-y-1 pl-5 text-sm leading-relaxed text-foreground marker:text-primary">
                {scenario.handling.map((h) => (
                  <li key={h.explanation}>{h.explanation}</li>
                ))}
              </ol>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Asha starts with ₹2,000 and Ravi with ₹300, so the total should always be ₹2,300.</p>
        )}
      </div>
    </Surface>
  </section>
);

export default BreakIt;
