// The worked solution for one design problem: the idea, the capacity sums,
// the design, what other designs would cost, what each hidden scenario tests and the answers that fail, with
// the reference design to load onto the canvas. It unlocks after a first
// submit or every hint, so learners try before they read.

import { BookOpen, CheckCircle2, ChevronDown, LayoutTemplate, Lock, XCircle } from "lucide-react";
import * as React from "react";

import { usd } from "../../../lib/sysdesign/cost";
import { problemCost } from "../../../lib/sysdesign/problems/grade";
import { TRADEOFFS } from "../../../lib/sysdesign/problems/tradeoffs";
import type { Problem } from "../../../lib/sysdesign/problems/types";
import { cn } from "../../../lib/utils";
import { C } from "../../ml/colors";
import { Surface } from "../../ui/surface";
import { toolBtn } from "../playground/canvas/editorState";

const Heading: React.FC<{ children: React.ReactNode }> = ({ children }) => <h4 className="text-sm font-semibold text-foreground">{children}</h4>;

/** The same problem at several prices, then both sides of each main decision. */
const Tradeoffs: React.FC<{ p: Problem }> = ({ p }) => {
  const { options, tradeoffs } = TRADEOFFS[p.id];
  const limit = p.budget.monthly ?? p.goals.maxRunCost ?? Infinity;
  const rows = options.map((o) => ({ ...o, monthly: o.about ?? problemCost(o.design(p), p).fixed }));
  return (
    <>
      <div className="space-y-2">
        <Heading>What the money buys</Heading>
        <p className="text-sm leading-relaxed text-muted-foreground">The same problem at different prices{p.goals.maxRunCost !== undefined ? ", with usage in the busiest scenario" : ", before traffic"}. The budget is {usd(limit)} a month.</p>
        <ul className="space-y-2">
          {rows.map((o) => (
            <li key={o.name} className={cn("rounded-xl border px-3 py-2 text-sm", o.chosen ? "border-primary bg-primary/[0.08]" : "border-ink/[0.06] bg-well/20")}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <span className="font-medium text-foreground">{o.name}</span>
                {o.chosen && <span className="text-xs font-semibold text-primary">This solution</span>}
                <span className="ml-auto font-semibold tabular-nums text-foreground">
                  {o.about ? "about " : ""}
                  {usd(o.monthly)}
                </span>
              </div>
              <p className="flex items-center gap-1.5 text-foreground">
                {o.fails ? <XCircle className="h-3.5 w-3.5 shrink-0" style={{ color: C.red }} aria-hidden /> : <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: C.green }} aria-hidden />}
                {o.fails ? `Fails “${p.scenarios.find((s) => s.id === o.fails)!.name}”` : "Passes every scenario"}
                {o.monthly > limit && (o.fails ? ", and is over the budget" : ", but over the budget")}
              </p>
              <p className="leading-relaxed text-muted-foreground">{o.note}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-2">
        <Heading>The trade-offs</Heading>
        <p className="text-sm leading-relaxed text-muted-foreground">Every choice gives something up. An interviewer wants to hear both sides, and when you'd choose differently.</p>
        <ul className="space-y-2">
          {tradeoffs.map((t) => (
            <li key={t.choice} className="rounded-xl border border-ink/[0.06] bg-well/20 px-3 py-2 text-sm leading-relaxed">
              <p className="font-medium text-foreground">{t.choice}</p>
              <dl className="grid gap-x-4 gap-y-1 text-muted-foreground sm:grid-cols-3">
                {(
                  [
                    ["You gain", t.gain],
                    ["You give up", t.giveUp],
                    ["When to choose differently", t.otherwise],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs font-semibold text-foreground">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
};

export const Solution: React.FC<{ p: Problem; unlocked: boolean; onLoad: () => void }> = ({ p, unlocked, onLoad }) => {
  const [open, setOpen] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const e = p.editorial;
  const hidden = p.scenarios.filter((s) => s.hidden);
  return (
    <Surface variant="card" radius="2xl" className="overflow-hidden p-0">
      <button
        type="button"
        onClick={() => unlocked && setOpen((o) => !o)}
        disabled={!unlocked}
        aria-expanded={unlocked ? open : undefined}
        aria-controls="dp-solution"
        className={cn("flex min-h-12 w-full items-center gap-2 px-4 py-3 text-left", unlocked ? "glass-hover" : "cursor-default")}
      >
        {unlocked ? <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden /> : <Lock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
        <span className="text-sm font-semibold text-foreground">Solution</span>
        <span className="text-sm text-muted-foreground">{unlocked ? (open ? "" : "A worked answer, with the design to load") : "Submit once, or see every hint, to unlock it."}</span>
        {unlocked && <ChevronDown className={cn("ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />}
      </button>

      {unlocked && open && (
        <div id="dp-solution" className="space-y-5 border-t border-ink/[0.08] p-4 sm:p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">This is one good answer, not the only one. Any design that follows the brief, passes every scenario and fits the budget is accepted.</p>
          <p className="text-sm leading-relaxed text-foreground">{e.approach}</p>

          <div className="space-y-2">
            <Heading>The numbers</Heading>
            <dl className="space-y-2">
              {e.numbers.map(([k, v]) => (
                <div key={k} className="rounded-xl border border-ink/[0.06] bg-well/20 px-3 py-2">
                  <dt className="text-sm font-medium text-foreground">{k}</dt>
                  <dd className="text-sm leading-relaxed text-muted-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="space-y-2">
            <Heading>The design</Heading>
            <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
              {e.design.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                className={toolBtn}
                onClick={() => {
                  onLoad();
                  setLoaded(true);
                }}
              >
                <LayoutTemplate className="h-4 w-4" /> Load this design onto the canvas
              </button>
              <span className="text-xs text-muted-foreground" role="status">
                {loaded ? "Loaded. Undo on the canvas brings your design back." : "It replaces your design; Undo brings yours back."}
              </span>
            </div>
          </div>

          <Tradeoffs p={p} />

          <div className="space-y-2">
            <Heading>What the hidden scenarios test</Heading>
            <ul className="space-y-1.5 text-sm leading-relaxed">
              {hidden.map((s) => (
                <li key={s.id}>
                  <span className="font-medium text-foreground">{s.name}.</span> <span className="text-muted-foreground">{e.scenarios[s.id]}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <Heading>Answers that fail</Heading>
            <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
              {e.mistakes.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
          <div>
            <Heading>Beyond the simulator</Heading>
            <p className="mb-1 text-sm leading-relaxed text-muted-foreground">What a real system also needs, and what an interviewer would ask next.</p>
            <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
              {e.beyond.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Surface>
  );
};
