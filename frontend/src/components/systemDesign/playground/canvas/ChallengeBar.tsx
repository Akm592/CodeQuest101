// Above the canvas: pick one of the guided builder's challenges, or build
// freely. A challenge shows its brief, its goals (the machine count and cost live) and
// hints revealed one at a time, ending with a design that passes.

import { CheckCircle2, Lightbulb } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { ALL_CHALLENGES, type AnyChallenge, type CanvasGoals } from "../../../../lib/sysdesign/canvas/canvasChallenges";
import { usd } from "../../../../lib/sysdesign/cost";
import { cn } from "../../../../lib/utils";
import { C } from "../../../ml/colors";
import { Surface } from "../../../ui/surface";
import { msLabel, pct } from "./labels";

export const SANDBOX = "sandbox";

export type Starter = "web" | "photos" | "chatbot";

export const ChallengePicker: React.FC<{ mode: string; onChoose: (id: string) => void; onStarter: (s: Starter) => void; passed: Set<string> }> = ({ mode, onChoose, onStarter, passed }) => (
  <div className="space-y-4">
    <div className="space-y-2">
      <h2 className="text-sm font-semibold text-foreground">Starter designs</h2>
      {(
        [
          ["web", "Web app", "Users, a load balancer, three app servers and a database."],
          ["photos", "Photo sharing app", "Every photo goes through the app server, and one service it calls turns slow."],
          ["chatbot", "Support chatbot", "A chat app that searches your documents, then asks an LLM to write the answer."],
        ] as const
      ).map(([key, title, text]) => (
        <button key={key} type="button" onClick={() => onStarter(key)} className="block min-h-11 w-full rounded-xl border border-ink/[0.08] px-3 py-2 text-left transition-colors hover:bg-ink/[0.04]">
          <span className="block text-sm font-semibold text-foreground">{title}</span>
          <span className="block text-xs leading-relaxed text-muted-foreground">{text}</span>
        </button>
      ))}
      <p className="text-xs text-muted-foreground">
        A starter replaces what is on the canvas; Undo brings it back. The{" "}
        <Link to="/visualize/designProblems?p=photo-sharing" className="font-medium text-primary underline-offset-2 hover:underline">
          photo app
        </Link>{" "}
        and the{" "}
        <Link to="/visualize/designProblems?p=support-chatbot" className="font-medium text-primary underline-offset-2 hover:underline">
          chatbot
        </Link>{" "}
        are Design Problems too.
      </p>
    </div>
    <h2 className="text-sm font-semibold text-foreground">Challenges</h2>
  <div role="group" aria-label="Pick a challenge, or build freely" className="flex flex-wrap gap-2">
    {[{ id: SANDBOX, title: "Free sandbox" }, ...ALL_CHALLENGES.map((c, i) => ({ id: c.id, title: `${i + 1}. ${c.title}` }))].map((o) => (
      <button
        key={o.id}
        type="button"
        aria-pressed={mode === o.id}
        onClick={() => onChoose(o.id)}
        className={cn(
          "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors",
          mode === o.id ? "border-primary bg-primary/[0.08] font-semibold text-primary" : "border-ink/[0.08] text-foreground hover:bg-ink/[0.04]",
        )}
      >
        {o.title}
        {passed.has(o.id) && <CheckCircle2 className="h-4 w-4" style={{ color: C.green }} aria-label="passed" />}
      </button>
    ))}
  </div>
  </div>
);

export const ChallengeCard: React.FC<{ challenge: AnyChallenge; machines: number; cost: number; hints: number; onHint: () => void; onLoadSolution: () => void }> = ({ challenge, machines, cost, hints, onHint, onLoadSolution }) => {
  const g: CanvasGoals = challenge.goals;
  const goals = [
    ...(g.answered ?? []).map((a) => `${a.label ?? "Requests answered"}: at least ${pct(a.share, 0)}`),
    g.p99Ms !== undefined && `p99 under ${msLabel(g.p99Ms)}`,
    g.maxErrorRate !== undefined && `at most ${pct(g.maxErrorRate, g.maxErrorRate < 0.01 ? 1 : 0)} failed`,
    g.maxServers !== undefined && `at most ${g.maxServers} machines (now ${machines})`,
    g.maxMonthly !== undefined && `at most ${usd(g.maxMonthly)} a month before usage (now ${usd(cost)})`,
    g.maxRunCost !== undefined && `at most ${usd(g.maxRunCost)} a month with usage, for the servers that really ran`,
  ].filter(Boolean) as string[];
  return (
    <Surface variant="card" radius="2xl" className="space-y-3 p-4 sm:p-5">
      <div className="space-y-1.5">
        <p className="text-lg font-semibold text-foreground">{challenge.title}</p>
        <p className="text-sm leading-relaxed text-muted-foreground">{challenge.brief}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Goals:</span>
        {goals.map((t) => (
          <span key={t} className="glass-pill px-3 py-1 text-foreground">
            {t}
          </span>
        ))}
      </div>
      {challenge.hints.slice(0, hints).map((h, i) => (
        <p key={h} className="flex gap-2 rounded-xl border border-ink/[0.08] px-3 py-2 text-sm text-foreground">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" style={{ color: C.amber }} />
          <span>
            <span className="font-medium">Hint {i + 1}.</span> {h}
          </span>
        </p>
      ))}
      <div className="flex flex-wrap gap-2">
        {hints < challenge.hints.length ? (
          <button type="button" onClick={onHint} className="glass-pill glass-hover inline-flex min-h-10 items-center gap-2 px-4 text-sm text-foreground">
            <Lightbulb className="h-4 w-4" /> {hints ? "Another hint" : "Show a hint"} ({hints + 1} of {challenge.hints.length})
          </button>
        ) : (
          <button type="button" onClick={onLoadSolution} className="glass-pill glass-hover inline-flex min-h-10 items-center gap-2 px-4 text-sm text-foreground">
            Load a design that passes
          </button>
        )}
      </div>
    </Surface>
  );
};
