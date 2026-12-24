// Design Problems: system design as practice problems. Each problem is
// a brief with fixed traffic; the learner designs the system from an empty
// canvas, and the request simulator grades it against sample and hidden
// scenarios, a machine budget and structure checks. The list shows when no
// problem is chosen (?p= in the address); the problem's page otherwise.

import { ArrowRight } from "lucide-react";
import * as React from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";

import { useAuth } from "../../contexts/AuthContext";
import { onProgressChange, useProgressReady } from "../../lib/progress/account";
import { loginHref, signupHref } from "../../lib/returnTo";
import { statusOf, type ProblemStatus } from "../../lib/sysdesign/problems/progress";
import { usd } from "../../lib/sysdesign/cost";
import { PROBLEMS, problemById } from "../../lib/sysdesign/problems/problems";
import { Surface } from "../ui/surface";
import type { Problem } from "../../lib/sysdesign/problems/types";
import { cn } from "../../lib/utils";
import { DifficultyTag, StatusTag } from "./problems/tags";

const ProblemWorkspace = React.lazy(() => import("./problems/ProblemWorkspace"));

const loading = (text: string) => <p className="p-8 text-center text-sm text-muted-foreground">{text}</p>;

/** The workspace opens once saved progress has loaded, so it starts from the right draft. */
const ProblemPage: React.FC<{ p: Problem }> = ({ p }) => {
  const ready = useProgressReady();
  if (!ready) return loading("Loading your progress…");
  return (
    <React.Suspense fallback={loading("Loading the problem…")}>
      <ProblemWorkspace p={p} />
    </React.Suspense>
  );
};

/** Where progress is kept: shown once auth has loaded, so the prerendered page matches the first render. */
const SavedWhere: React.FC = () => {
  const { user, isLoading } = useAuth();
  const { pathname, search } = useLocation();
  if (isLoading) return null;
  return user ? (
    <> · Saved to your account</>
  ) : (
    <>
      {" "}
      · Saved in this browser only.{" "}
      <Link to={signupHref(pathname + search)} className="font-medium text-primary underline-offset-2 hover:underline">
        Create a free account
      </Link>{" "}
      or{" "}
      <Link to={loginHref(pathname + search)} className="font-medium text-primary underline-offset-2 hover:underline">
        log in
      </Link>{" "}
      to keep it on any device.
    </>
  );
};

const ProblemList: React.FC = () => {
  // Progress is read from this browser (the account's copy when signed in): read it after the first render, so the prerendered page and the first client render match.
  const [status, setStatus] = React.useState<Record<string, ProblemStatus | undefined>>({});
  React.useEffect(() => {
    const load = () => setStatus(Object.fromEntries(PROBLEMS.map((p) => [p.id, statusOf(p.id)])));
    load();
    return onProgressChange(load);
  }, []);
  const solved = PROBLEMS.filter((p) => status[p.id] === "accepted").length;
  const [level, setLevel] = React.useState<Problem["difficulty"] | "all">("all");
  const levels = [
    { value: "all", label: "All", count: PROBLEMS.length },
    ...(["easy", "medium", "hard"] as const).map((d) => ({ value: d, label: d[0].toUpperCase() + d.slice(1), count: PROBLEMS.filter((p) => p.difficulty === d).length })),
  ] as const;
  const shown = PROBLEMS.map((p, i) => ({ p, n: i + 1 })).filter(({ p }) => level === "all" || p.difficulty === level);
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">
          {solved} of {PROBLEMS.length} accepted
          <SavedWhere />
        </p>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Each problem gives you a brief and its traffic. Design the system from an empty canvas, run the sample scenarios, then submit: hidden scenarios test it against spikes and failures. The simulator decides whether it's accepted.
        </p>
      </div>
      <div role="group" aria-label="Show problems by difficulty" className="flex flex-wrap gap-2">
        {levels.map((l) => (
          <button
            key={l.value}
            type="button"
            aria-pressed={level === l.value}
            onClick={() => setLevel(l.value)}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors",
              level === l.value ? "border-primary bg-primary/10 font-semibold text-foreground" : "border-ink/[0.1] text-muted-foreground hover:text-foreground",
            )}
          >
            {l.label} <span className="text-xs font-normal text-muted-foreground">{l.count}</span>
          </button>
        ))}
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {shown.map(({ p, n }) => (
          <li key={p.id}>
            <Surface variant="card" radius="2xl" className="flex h-full flex-col gap-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">{n}.</span>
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
                · Budget {p.goals.maxRunCost !== undefined ? `${usd(p.goals.maxRunCost)} a month` : `${p.budget.machines} machines`}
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
    <ProblemPage p={problem} />
  );
};

export default DesignProblemsVisualizer;
