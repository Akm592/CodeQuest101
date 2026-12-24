// System Design Playground: the free canvas. The learner drags blocks from a
// palette, connects them, tunes each one, and runs the design through the same
// request simulator as the guided builder, freely or in one of the guided
// builder's challenges. The editor itself is CanvasEditor, shared with the
// Design Problems page.
//
// It fills the window: the design needs the room, and Run, the results and the
// canvas should be on screen together. It is drawn over the page, which is
// made inert until the learner goes back to the guided builder or leaves.

import { ReactFlowProvider } from "@xyflow/react";
import { ArrowLeft, ChevronDown, Copy, Eraser, Loader2, MoreHorizontal, Play, RotateCcw, Save, X } from "lucide-react";
import * as React from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";

import { canGoBack, directoryFor } from "../../../../lib/navigation";
import { useAccountId } from "../../../../lib/progress/account";
import { costLabels, designCost, usd } from "../../../../lib/sysdesign/cost";
import { cancelRuns } from "../../../../lib/sysdesign/engine/background";
import { autoLayout, chatbotStarter, emptyCanvas, hasFiles, hasLlm, machineCount, photoStarter, starterCanvas, validateCanvas, type CanvasDesign, type Issue, type Preset } from "../../../../lib/sysdesign/canvas/model";
import { useBudget } from "../../../../lib/sysdesign/canvas/budget";
import { bottleneckOf, canvasLocks, CHALLENGE_SEEDS, checkCanvasGoals, enforceCanvasLocks, makeChallengeNode, missingForChallenge, solutionOf, startOf } from "../../../../lib/sysdesign/canvas/challenge";
import { canvasReviewPayload } from "../../../../lib/sysdesign/canvas/review";
import { runCanvas, type CanvasRun } from "../../../../lib/sysdesign/canvas/run";
import { ALL_CHALLENGES, anyChallengeById, type CanvasGoals } from "../../../../lib/sysdesign/canvas/canvasChallenges";
import { keepLastCanvas, lastCanvas, type CanvasDoc, type SavedDesign } from "../../../../lib/sysdesign/canvas/saved";
import { decodeCanvas, encodeCanvas } from "../../../../lib/sysdesign/canvas/share";
import { RUN_MS } from "../../../../lib/sysdesign/playground/config";
import { cn } from "../../../../lib/utils";
import { visualizations } from "../../../homepage/catalog";
import { C } from "../../../ml/colors";
import { SaveCard } from "../../../progress/SavePrompt";
import ThemeToggle from "../../../ThemeToggle";
import { TutorReview } from "../TutorReview";
import { CanvasEditor, IssueList } from "./CanvasEditor";
import { toolBtn, useCanvasHistory, type Selected } from "./editorState";
import { CanvasResult } from "./CanvasResult";
import { CostPanel } from "./CostPanel";
import { msLabel, pct } from "./labels";
import { Popover } from "./Popover";
import { SavedDesigns } from "./SavedDesigns";
import { ChallengeCard, ChallengePicker, SANDBOX, type Starter } from "./ChallengeBar";

const SEEDS = [1];

const laidOut = (cd: CanvasDesign): CanvasDesign => ({ ...cd, positions: { ...autoLayout(cd.design), ...cd.positions } });

