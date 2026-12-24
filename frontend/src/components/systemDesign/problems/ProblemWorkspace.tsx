// One design problem: the brief, then the canvas editor starting from only
// the problem's users blocks, then Run samples and Submit. The simulator
// grades the design scenario by scenario; the result names every scenario,
// with its numbers, the bottleneck and what happened.

import { ReactFlowProvider } from "@xyflow/react";
import { CheckCircle2, ChevronLeft, EyeOff, Lightbulb, Loader2, Play, RotateCcw, Send, XCircle } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { cancelRuns } from "../../../lib/sysdesign/engine/background";
import { costLabels, fixedCost, PRICE_NOTE, usd } from "../../../lib/sysdesign/cost";
import { bottleneckOf, diagnoseCanvas } from "../../../lib/sysdesign/canvas/challenge";
import { keepLabel, KEEP_TIMES, validateCanvas, type CanvasDesign, type Issue, type Preset } from "../../../lib/sysdesign/canvas/model";
import { enforceProblem, gradeDesign, makeProblemNode, missingForProblem, problemLocks, problemCost, problemStart, PROBLEM_SEEDS, type ScenarioResult, type Submission } from "../../../lib/sysdesign/problems/grade";
import { onProgressChange } from "../../../lib/progress/account";
import { clearDraft, loadDraft, recordSubmit, saveDraft, statusOf } from "../../../lib/sysdesign/problems/progress";
import type { Problem } from "../../../lib/sysdesign/problems/types";
import { ms, pct } from "../../../lib/sysdesign/playground/evaluate";
import { CDN_MS, FILE_MS } from "../../../lib/sysdesign/engine/types";
import { RUN_MS } from "../../../lib/sysdesign/playground/config";
import { cn } from "../../../lib/utils";
import { C } from "../../ml/colors";
import { Stat } from "../../ml/shared";
import { GuestSave, SaveCard } from "../../progress/SavePrompt";
import { Surface } from "../../ui/surface";
import { CanvasEditor, IssueList } from "../playground/canvas/CanvasEditor";
import { CanvasCharts } from "../playground/canvas/CanvasResult";
import { toolBtn, useCanvasHistory, type Selected } from "../playground/canvas/editorState";
import { Solution } from "./Solution";
import { DifficultyTag, StatusTag } from "./tags";

const fingerprint = (cd: CanvasDesign) => JSON.stringify([cd.design, cd.roles]);

const listOf = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** The rules the drawing itself must follow, as the brief states them. The same sentences mark them passed in a result. */
function structureRules(p: Problem): string[] {
  const label = (id: string) => p.outside?.find((o) => o.id === id)?.label ?? id;
  if (p.ai) return p.requests.flatMap((r) => [`${r.label} always search the documents and reach an LLM API`, `${r.label} never wait in a queue`]);
  const pages = p.requests.filter((r) => !r.files).map((r) => r.label);
  const rules = [p.files ? (p.files.optional.length ? "Every page load reaches a database" : `${listOf(pages)} always reach a database`) : p.outside?.length ? "Every request ends at a database or a service you call" : "Every request reaches a database"];
  if (p.regions) {
    const names = [...new Set(Object.values(p.regions))];
    rules.push(`${listOf(names)} may each have their own database, but only one each`, "Searches read the database that their locations are saved in", "Locations never wait in a queue");
  } else if (p.requests.some((r) => r.op === "write")) rules.push("Every write goes to one database, the primary");
  if (p.writesClearCache) rules.push("Writes pass through every cache that serves reads");
  for (const [rid, targets] of Object.entries(p.mustReach ?? {})) {
    const r = p.requests.find((x) => x.id === rid);
    if (r) rules.push(`${r.label} always reach ${listOf(targets.map(label))}`);
  }
  if (p.files) {
    const files = p.requests.filter((r) => r.files).map((r) => r.label);
    rules.push(`${listOf(files)} always reach file storage`, `A changed ${p.files.what} shows within ${keepLabel(p.files.maxKeepMs)}`);
    if (p.files.optional.length) rules.push(`A page can be answered without ${listOf(p.files.optional.map(label))}, but not without the database`);
  }
  if (p.waitFor?.length) rules.push(`${listOf(p.waitFor.map(label))} ${p.waitFor.length > 1 ? "are" : "is"} called directly, never through a queue`);
  if (p.freshOnly?.length) rules.push(`${listOf(p.freshOnly.map(label))} ${p.freshOnly.length > 1 ? "are" : "is"} read fresh, never through a cache`);
  return rules;
}

