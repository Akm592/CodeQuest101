// System Design Playground: the free canvas. The learner drags blocks from a
// palette, connects them, tunes each one, and runs the design through the same
// request simulator as the guided builder, freely or in one of the guided
// builder's challenges. The editor itself is CanvasEditor, shared with the
// Design Problems page.

import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { AlertTriangle, Copy, Eraser, Loader2, Play, RotateCcw } from "lucide-react";
import * as React from "react";

import { useAccountId } from "../../../../lib/progress/account";
import { cancelRuns } from "../../../../lib/sysdesign/engine/background";
import { autoLayout, emptyCanvas, machineCount, starterCanvas, unreachable, validateCanvas, type CanvasDesign, type Issue, type Preset } from "../../../../lib/sysdesign/canvas/model";
import { bottleneckOf, canvasLocks, challengeCanvas, CHALLENGE_SEEDS, checkCanvasGoals, enforceCanvasLocks, makeChallengeNode, missingForChallenge } from "../../../../lib/sysdesign/canvas/challenge";
import { canvasReviewPayload } from "../../../../lib/sysdesign/canvas/review";
import { runCanvas, type CanvasRun } from "../../../../lib/sysdesign/canvas/run";
import { challengeById } from "../../../../lib/sysdesign/playground/challenges";
import { keepLastCanvas, lastCanvas, type CanvasDoc, type SavedDesign } from "../../../../lib/sysdesign/canvas/saved";
import { decodeCanvas, encodeCanvas } from "../../../../lib/sysdesign/canvas/share";
import { RUN_MS } from "../../../../lib/sysdesign/playground/config";
import { C } from "../../../ml/colors";
import { SaveCard } from "../../../progress/SavePrompt";
import { Surface } from "../../../ui/surface";
import { TutorReview } from "../TutorReview";
import { CanvasEditor, IssueList } from "./CanvasEditor";
import { FIT_VIEW, toolBtn, useCanvasHistory, type Selected } from "./editorState";
import { CanvasResult } from "./CanvasResult";
import { SavedDesigns } from "./SavedDesigns";
import { ChallengeCard, ChallengePicker, SANDBOX } from "./ChallengeBar";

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

function Canvas({ active, account }: { active: boolean; account: string | null }) {
  const flow = useReactFlow();
  // Sandbox, or the id of the guided builder's challenge being played here.
  const [mode, setMode] = React.useState<string>(SANDBOX);
  const challenge = challengeById(mode);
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
  const clearIssues = React.useCallback(() => setIssues([]), []);

  const idle = React.useMemo(() => new Set(unreachable(cd.design)), [cd.design]);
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
    setSelected(null);
    setIssues([]);
    window.setTimeout(() => flow.fitView(FIT_VIEW), 0);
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
    window.setTimeout(() => flow.fitView(FIT_VIEW), 0);
  };

  /** Play one of the guided builder's challenges here, or go back to building freely with the current design. */
  const choose = (id: string) => {
    if (id === mode) return;
    flush();
    token.current++;
    cancelRuns();
    setRunning(false);
    setMode(id);
    setResult(null);
    setError(null);
    setHints(0);
    const ch = challengeById(id);
    if (ch) {
      history.start(challengeCanvas(ch.start));
      setSelected(null);
      setIssues([]);
      window.setTimeout(() => flow.fitView(FIT_VIEW), 0);
    } else {
      // Back in the sandbox with the challenge's design: a new one, kept once it is changed.
      const next = { saved: null, base: "" };
      kept.current = { cd, doc: next };
      setDoc(next);
    }
  };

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
    window.history.replaceState(null, "", url);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const machines = machineCount(cd.design);
  return (
    <div className="space-y-4">
      <ChallengePicker mode={mode} onChoose={choose} passed={passed} />
      {challenge && <ChallengeCard challenge={challenge} machines={machines} hints={hints} onHint={() => setHints((h) => h + 1)} onLoadSolution={() => reset(challengeCanvas(challenge.solution))} />}

      <CanvasEditor
        history={history}
        locks={locks}
        make={make}
        selected={selected}
        onSelect={setSelected}
        stats={stats}
        bottleneck={bottleneck}
        issues={issues}
        onEdited={clearIssues}
        running={running}
        active={active}
        status={`${machines} ${machines === 1 ? "machine" : "machines"}`}
        toolbar={
          challenge ? (
            <button type="button" className={toolBtn} onClick={() => reset(challengeCanvas(challenge.start))}>
              <RotateCcw className="h-4 w-4" /> Reset challenge
            </button>
          ) : (
            <>
              <button type="button" className={toolBtn} onClick={() => startNew(starterCanvas())}>
                <RotateCcw className="h-4 w-4" /> Starter design
              </button>
              <button type="button" className={toolBtn} onClick={() => startNew(emptyCanvas())} disabled={!cd.design.nodes.length}>
                <Eraser className="h-4 w-4" /> Clear
              </button>
            </>
          )
        }
      />

      {/* Run */}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={run} disabled={running} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity disabled:opacity-60">
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {running ? "Running…" : `Run ${RUN_MS / 1000} s of traffic`}
        </button>
        <button type="button" onClick={share} className={toolBtn}>
          <Copy className="h-4 w-4" /> {copied ? "Link copied" : "Copy link to this design"}
        </button>
        {idle.size > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <AlertTriangle className="h-3.5 w-3.5" style={{ color: C.amber }} aria-hidden />
            {idle.size === 1 ? "One block gets" : `${idle.size} blocks get`} no requests (dashed).
          </span>
        )}
      </div>

      {!challenge && <SavedDesigns account={account} c={encoded} empty={!cd.design.nodes.length} doc={doc} onDoc={adopt} onOpen={openSaved} onLogin={keepNow} />}

      <IssueList issues={issues} onSelect={setSelected} />
      {error && (
        <p role="alert" className="text-sm" style={{ color: C.redText }}>
          {error}
        </p>
      )}

      {result && (
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <CanvasResult cd={result.cd} run={result.run} challenge={challengeById(result.mode)} stale={stale} />
        </Surface>
      )}
      {result && !challenge && encoded !== doc.base && (
        <SaveCard title="Want to keep this design?" text="It's only in this browser right now. Create a free account to save it by name and open it on any device." onLeave={keepNow} />
      )}
      {result && <TutorReview key={result.id} payload={(q) => canvasReviewPayload(result.cd, result.run.summary, challengeById(result.mode), hints, q)} stale={stale} />}
    </div>
  );
}

/** `active` is false while the guided builder is showing: the canvas stays mounted, to keep the design, but hidden. */
export default function PlaygroundCanvas({ active }: { active: boolean }) {
  const account = useAccountId();
  // Until auth has loaded, nobody knows whose last canvas to open.
  if (account === undefined) return <p className="p-8 text-center text-sm text-muted-foreground">Loading the canvas…</p>;
  return (
    <ReactFlowProvider key={account ?? "guest"}>
      <Canvas active={active} account={account} />
    </ReactFlowProvider>
  );
}
