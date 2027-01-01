// Find the shortest length by asking only "is there a route of this length or
// less?": binary search on the answer.

import { RotateCcw } from "lucide-react";
import * as React from "react";

import { maxQuestions, middle, narrow, type Range, routeWithin, START } from "../../lib/ml/tsp";
import { C } from "../ml/colors";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";

interface Asked {
  budget: number;
  yes: boolean;
}

export default function TspBudgetSearch() {
  const [range, setRange] = React.useState<Range>(START);
  const [asked, setAsked] = React.useState<Asked[]>([]);
  const [guess, setGuess] = React.useState(middle(START));
  const done = range.low === range.high;

  const ask = (budget: number) => {
    const yes = routeWithin(budget);
    const next = narrow(range, budget, yes);
    setAsked([...asked, { budget, yes }]);
    setRange(next);
    setGuess(middle(next));
  };
  const reset = () => {
    setRange(START);
    setAsked([]);
    setGuess(middle(START));
  };
  const pct = (v: number) => ((v - START.low) / (START.high - START.low)) * 100;
  const button = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 text-sm";

  return (
    <Surface variant="card" radius="2xl" className="my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <div>
        <p className="font-semibold text-foreground">Find the shortest length using only yes/no questions</p>
        <p className="mt-1 text-sm text-muted-foreground">We already have one route of {START.high} km, so the shortest is somewhere from {START.low} to {START.high} km.</p>
      </div>
      <div className="space-y-2">
        <div className="h-3 overflow-hidden rounded-full bg-ink/[0.06]" role="img" aria-label={`Still possible: ${range.low} to ${range.high} km`}>
          <div className="h-full rounded-full transition-all duration-300" style={{ marginLeft: `${Math.min(pct(range.low), 98)}%`, width: `${Math.max(2, pct(range.high) - pct(range.low))}%`, background: done ? C.green : C.teal }} />
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {done ? (
            <>
              Only one length is left: <strong className="text-foreground">{range.low} km</strong>. You found it in {asked.length} {asked.length === 1 ? "question" : "questions"}.
            </>
          ) : (
            <>
              Still possible: <strong className="text-foreground">{range.low} to {range.high} km</strong>
            </>
          )}
        </p>
      </div>
      {!done && (
        <div className="space-y-3">
          <label htmlFor="tsp-guess" className="block text-sm text-foreground">
            Is there a route of <strong className="font-mono tabular-nums">{guess} km</strong> or less?
          </label>
          <Slider id="tsp-guess" value={[guess]} min={range.low} max={range.high - 1} step={1} onValueChange={([v]) => setGuess(v)} aria-label="Length to ask about, in km" disabled={range.high - range.low < 2} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => ask(guess)} className={`${button} bg-primary font-semibold text-primary-foreground hover:bg-primary/90`}>
              Ask
            </button>
            <button type="button" onClick={() => setGuess(middle(range))} className={`${button} glass-pill glass-hover text-foreground`}>
              Jump to the middle
            </button>
          </div>
        </div>
      )}
      {asked.length > 0 && (
        <>
          <ol className="flex flex-wrap gap-2 text-sm" aria-label="Questions asked">
            {asked.map((a, i) => (
              <li key={i} className="rounded-full border border-border bg-ink/[0.03] px-3 py-1 text-foreground">
                ≤ {a.budget}? <strong>{a.yes ? "Yes" : "No"}</strong>
              </li>
            ))}
          </ol>
          <button type="button" onClick={reset} className={`${button} glass-pill glass-hover text-foreground`}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Start again
          </button>
        </>
      )}
      <p className="text-xs text-muted-foreground">Always asking about the middle needs at most {maxQuestions(START)} questions here. The demo already knows the answer: it stands in for a fast yes/no solver, which nobody has.</p>
    </Surface>
  );
}