// ---------------------------------------------------------------------------
// The brief

/** The monthly price of one of this problem's machines, before traffic. */
const price = (p: Problem, preset: Preset) => {
  const { node, role } = makeProblemNode(preset, problemStart(p), p);
  return `${usd(fixedCost(node, role && { [node.id]: role }))} a month`;
};

const Brief: React.FC<{ p: Problem; hints: number; onHint: () => void }> = ({ p, hints, onHint }) => {
  const usage = p.goals.maxRunCost !== undefined;
  const samples = p.scenarios.filter((s) => !s.hidden);
  const hidden = p.scenarios.length - samples.length;
  return (
    <Surface variant="card" radius="2xl" className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-foreground">{p.brief}</p>
        <dl className="grid grid-cols-2 gap-2">
          {p.facts.map(([k, v]) => (
            <Stat key={k} label={k} value={v} />
          ))}
        </dl>
        <p className="text-xs leading-relaxed text-muted-foreground">{p.scaleNote}</p>
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-foreground">Machines you can use</p>
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
            <li>
              App server: {p.machines.appServer.workers} requests at once, {ms(p.machines.appServer.ms)} each on average; {price(p, "appServer")}
            </li>
            <li>
              Database: {p.machines.database.workers} queries at once, {ms(p.machines.database.ms)} each on average; {price(p, "database")}
            </li>
            <li>Cache: holds {p.machines.cache.capacity.toLocaleString()} entries, answers in about 1 ms; {price(p, "cache")}</li>
            <li>Queue: as many consumers and as much room as you set</li>
            {p.files && (
              <>
                <li>
                  File storage: holds the {p.files.gb.toLocaleString()} GB of {p.files.what}s, {p.files.fileKb} KB each. A {p.files.what} takes about {FILE_MS} ms; {price(p, "fileStore")}
                </li>
                <li>
                  CDN: answers in about {CDN_MS} ms when it has a copy. You choose how long it keeps one: {listOf(KEEP_TIMES.map((k) => k.label))}
                </li>
                <li>On any line from a server: a time limit, a circuit breaker, and whether the page can be answered without that call</li>
              </>
            )}
            {p.ai && (
              <>
                <li>
                  LLM API: a large or a small model, each with {p.ai.outputPerMin.toLocaleString()} output tokens and {p.ai.requestsPerMin.toLocaleString()} requests a minute. Connect one to another to make that one its backup
                </li>
                <li>
                  Vector database: {p.ai.gb} GB of documents, adds {p.ai.passages} passages to each prompt
                </li>
              </>
            )}
          </ul>
          <p className="text-xs text-muted-foreground">{usage ? "Prices are on the blocks. Usage, such as data sent to users, is added after a run." : `Load balancers cost ${price(p, "loadBalancer")} each. The budget is the price before traffic: what load balancers and queues charge for each request isn't counted. ${PRICE_NOTE}`}</p>
        </div>
        {!!p.outside?.length && (
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-foreground">Services you call (not yours)</p>
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
              {p.outside.map((o) => (
                <li key={o.id}>
                  <span className="text-foreground">{o.label}</span>: {o.workers} requests at once, {ms(o.ms)} each on average; {o.note}
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">They're already on the canvas. You can send requests to them, but not change them, and they don't count towards the budget.</p>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-foreground">Goals, in every scenario</p>
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
            {p.requests.filter((r) => p.goals.p99Ms[r.id] !== undefined).map((r) => (
              <li key={r.id}>
                {r.label}: slowest 1% (p99) under {ms(p.goals.p99Ms[r.id])}
              </li>
            ))}
            {p.requests.filter((r) => p.goals.meanMs?.[r.id] !== undefined).map((r) => (
              <li key={r.id}>{r.label}: average {p.ai ? "full answer " : ""}under {ms(p.goals.meanMs![r.id])}</li>
            ))}
            {p.requests.filter((r) => p.goals.minAnswered?.[r.id] !== undefined).map((r) => (
              <li key={`a-${r.id}`}>
                {r.label}: at least {pct(p.goals.minAnswered![r.id], 0)} answered{p.goals.minWhole?.[r.id] ? `, and ${pct(p.goals.minWhole[r.id], 0)} with nothing left out` : ""}
              </li>
            ))}
            {p.goals.minAnswered ? null : p.ai ? <li>At least {pct(1 - p.goals.maxFailed, 0)} of {p.requests[0].label.toLowerCase()} are answered</li> : <li>At most {pct(p.goals.maxFailed, 1)} of requests fail</li>}
            {p.goals.minLargeShare !== undefined && <li>At least half the LLM calls are answered by the large model</li>}
            {p.goals.maxRunCost !== undefined && <li>At most {usd(p.goals.maxRunCost)} a month, usage included</li>}
            {p.goals.queue && (
              <>
                <li>{p.goals.queue.maxLost ? `At most ${p.goals.queue.maxLost.toLocaleString()} ${p.goals.queue.what.toLowerCase()} lost` : `No ${p.goals.queue.what.toLowerCase()} lost`}</li>
                <li>
                  At most {p.goals.queue.maxWaitingAtEnd.toLocaleString()} {p.goals.queue.what.toLowerCase()} still waiting when the run ends
                </li>
              </>
            )}
            {p.budget.monthly !== undefined && <li>At most {usd(p.budget.monthly)} a month, before traffic</li>}
            {structureRules(p).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Some scenarios relax a goal; the result says which.</p>
        </div>
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-foreground">Scenarios</p>
          <ul className="space-y-1 text-sm">
            {samples.map((s) => (
              <li key={s.id}>
                <span className="font-medium text-foreground">{s.name}.</span> <span className="text-muted-foreground">{s.what}</span>
              </li>
            ))}
            {hidden > 0 && (
              <li className="flex items-center gap-1.5 text-muted-foreground">
                <EyeOff className="h-3.5 w-3.5" aria-hidden /> {hidden} hidden {hidden === 1 ? "scenario runs" : "scenarios run"} only when you submit.
              </li>
            )}
          </ul>
        </div>
        <div className="space-y-2">
          {p.hints.slice(0, hints).map((h, i) => (
            <p key={h} className="rounded-xl border border-ink/[0.08] bg-well/20 px-3 py-2 text-sm leading-relaxed text-foreground">
              <span className="font-semibold">Hint {i + 1}.</span> {h}
            </p>
          ))}
          {hints < p.hints.length && (
            <button type="button" onClick={onHint} className={toolBtn}>
              <Lightbulb className="h-4 w-4" /> {hints ? "Another hint" : "Show a hint"}
            </button>
          )}
        </div>
      </div>
    </Surface>
  );
};

// ---------------------------------------------------------------------------
// The result

const Check: React.FC<{ ok: boolean; children: React.ReactNode }> = ({ ok, children }) => (
  <li className="flex items-start gap-2 text-sm">
    {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: C.green }} aria-label="passed" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: C.red }} aria-label="failed" />}
    <span className="text-foreground">{children}</span>
  </li>
);

const ScenarioDetail: React.FC<{ r: ScenarioResult; cd: CanvasDesign }> = ({ r, cd }) => {
  const notes = diagnoseCanvas(cd, r.summary);
  return (
    <div className="space-y-3 border-t border-ink/[0.08] p-3 sm:p-4">
      <p className="text-sm text-muted-foreground">{r.scenario.what}</p>
      <ul className="grid gap-2 sm:grid-cols-3">
        {r.checks.map((k) => (
          <li key={k.label} className="rounded-xl border border-ink/[0.06] bg-well/20 px-3 py-2 text-sm">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              {k.ok ? <CheckCircle2 className="h-3.5 w-3.5" style={{ color: C.green }} /> : <XCircle className="h-3.5 w-3.5" style={{ color: C.red }} />}
              {k.label}
            </span>
            <span className="font-mono tabular-nums text-foreground">{k.actual}</span> <span className="text-xs text-muted-foreground">({k.target})</span>
          </li>
        ))}
      </ul>
      <div className="space-y-1.5">
        <p className="text-sm font-semibold text-foreground">What happened</p>
        <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
      <CanvasCharts cd={cd} run={{ runs: [r.summary] }} notes={[]} />
      <p className="text-xs text-muted-foreground">The canvas shows how busy each block was in this scenario. Pass or fail uses the middle of {PROBLEM_SEEDS.length} runs.</p>
    </div>
  );
};

const Result: React.FC<{ p: Problem; sub: Submission; cd: CanvasDesign; stale: boolean; open: string | null; onOpen: (id: string | null) => void }> = ({ p, sub, cd, stale, open, onOpen }) => {
  const passed = sub.scenarios.filter((s) => s.passed).length;
  const ok = sub.kind === "submit" ? sub.accepted : passed === sub.scenarios.length && !sub.structure.length && sub.withinBudget;
  const title = sub.kind === "submit" ? (sub.accepted ? "Accepted" : "Not accepted yet") : ok ? "Samples pass" : "Samples don't pass yet";
  const tone = ok ? C.green : C.red;
  const usage = p.goals.maxRunCost !== undefined;
  return (
    <section aria-label="Result" aria-live="polite" className={cn("space-y-3 transition-opacity", stale && "opacity-60")}>
      {stale && <p className="text-sm font-medium text-muted-foreground">You changed the design since this run. Run it again to test the change.</p>}
      <div className="space-y-3 rounded-2xl border-2 p-4" style={{ borderColor: tone, background: `color-mix(in srgb, ${tone} 8%, transparent)` }}>
        <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-foreground">
          {ok ? <CheckCircle2 className="h-5 w-5" style={{ color: tone }} /> : <XCircle className="h-5 w-5" style={{ color: tone }} />}
          {title}
          <span className="text-sm font-normal text-muted-foreground">
            {passed} of {sub.scenarios.length} {sub.kind === "submit" ? "scenarios" : "samples"} passed
          </span>
        </p>
        <ul className="space-y-1">
          {p.budget.monthly !== undefined && (
            <Check ok={sub.withinBudget}>
              {usd(sub.monthly)} of {usd(p.budget.monthly)} a month
            </Check>
          )}
          {sub.structure.length
            ? sub.structure.map((s) => (
                <Check key={s} ok={false}>
                  {s}
                </Check>
              ))
            : structureRules(p).map((r) => (
                <Check key={r} ok>
                  {r}
                </Check>
              ))}
        </ul>
        {sub.kind === "samples" && ok && <p className="text-sm text-foreground">Now submit: the hidden scenarios test the same design against a spike and a failure.</p>}
        {sub.accepted && <p className="text-sm leading-relaxed text-foreground">{p.lesson}</p>}
        {sub.accepted && <p className="text-sm leading-relaxed text-foreground">Now ask what your money bought. “What the money buys” in the solution compares cheaper and dearer designs, and what each one gives up.</p>}
        {!ok && (
          <p className="text-sm text-muted-foreground">
            Stuck? Read up on{" "}
            {p.concepts.map((c, i) => (
              <React.Fragment key={c.key}>
                {i > 0 && " or "}
                <Link to={`/visualize/${c.key}`} className="font-medium text-primary underline-offset-2 hover:underline">
                  {c.label}
                </Link>
              </React.Fragment>
            ))}
            , or show a hint above. After a submit, the solution unlocks.
          </p>
        )}
      </div>

      <Surface variant="card" radius="2xl" className="overflow-hidden p-0">
        <ul>
          {sub.scenarios.map((r) => {
            const isOpen = open === r.scenario.id;
            return (
              <li key={r.scenario.id} className="border-b border-ink/[0.08] last:border-b-0">
                <button type="button" onClick={() => onOpen(isOpen ? null : r.scenario.id)} aria-expanded={isOpen} className="glass-hover flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left sm:px-4">
                  {r.passed ? <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: C.green }} aria-label="passed" /> : <XCircle className="h-4 w-4 shrink-0" style={{ color: C.red }} aria-label="failed" />}
                  <span className="text-sm font-medium text-foreground">{r.scenario.name}</span>
                  {r.scenario.hidden && <span className="glass-pill px-2 py-0.5 text-[11px] text-muted-foreground">hidden</span>}
                  <span className="ml-auto flex flex-wrap gap-x-3 font-mono text-xs tabular-nums text-muted-foreground">
                    {p.requests.map((q) => (
                      <span key={q.id}>
                        {usage ? `${q.label} average` : `${q.label} p99`} {r.byRequest[q.id].p99 > 0 ? ms(usage ? r.byRequest[q.id].mean : r.byRequest[q.id].p99) : "–"}
                      </span>
                    ))}
                    <span>failed {pct(r.failed)}</span>
                  </span>
                </button>
                {isOpen && <ScenarioDetail r={r} cd={cd} />}
              </li>
            );
          })}
        </ul>
      </Surface>
    </section>
  );
};

