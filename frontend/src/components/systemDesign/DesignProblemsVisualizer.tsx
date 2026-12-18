// Design Problems (beta): system design as practice problems. Each problem is
// a brief with fixed traffic; the learner designs the system from an empty
// canvas, and the request simulator grades it against sample and hidden
// scenarios, a machine budget and structure checks. The list shows when no
// problem is chosen (?p= in the address); the problem's page otherwise.

import { ArrowRight } from "lucide-react";
import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";

import { statusOf, type ProblemStatus } from "../../lib/sysdesign/problems/progress";
import { PROBLEMS, problemById } from "../../lib/sysdesign/problems/problems";
import { Surface } from "../ui/surface";
import { BetaTag, DifficultyTag, StatusTag } from "./problems/tags";

const ProblemWorkspace = React.lazy(() => import("./problems/ProblemWorkspace"));

const ProblemList: React.FC = () => {
  // Progress lives in this browser: read it after the first render, so the prerendered page and the first client render match.
  const [status, setStatus] = React.useState<Record<string, ProblemStatus | undefined>>({});
  React.useEffect(() => {
    setStatus(Object.fromEntries(PROBLEMS.map((p) => [p.id, statusOf(p.id)])));
  }, []);
  const solved = PROBLEMS.filter((p) => status[p.id] === "accepted").length;
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="flex items-center gap-2">
          <BetaTag />
          <span className="text-xs text-muted-foreground">
            {solved} of {PROBLEMS.length} accepted
          </span>
        </p>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Each problem gives you a brief and its traffic. Design the system from an empty canvas, run the sample scenarios, then submit: hidden scenarios test it against spikes and failures. The simulator decides whether it's accepted.
        </p>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {PROBLEMS.map((p, i) => (
          <li key={p.id}>
            <Surface variant="card" radius="2xl" className="flex h-full flex-col gap-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">{i + 1}.</span>
                <h2 className="text-base font-semibold text-foreground">{p.title}</h2>
                <DifficultyTag d={p.difficulty} />
                <StatusTag status={status[p.id]} />
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{p.brief}</p>
              <p className="text-xs text-muted-foreground">
                {p.facts
                  .slice(0, 2)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(" · ")}{" "}
                · Budget {p.budget.machines} machines
              </p>
              <Link to={`?p=${p.id}`} className="mt-auto inline-flex min-h-10 w-fit items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground">
                {status[p.id] ? "Open" : "Start"} <ArrowRight className="h-4 w-4" />
              </Link>
            </Surface>
          </li>
        ))}
      </ul>
    </div>
  );
};

const DesignProblemsVisualizer: React.FC = () => {
  const [params] = useSearchParams();
  const problem = problemById(params.get("p"));
  React.useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [problem]);
  if (!problem) return <ProblemList />;
  return (
    <React.Suspense fallback={<p className="p-8 text-center text-sm text-muted-foreground">Loading the problem…</p>}>
      <ProblemWorkspace p={problem} />
    </React.Suspense>
  );
};

export default DesignProblemsVisualizer;
