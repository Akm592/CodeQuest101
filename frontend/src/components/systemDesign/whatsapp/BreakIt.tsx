// "Break it yourself": pick a failure, decide what the phone or the server
// should do, and see what Ravi ends up with and whether Asha's ticks are true.

import * as React from "react";

import { type Scenario, SCENARIOS, type Verdict } from "../../../lib/sysdesign/whatsapp";
import { cn } from "../../../lib/utils";
import { C } from "../../ml/colors";
import { SectionTitle } from "../../ml/mathBlocks";
import { Surface } from "../../ui/surface";

const VERDICT_COLOR: Record<Verdict, string> = { good: C.green, meh: C.amber, bad: C.redText };

const choice = (on: boolean) =>
  cn("min-h-11 border-[1.5px] text-sm text-foreground transition-colors", on ? "border-primary bg-primary/10" : "border-ink/20 hover:bg-ink/[0.05]");

const times = (n: number) => (n === 0 ? "never" : n === 1 ? "once" : `${n} times`);

const BreakIt: React.FC<{ scenario: Scenario; pick: string | null; onScenario: (s: Scenario) => void; onPick: (id: string) => void }> = ({ scenario, pick, onScenario, onPick }) => (
  <section aria-labelledby="wa-break-title" className="space-y-4">
    <SectionTitle id="wa-break-title" kicker="Break it yourself" title="Something went wrong. What do you do?">
      <p>Phones go offline, replies get lost and servers crash. Choose a failure, make the call, and see whether Ravi gets “Hi” exactly once and Asha's ticks tell the truth.</p>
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
        <p className="text-xs uppercase tracking-wide text-muted-foreground">You are {scenario.you}</p>
        <p className="font-semibold text-foreground">{scenario.what}</p>
        <p className="text-sm text-muted-foreground">{scenario.know}</p>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold text-foreground">2. What do you do?</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          {scenario.choices.map((c) => (
            <button key={c.id} type="button" aria-pressed={c.id === pick} onClick={() => onPick(c.id)} className={cn(choice(c.id === pick), "rounded-xl px-4 py-2.5 text-left")}>
              <span className="block font-semibold">{c.name}</span>
              <span className="block text-[13px] text-muted-foreground">{c.detail}</span>
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite">
        {pick ? (
          <div className="space-y-3">
            <h3 className="font-semibold text-foreground">3. What your choice does</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {scenario.worlds[pick].map((w) => (
                <div key={w.name} className="space-y-1.5 rounded-xl border-[1.5px] px-4 py-3" style={{ borderColor: VERDICT_COLOR[w.verdict] }}>
                  <p className="text-[13px] text-muted-foreground">{w.name}</p>
                  <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-foreground">
                    <span>
                      Ravi sees “Hi” <span className="font-semibold">{times(w.copies)}</span>
                    </span>
                    <span>
                      Asha's ticks <span className="font-semibold">{w.honest ? "are true" : "mislead her"}</span>
                    </span>
                  </p>
                  <p className="font-semibold" style={{ color: VERDICT_COLOR[w.verdict] }}>
                    {w.text}
                  </p>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <p className="flex flex-wrap items-center gap-2 font-semibold" style={{ color: pick === scenario.right ? C.green : C.amber }}>
                {pick === scenario.right ? "That's the right call:" : "The right call is different:"}
                <span className="rounded-full border border-ink/20 px-2.5 py-0.5 text-xs font-normal text-muted-foreground">
                  {scenario.source === "published" ? "What WhatsApp does, published" : "The standard design; WhatsApp hasn't published this part"}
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
          <p className="text-sm text-muted-foreground">The goal never changes: Ravi gets the message once, and every tick Asha sees is true.</p>
        )}
      </div>
    </Surface>
  </section>
);

export default BreakIt;