// ---------------------------------------------------------------------------

function Workspace({ p }: { p: Problem }) {
  const enforce = React.useCallback((cd: CanvasDesign) => enforceProblem(cd, p), [p]);
  const history = useCanvasHistory(() => enforceProblem(loadDraft(p.id) ?? problemStart(p), p), enforce);
  const cd = history.cd;
  const locks = React.useMemo(() => problemLocks(p), [p]);
  const make = React.useCallback((preset: Preset, d: CanvasDesign) => makeProblemNode(preset, d, p), [p]);
  const [selected, setSelected] = React.useState<Selected>(null);
  const [issues, setIssues] = React.useState<Issue[]>([]);
  const [running, setRunning] = React.useState<{ kind: Submission["kind"]; done: number; of: number } | null>(null);
  const [result, setResult] = React.useState<{ sub: Submission; cd: CanvasDesign; fp: string } | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState(() => statusOf(p.id));
  const [hints, setHints] = React.useState(0);
  const token = React.useRef(0);
  const clearIssues = React.useCallback(() => setIssues([]), []);

  // Signing in can bring an accepted status from the account.
  React.useEffect(() => onProgressChange(() => setStatus(statusOf(p.id))), [p.id]);

  // Keep the draft (in this browser, and in the account when signed in), a
  // moment after the last change. Opening the problem is not a change: saving
  // then would make an untouched start design look newer than the account's draft.
  const opened = React.useRef(cd);
  React.useEffect(() => {
    if (cd === opened.current) return;
    const t = window.setTimeout(() => saveDraft(p.id, cd), 400);
    return () => window.clearTimeout(t);
  }, [cd, p.id]);

  /** Before leaving for the login or sign-up page: don't lose a change from the last moment. */
  const keepNow = () => {
    if (cd !== opened.current) saveDraft(p.id, cd);
  };

  // Stop a run on leaving the page.
  React.useEffect(
    () => () => {
      token.current++;
      cancelRuns();
    },
    [],
  );

  const stale = !!result && result.fp !== fingerprint(cd);
  const shown = result && !stale ? (result.sub.scenarios.find((s) => s.scenario.id === open) ?? result.sub.scenarios.find((s) => !s.passed) ?? (p.goals.maxRunCost !== undefined ? [...result.sub.scenarios].sort((a, b) => (b.cost?.total ?? 0) - (a.cost?.total ?? 0))[0] : result.sub.scenarios[result.sub.scenarios.length - 1])) : undefined;
  const stats = shown?.summary.blocks;
  const bottleneck = shown && result ? bottleneckOf(result.cd, shown.summary) : null;

  const startOver = () => {
    history.reset(problemStart(p));
    clearDraft(p.id);
    setSelected(null);
    setIssues([]);
  };

  const loadSolution = () => {
    history.reset(enforceProblem(p.reference(), p));
    setSelected(null);
    setIssues([]);
  };

  const go = async (kind: Submission["kind"]) => {
    const found = [...missingForProblem(cd, p).map((message) => ({ message })), ...validateCanvas(cd)];
    setIssues(found);
    if (found.length) return;
    const my = ++token.current;
    cancelRuns();
    setError(null);
    const of = p.scenarios.filter((s) => kind === "submit" || !s.hidden).length;
    setRunning({ kind, done: 0, of });
    try {
      const sub = await gradeDesign(cd, p, kind, undefined, (done) => my === token.current && setRunning({ kind, done, of }));
      if (my !== token.current) return;
      setResult({ sub, cd, fp: fingerprint(cd) });
      setOpen(sub.scenarios.find((s) => !s.passed)?.scenario.id ?? null);
      if (kind === "submit") {
        recordSubmit(p.id, sub.accepted);
        setStatus(statusOf(p.id));
      }
    } catch (e) {
      if (my === token.current) setError(e instanceof Error ? e.message : "The simulation failed.");
    } finally {
      if (my === token.current) setRunning(null);
    }
  };

  const cost = shown?.cost ?? problemCost(cd, p);
  const over = p.budget.monthly !== undefined && cost.fixed > p.budget.monthly;
  const btn = "inline-flex min-h-10 items-center gap-2 rounded-full px-5 text-sm font-medium transition-opacity disabled:opacity-60";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link to="?" className={toolBtn}>
          <ChevronLeft className="h-4 w-4" /> All problems
        </Link>
        <h2 className="text-xl font-bold tracking-tight text-foreground">{p.title}</h2>
        <DifficultyTag d={p.difficulty} />
        <StatusTag status={status} />
      </div>

      <Brief p={p} hints={hints} onHint={() => setHints((h) => Math.min(p.hints.length, h + 1))} />
      <Solution p={p} unlocked={!!status || hints >= p.hints.length} onLoad={loadSolution} />

      <CanvasEditor
        history={history}
        locks={locks}
        make={make}
        selected={selected}
        onSelect={setSelected}
        stats={stats}
        bottleneck={bottleneck}
        costs={costLabels(cost, cd.design)}
        issues={issues}
        onEdited={clearIssues}
        running={!!running}
        active
        emptyText="Press Start over to bring back the users blocks."
        status={
          p.budget.monthly === undefined ? (
            <span>{usd(cost.total)} a month{shown?.cost ? ` · ${shown.scenario.name}` : " before usage"}</span>
          ) : (
            <span style={over ? { color: C.redText } : undefined}>
              {usd(cost.fixed)} of {usd(p.budget.monthly)} a month
            </span>
          )
        }
        toolbar={
          <button type="button" className={toolBtn} onClick={startOver}>
            <RotateCcw className="h-4 w-4" /> Start over
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => go("samples")} disabled={!!running} className={cn(btn, "glass-pill glass-hover text-foreground")}>
          {running?.kind === "samples" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Run samples
        </button>
        <button type="button" onClick={() => go("submit")} disabled={!!running} className={cn(btn, "bg-primary text-primary-foreground")}>
          {running?.kind === "submit" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Submit
        </button>
        <span className="text-sm text-muted-foreground" role="status">
          {running ? `Running scenario ${Math.min(running.done + 1, running.of)} of ${running.of}…` : `Each scenario is ${RUN_MS / 1000} s of traffic, run ${PROBLEM_SEEDS.length} times.`}
        </span>
      </div>
      <GuestSave
        label="Save progress"
        text="Create a free account or log in to save your progress and drafts. They'll be there on any device you use."
        note="Kept in this browser only for now."
        onLeave={keepNow}
      />
      <IssueList issues={issues} onSelect={setSelected} />
      {error && (
        <p role="alert" className="text-sm" style={{ color: C.redText }}>
          {error}
        </p>
      )}
      {result?.sub.kind === "submit" && (
        <SaveCard
          key={String(result.sub.accepted)}
          title={result.sub.accepted ? "Accepted! Keep it in your account" : "Don't lose your draft"}
          text={`Your ${result.sub.accepted ? "result and design are" : "draft is"} only in this browser right now. Create a free account to keep your progress on any device.`}
          onLeave={keepNow}
        />
      )}
      {result && <Result p={p} sub={result.sub} cd={result.cd} stale={stale} open={open} onOpen={setOpen} />}
    </div>
  );
}

export default function ProblemWorkspace({ p }: { p: Problem }) {
  return (
    <ReactFlowProvider>
      <Workspace key={p.id} p={p} />
    </ReactFlowProvider>
  );
}
