// "Ask the AI tutor": sends the run the page just showed (its design, the
// measured numbers, the page's own verdict and diagnosis) for an explanation.
// The tutor explains; the pass/fail above it comes from the simulation.

import { GraduationCap, Loader2, Sparkles } from "lucide-react";
import * as React from "react";

import type { Challenge } from "../../../lib/sysdesign/playground/challenges";
import type { PlaygroundConfig } from "../../../lib/sysdesign/playground/config";
import type { RunSummary } from "../../../lib/sysdesign/playground/evaluate";
import { fetchReview, MAX_QUESTION, reviewPayload, type Review } from "../../../lib/sysdesign/playground/review";
import { C } from "../../ml/colors";

export const TutorReview: React.FC<{
  config: PlaygroundConfig;
  summary: RunSummary;
  challenge?: Challenge;
  hintsSeen: number;
  /** The design changed since this run: reviewing it would describe the old one. */
  stale: boolean;
}> = ({ config, summary, challenge, hintsSeen, stale }) => {
  const [question, setQuestion] = React.useState("");
  const [state, setState] = React.useState<{ kind: "idle" } | { kind: "loading" } | { kind: "done"; review: Review } | { kind: "error"; message: string }>({ kind: "idle" });
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const ask = async () => {
    setState({ kind: "loading" });
    try {
      const review = await fetchReview(reviewPayload(config, summary, challenge, hintsSeen, question));
      if (alive.current) setState({ kind: "done", review });
    } catch (e) {
      if (alive.current) setState({ kind: "error", message: e instanceof Error ? e.message : "Couldn't reach the AI tutor." });
    }
  };

  const r = state.kind === "done" ? state.review : null;
  return (
    <div className="space-y-3 rounded-2xl border border-ink/[0.08] p-4" aria-labelledby="pg-tutor-title">
      <p id="pg-tutor-title" className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <GraduationCap className="h-4 w-4" style={{ color: C.teal }} /> Ask the AI tutor about this run
      </p>
      <label htmlFor="pg-question" className="block text-xs text-muted-foreground">
        It explains what happened and what to try next. Ask a question too if you like (optional).
      </label>
      <textarea
        id="pg-question"
        value={question}
        maxLength={MAX_QUESTION}
        rows={2}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder="e.g. Why didn't adding workers help?"
        className="w-full resize-y rounded-xl border border-ink/[0.1] bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={ask}
          disabled={stale || state.kind === "loading"}
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity disabled:opacity-60"
        >
          {state.kind === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {state.kind === "loading" ? "The tutor is reading your run…" : r ? "Ask again" : "Review my run"}
        </button>
        {stale && <span className="text-xs text-muted-foreground">Run the changed design first, so the tutor reviews what you built.</span>}
      </div>

      {state.kind === "error" && (
        <p role="alert" className="text-sm" style={{ color: C.redText }}>
          {state.message}
        </p>
      )}

      {r && (
        <div className="space-y-3 text-sm leading-relaxed text-foreground" aria-live="polite">
          {r.answer && (
            <div className="rounded-xl border border-ink/[0.06] bg-well/20 px-3 py-2">
              <p className="text-xs font-medium text-muted-foreground">Answer to your question</p>
              <p>{r.answer}</p>
            </div>
          )}
          <p>{r.summary}</p>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Why</p>
            <ul className="list-disc space-y-1 pl-5">
              {r.why.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Try next</p>
            <p>{r.try_next}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">In the interview</p>
            <p>{r.interview_tip}</p>
          </div>
          <p className="text-xs text-muted-foreground">Written by an AI tutor, so it can be wrong. The pass or fail and the numbers above come from the simulation.</p>
        </div>
      )}
    </div>
  );
};