/** A shared link's design, else the last canvas kept in this browser, else the starter. */
function initial(account: string | null): { cd: CanvasDesign; doc: CanvasDoc; fromLink: boolean } {
  const m = window.location.hash.match(/^#c=(.+)$/);
  const shared = m ? decodeCanvas(m[1]) : null;
  if (shared) return { cd: laidOut(shared), doc: { saved: null, base: "" }, fromLink: true };
  const last = lastCanvas(account);
  const kept = last && decodeCanvas(last.c);
  if (last && kept) {
    const cd = laidOut(kept);
    // Loading tidies a design, so its encoding can change: one with nothing unsaved must still say so.
    return { cd, doc: { saved: last.saved, base: last.c === last.base ? encodeCanvas(cd) : last.base }, fromLink: false };
  }
  const cd = starterCanvas();
  return { cd, doc: { saved: null, base: encodeCanvas(cd) }, fromLink: false };
}

/** Takes a design link out of the address, so a refresh shows the learner's canvas and not the link's. */
function dropLinkHash() {
  if (window.location.hash.startsWith("#c=")) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
}

const fingerprint = (cd: CanvasDesign, mode: string) => JSON.stringify([cd.design, cd.faults, mode]);

function Canvas({ active, account, onGuided }: { active: boolean; account: string | null; onGuided: () => void }) {
  const navigate = useNavigate();
  // Sandbox, or the id of the guided builder's challenge being played here.
  const [mode, setMode] = React.useState<string>(SANDBOX);
  const challenge = anyChallengeById(mode);
  const enforce = React.useMemo(() => (challenge ? (cd: CanvasDesign) => enforceCanvasLocks(cd, challenge) : undefined), [challenge]);
  const [start] = React.useState(() => initial(account));
  const history = useCanvasHistory(() => start.cd, enforce);
  const cd = history.cd;
  const [doc, setDoc] = React.useState(start.doc);
  const encoded = React.useMemo(() => encodeCanvas(cd), [cd]);
  const [selected, setSelected] = React.useState<Selected>(null);
  const [issues, setIssues] = React.useState<Issue[]>([]);
  const [running, setRunning] = React.useState(false);
  const [result, setResult] = React.useState<{ id: number; run: CanvasRun; fp: string; cd: CanvasDesign; mode: string } | null>(null);
  const runs = React.useRef(0);
  const [hints, setHints] = React.useState(0);
  const [passed, setPassed] = React.useState<Set<string>>(() => new Set());
  const locks = React.useMemo(() => (challenge ? canvasLocks(challenge) : null), [challenge]);
  const make = React.useMemo(() => (challenge ? (preset: Preset, d: CanvasDesign) => makeChallengeNode(preset, d, challenge) : undefined), [challenge]);
  const [error, setError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const token = React.useRef(0);
  const [panel, setPanel] = React.useState<"challenge" | "save" | "cost" | "more" | null>(null);
  const [brief, setBrief] = React.useState(true);
  const [showResult, setShowResult] = React.useState(true);
  const clearIssues = React.useCallback(() => setIssues([]), []);

  const stale = !!result && result.fp !== fingerprint(cd, mode);
  const stats = result && !stale ? result.run.summary.blocks : undefined;
  const bottleneck = result && !stale ? bottleneckOf(result.cd, result.run.summary) : null;

  // Keep the canvas in this browser, a moment after each change. Not a
  // challenge's design, nor someone else's from a link until it is saved:
  // those must not replace the learner's own canvas.
  const fromLink = React.useRef(start.fromLink);
  const kept = React.useRef({ cd, doc });
  const pending = React.useRef<(() => void) | null>(null);
  const flush = React.useCallback(() => {
    pending.current?.();
    pending.current = null;
  }, []);
  React.useEffect(() => {
    pending.current = null; // an edit undone before it was kept
    if (challenge || fromLink.current || (cd === kept.current.cd && doc === kept.current.doc)) return;
    pending.current = () => {
      kept.current = { cd, doc };
      keepLastCanvas(account, encoded, doc);
      dropLinkHash();
    };
    const t = window.setTimeout(flush, 400);
    return () => window.clearTimeout(t);
  }, [cd, doc, encoded, challenge, account, flush]);
  React.useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  /** The design came from, or is now in, the account: it is the learner's own. */
  const adopt = (next: CanvasDoc) => {
    if (next.saved) fromLink.current = false;
    setDoc(next);
  };

  /** Before leaving for the login or sign-up page: the design must be there on the way back, even one from a link. */
  const keepNow = () => keepLastCanvas(account, encoded, doc);

  const openSaved = (design: CanvasDesign, saved: SavedDesign) => {
    token.current++;
    cancelRuns();
    setRunning(false);
    setError(null);
    const next = laidOut(design);
    // A fresh history: undoing into the previous design would let "Save changes" write it over this one.
    history.start(next);
    adopt({ saved, base: encodeCanvas(next) });
    setResult(null);
    setPanel(null);
    setSelected(null);
    setIssues([]);
  };

  /** Starter design and Clear begin a new design, so a save can't write over the one that was open. */
  const startNew = (next: CanvasDesign) => {
    reset(next);
    setDoc({ saved: null, base: encodeCanvas(next) });
  };

  const reset = (next: CanvasDesign) => {
    history.reset(next);
    setSelected(null);
    setIssues([]);
  };

  /** Play one of the guided builder's challenges here, or go back to building freely with the current design. */
  const choose = (id: string) => {
    setPanel(null);
    if (id === mode) return;
    flush();
    token.current++;
    cancelRuns();
    setRunning(false);
    setMode(id);
    setResult(null);
    setError(null);
    setHints(0);
    setBrief(true);
    const ch = anyChallengeById(id);
    if (ch) {
      history.start(startOf(ch));
      setSelected(null);
      setIssues([]);
    } else {
      // Back in the sandbox with the challenge's design: a new one, kept once it is changed.
      const next = { saved: null, base: "" };
      kept.current = { cd, doc: next };
      setDoc(next);
    }
  };

  const openStarter = (s: Starter) => {
    choose(SANDBOX);
    startNew(s === "chatbot" ? chatbotStarter() : s === "photos" ? photoStarter() : starterCanvas());
  };

  // A link to one of the canvas's own challenges: ?mode=canvas&challenge=<id>.
  React.useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get("challenge");
    if (id === null) return;
    if (!start.fromLink && anyChallengeById(id)) choose(id);
    url.searchParams.delete("challenge");
    window.history.replaceState(window.history.state, "", url.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async () => {
    const found = [...(challenge ? missingForChallenge(cd, challenge).map((message) => ({ message })) : []), ...validateCanvas(cd)];
    setIssues(found);
    if (found.length) return;
    const my = ++token.current;
    cancelRuns();
    setRunning(true);
    setError(null);
    try {
      const r = await runCanvas(cd, challenge ? CHALLENGE_SEEDS : SEEDS);
      if (my !== token.current) return;
      setResult({ id: ++runs.current, run: r, fp: fingerprint(cd, mode), cd, mode });
      setShowResult(true);
      if (challenge && checkCanvasGoals(r.summary, cd, challenge.goals).passed) setPassed((p) => new Set(p).add(challenge.id));
    } catch (e) {
      if (my === token.current) setError(e instanceof Error ? e.message : "The simulation failed.");
    } finally {
      if (my === token.current) setRunning(false);
    }
  };

  // Stop a run on leaving the canvas: both builders share one simulator worker.
  React.useEffect(() => {
    if (!active) return;
    return () => {
      token.current++;
      cancelRuns();
      setRunning(false);
    };
  }, [active]);

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}${window.location.search}#c=${encodeCanvas(cd)}`;
    window.history.replaceState(window.history.state, "", url);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  // Leaving works like every visualizer's Back button; see lib/navigation.
  const back = () => {
    if (canGoBack()) navigate(-1);
    else navigate(directoryFor("playground", visualizations), { replace: true });
  };

  const machines = machineCount(cd.design);
  const cost = React.useMemo(() => designCost(cd.design, cd.roles, stats), [cd.design, cd.roles, stats]);
  const costs = React.useMemo(() => costLabels(cost, cd.design), [cost, cd.design]);
  const [ownBudget, setOwnBudget] = useBudget(account);
  // A challenge's budget is for the price before usage, which is known before a run; the learner's own is for everything shown.
  const goals: CanvasGoals | undefined = challenge?.goals;
  const runBudget = goals?.maxRunCost;
  const budget = goals ? (runBudget ?? goals.maxMonthly ?? null) : ownBudget;
  const spent = goals && runBudget === undefined ? cost.fixed : cost.total;
  const over = budget !== null && spent > budget;
  const number = challenge ? ALL_CHALLENGES.findIndex((c) => c.id === challenge.id) + 1 : 0;
  const unsaved = encoded !== doc.base && !!cd.design.nodes.length;
  const saveLabel = doc.saved ? (unsaved ? "Unsaved changes" : "Saved") : "Save";
  const menuItem = "flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium text-foreground hover:bg-ink/[0.06]";
  const summary = result?.run.summary;
  const shown = result ? anyChallengeById(result.mode) : undefined;
  const verdict = result && shown ? checkCanvasGoals(result.run.summary, result.cd, shown.goals).passed : null;
  const round = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-ink/5 hover:text-foreground";
  return (
    <div className="flex h-full flex-col">
      <header className="relative z-30 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-border bg-card px-2 py-1.5 sm:px-3">
        <button type="button" onClick={back} aria-label="Back" title="Back" className={round}>
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="mr-1 text-base font-semibold max-xl:sr-only">System Design Playground</h1>
        <Popover
          title="Pick a challenge, or build freely"
          open={panel === "challenge"}
          onOpen={(o) => setPanel(o ? "challenge" : null)}
          boxClass="max-sm:flex-1"
          buttonClass="max-sm:w-full max-sm:justify-between"
          label={<span className="truncate">{challenge ? `${number}. ${challenge.title}` : "Free sandbox"}</span>}
        >
          <ChallengePicker mode={mode} onChoose={choose} onStarter={openStarter} passed={passed} />
        </Popover>
        {/* On a phone the bar is two rows: what is open, then its cost and Run. The rest is behind one button. */}
        <Popover title="More actions" align="right" bare open={panel === "more"} onOpen={(o) => setPanel(o ? "more" : null)} boxClass="sm:hidden" buttonClass="min-h-11 min-w-11 justify-center" label={<><MoreHorizontal className="h-5 w-5" aria-hidden="true" /><span className="sr-only">More actions</span></>}>
          <div className="space-y-1">
            {challenge && (
              <button type="button" className={menuItem} onClick={() => { setBrief(!brief); setPanel(null); }}>
                {brief ? "Hide brief" : "Show brief"}
              </button>
            )}
            <button type="button" className={menuItem} onClick={onGuided}>
              Guided builder
            </button>
            {!challenge && (
              <button type="button" className={menuItem} onClick={() => setPanel("save")}>
                <Save className="h-4 w-4" aria-hidden="true" /> {saveLabel}
              </button>
            )}
            <button type="button" className={menuItem} onClick={share}>
              <Copy className="h-4 w-4" aria-hidden="true" /> {copied ? "Link copied" : "Copy link"}
            </button>
            <p className="px-3 pt-1 text-sm text-muted-foreground">
              {machines} {machines === 1 ? "machine" : "machines"}
            </p>
          </div>
        </Popover>
        <span className="basis-full sm:hidden" />
        {challenge && (
          <button type="button" className={cn(toolBtn, "min-h-10 max-sm:hidden")} aria-expanded={brief} onClick={() => setBrief(!brief)}>
            {brief ? "Hide brief" : "Show brief"}
          </button>
        )}
        <button type="button" className={cn(toolBtn, "min-h-10 max-sm:hidden")} onClick={onGuided}>
          Guided builder
        </button>
        <span className="ml-auto whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground max-md:sr-only">
          {machines} {machines === 1 ? "machine" : "machines"}
        </span>
        <Popover
          title="Monthly cost"
          align="right"
          open={panel === "cost"}
          onOpen={(o) => setPanel(o ? "cost" : null)}
          boxClass="max-sm:flex-1"
          buttonClass="max-sm:min-h-11 max-sm:w-full max-sm:justify-center"
          label={
            <span className="whitespace-nowrap" style={over ? { color: C.redText } : undefined}>
              <span className="font-semibold tabular-nums">{usd(cost.total)}</span>
              <span className="max-sm:sr-only"> a month</span>
              <span aria-hidden="true" className="sm:hidden">/mo</span>
              {over && <span className="font-semibold"> · over budget</span>}
            </span>
          }
        >
          <CostPanel cost={cost} budget={budget} ai={hasLlm(cd.design)} files={hasFiles(cd.design)} withUsage={runBudget !== undefined} spent={spent} onBudget={challenge ? undefined : setOwnBudget} />
        </Popover>
        {!challenge && (
          <Popover
            title="Save, and your designs"
            align="right"
            open={panel === "save"}
            onOpen={(o) => setPanel(o ? "save" : null)}
            buttonClass="max-sm:hidden"
            label={
              <>
                <Save className="h-4 w-4" aria-hidden="true" /> {saveLabel}
              </>
            }
          >
            <SavedDesigns account={account} c={encoded} empty={!cd.design.nodes.length} doc={doc} onDoc={adopt} onOpen={openSaved} onLogin={keepNow} />
          </Popover>
        )}
        <button type="button" onClick={share} className={cn(toolBtn, "min-h-10 max-sm:hidden")}>
          <Copy className="h-4 w-4" aria-hidden="true" /> <span className={copied ? undefined : "max-sm:sr-only"}>{copied ? "Link copied" : "Copy link"}</span>
        </button>
        <ThemeToggle className="max-sm:hidden" />
        <button type="button" onClick={run} disabled={running} title={`Send ${RUN_MS / 1000} seconds of traffic through the design`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 max-sm:flex-1 text-sm font-semibold text-primary-foreground transition-opacity disabled:opacity-60">
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {running ? "Running…" : <span>Run<span className="max-sm:sr-only"> traffic</span></span>}
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {challenge && brief && (
          <aside aria-label="Challenge" className="max-h-[35%] shrink-0 overflow-y-auto border-b border-border p-3 lg:max-h-none lg:w-80 lg:border-b-0 lg:border-r">
            <ChallengeCard challenge={challenge} machines={machines} cost={cost.fixed} hints={hints} onHint={() => setHints((h) => h + 1)} onLoadSolution={() => reset(solutionOf(challenge))} />
          </aside>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <CanvasEditor
              layout="full"
              history={history}
              locks={locks}
              make={make}
              selected={selected}
              onSelect={setSelected}
              stats={stats}
              bottleneck={bottleneck}
              costs={costs}
              issues={issues}
              onEdited={clearIssues}
              running={running}
              active={active}
              toolbar={
                challenge ? (
                  <button type="button" className={toolBtn} title="Reset challenge" onClick={() => reset(startOf(challenge))}>
                    <RotateCcw className="h-4 w-4" /> <span className="max-sm:sr-only">Reset challenge</span>
                  </button>
                ) : (
                  <>
                    <button type="button" className={toolBtn} title="Starter design" onClick={() => startNew(starterCanvas())}>
                      <RotateCcw className="h-4 w-4" /> <span className="max-sm:sr-only">Starter design</span>
                    </button>
                    <button type="button" className={toolBtn} title="Clear" onClick={() => startNew(emptyCanvas())} disabled={!cd.design.nodes.length}>
                      <Eraser className="h-4 w-4" /> <span className="max-sm:sr-only">Clear</span>
                    </button>
                  </>
                )
              }
            />
            {(issues.length > 0 || error) && (
              <div className="absolute left-1/2 top-3 z-20 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-xl bg-popover shadow-xl sm:max-w-lg">
                <IssueList issues={issues} onSelect={setSelected} />
                {error && (
                  <p role="alert" className="px-3 py-2 text-sm" style={{ color: C.redText }}>
                    {error}
                  </p>
                )}
              </div>
            )}
          </div>

          {result && summary && (
            <section aria-label="Results" className={cn("flex shrink-0 flex-col border-t border-border bg-card", showResult && "h-[45%]")}>
              <div className="flex items-center gap-x-4 gap-y-0.5 px-3 py-1 sm:px-4">
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
                  <h2 className="text-base font-semibold text-foreground">Results</h2>
                  {verdict !== null && (
                    <span className="font-semibold" style={{ color: verdict ? C.green : C.redText }}>
                      {verdict ? "Challenge passed" : "Not yet"}
                    </span>
                  )}
                  <span>
                    <span className="font-semibold text-foreground">{pct(summary.errorRate)}</span> failed
                  </span>
                  {summary.throttledRate > 0 && (
                    <span>
                      <span className="font-semibold text-foreground">{pct(summary.throttledRate)}</span> throttled on purpose
                    </span>
                  )}
                  {summary.partialRate > 0 && (
                    <span>
                      <span className="font-semibold text-foreground">{pct(summary.partialRate)}</span> with a part left out
                    </span>
                  )}
                  {hasLlm(result.cd.design) && summary.mean > 0 && (
                    <span>
                      average full answer: <span className="font-semibold text-foreground">{msLabel(summary.mean)}</span>
                    </span>
                  )}
                  <span>
                    slowest 1%: <span className="font-semibold text-foreground">{summary.p99 > 0 ? msLabel(summary.p99) : "–"}</span>
                  </span>
                  {stale && <span>Design changed since this run</span>}
                </div>
                <button type="button" aria-expanded={showResult} aria-label={showResult ? "Shrink results" : "Expand results"} title={showResult ? "Shrink results" : "Expand results"} onClick={() => setShowResult(!showResult)} className={round}>
                  <ChevronDown className={cn("h-5 w-5 transition-transform", !showResult && "rotate-180")} />
                </button>
                <button type="button" aria-label="Close results" title="Close results" onClick={() => setResult(null)} className={cn(round, "-ml-4")}>
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div key={result.id} className={cn("min-h-0 flex-1 overflow-y-auto border-t border-border", !showResult && "hidden")}>
                <div className="mx-auto max-w-6xl space-y-4 p-3 sm:p-4">
                  <CanvasResult cd={result.cd} run={result.run} challenge={shown} stale={stale} />
                  {!challenge && encoded !== doc.base && (
                    <SaveCard title="Want to keep this design?" text="It's only in this browser right now. Create a free account to save it by name and open it on any device." onLeave={keepNow} />
                  )}
                  <TutorReview payload={(q) => canvasReviewPayload(result.cd, result.run.summary, shown, hints, q)} stale={stale} />
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * `active` is false while the guided builder is showing: the canvas stays
 * mounted, to keep the design, but hidden.
 */
export default function PlaygroundCanvas({ active, onGuided }: { active: boolean; onGuided: () => void }) {
  const account = useAccountId();
  const screen = React.useRef<HTMLDivElement>(null);
  const covering = active && account !== undefined;

  // The page behind can't be seen, so it must not scroll or take the keyboard either.
  React.useEffect(() => {
    if (!covering) return;
    const page = document.getElementById("root");
    const overflow = document.documentElement.style.overflow;
    page?.setAttribute("inert", "");
    document.documentElement.style.overflow = "hidden";
    screen.current?.focus({ preventScroll: true });
    return () => {
      page?.removeAttribute("inert");
      document.documentElement.style.overflow = overflow;
    };
  }, [covering]);

  // Until auth has loaded, nobody knows whose last canvas to open.
  if (account === undefined) return <p className="p-8 text-center text-sm text-muted-foreground">Loading the canvas…</p>;
  return createPortal(
    <div ref={screen} tabIndex={-1} className={cn("fixed inset-0 z-50 h-dvh bg-background text-foreground outline-none", !active && "hidden")}>
      <ReactFlowProvider key={account ?? "guest"}>
        <Canvas active={active} account={account} onGuided={onGuided} />
      </ReactFlowProvider>
    </div>,
    document.body,
  );
}
