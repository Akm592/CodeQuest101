// System Design Playground: the free canvas. The learner drags blocks from a
// palette, connects them, tunes each one, and runs the design through the same
// request simulator as the guided builder. The engine Design is the single
// source of truth: React Flow only draws it, and every edit goes through the
// pure functions in lib/sysdesign/canvas/model.ts, so undo, share links and
// runs all see the same object.

import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type FinalConnectionState,
  type NodeChange,
} from "@xyflow/react";
import { AlertTriangle, Copy, Database, Eraser, Inbox, LayoutGrid, Loader2, Network, Play, Redo2, RotateCcw, Server, Undo2, Users, X, Zap, type LucideIcon } from "lucide-react";
import * as React from "react";
import "@xyflow/react/dist/style.css";

import { cancelRuns } from "../../../../lib/sysdesign/engine/background";
import { push, redo, startHistory, undo, type History } from "../../../../lib/sysdesign/canvas/history";
import {
  autoLayout,
  connect,
  connectionProblem,
  disconnect,
  emptyCanvas,
  freeSpot,
  linksOf,
  machineCount,
  makeNode,
  PRESETS,
  presetInfo,
  removeNode,
  starterCanvas,
  unreachable,
  validateCanvas,
  type CanvasDesign,
  type Issue,
  type Preset,
} from "../../../../lib/sysdesign/canvas/model";
import { bottleneckOf, canvasLocks, challengeCanvas, CHALLENGE_SEEDS, checkCanvasGoals, enforceCanvasLocks, makeChallengeNode, missingForChallenge } from "../../../../lib/sysdesign/canvas/challenge";
import { canvasReviewPayload } from "../../../../lib/sysdesign/canvas/review";
import { runCanvas, type CanvasRun } from "../../../../lib/sysdesign/canvas/run";
import { challengeById } from "../../../../lib/sysdesign/playground/challenges";
import { decodeCanvas, encodeCanvas, MAX_BLOCKS } from "../../../../lib/sysdesign/canvas/share";
import { RUN_MS } from "../../../../lib/sysdesign/playground/config";
import { useTheme } from "../../../../lib/theme";
import { C } from "../../../ml/colors";
import { Surface } from "../../../ui/surface";
import { BLOCK_H, BLOCK_W, BlockNode, type BlockFlowNode } from "./BlockNode";
import { TutorReview } from "../TutorReview";
import { CanvasResult } from "./CanvasResult";
import { msLabel } from "./labels";
import { ChallengeCard, ChallengePicker, SANDBOX } from "./ChallengeBar";
import { SettingsPanel } from "./SettingsPanel";

const DND_TYPE = "application/x-codequest-block";
const SEEDS = [1];
/** Never zoom in past 100% when fitting, or a small design fills the canvas with giant blocks. */
const FIT_VIEW = { padding: 0.15, maxZoom: 1, duration: 300 };
const nodeTypes = { block: BlockNode };
const DELETE_KEYS = ["Backspace", "Delete"];

const PALETTE_ICON: Record<Preset, LucideIcon> = { users: Users, loadBalancer: Network, appServer: Server, database: Database, cache: Zap, queue: Inbox };
const PALETTE_TONE: Record<Preset, string> = { users: C.sky, loadBalancer: C.teal, appServer: C.violet, database: C.violet, cache: C.amber, queue: C.green };

/** Edge colours as hex: React Flow builds marker ids from the colour string, so `var(...)` won't do (see AGENTS.md). */
const EDGE = {
  dark: { line: "#64748b", selected: "#5eead4", label: "#cbd5e1", labelBg: "#0f172a" },
  light: { line: "#94a3b8", selected: "#0d9488", label: "#334155", labelBg: "#ffffff" },
};

type Selected = { type: "node" | "link"; id: string } | null;

type Action = { type: "apply"; next: CanvasDesign; key?: string } | { type: "undo" } | { type: "redo" } | { type: "reset"; next: CanvasDesign } | { type: "start"; next: CanvasDesign };

/** Consecutive edits with the same key (one slider drag, one block drag) fold into one undo step. */
function reducer(state: { h: History<CanvasDesign>; lastKey?: string }, a: Action) {
  switch (a.type) {
    case "apply":
      return { h: push(state.h, a.next, !!a.key && a.key === state.lastKey), lastKey: a.key };
    case "undo":
      return { h: undo(state.h) };
    case "redo":
      return { h: redo(state.h) };
    case "reset":
      return { h: push(state.h, a.next) };
    // A new challenge starts a new history, so undo can't step back into a design that breaks its rules.
    case "start":
      return { h: startHistory(a.next) };
  }
}

function initial(): CanvasDesign {
  if (typeof window !== "undefined") {
    const m = window.location.hash.match(/^#c=(.+)$/);
    const shared = m ? decodeCanvas(m[1]) : null;
    if (shared) return { ...shared, positions: { ...autoLayout(shared.design), ...shared.positions } };
  }
  return starterCanvas();
}

const fingerprint = (cd: CanvasDesign, mode: string) => JSON.stringify([cd.design, cd.faults, mode]);

function Canvas({ active }: { active: boolean }) {
  const theme = useTheme();
  const flow = useReactFlow();
  const [state, dispatch] = React.useReducer(reducer, undefined, () => ({ h: startHistory(initial()) }));
  const cd = state.h.present;
  const [selected, setSelected] = React.useState<Selected>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [issues, setIssues] = React.useState<Issue[]>([]);
  const [running, setRunning] = React.useState(false);
  const [result, setResult] = React.useState<{ id: number; run: CanvasRun; fp: string; cd: CanvasDesign; mode: string } | null>(null);
  const runs = React.useRef(0);
  // Sandbox, or the id of the guided builder's challenge being played here.
  const [mode, setMode] = React.useState<string>(SANDBOX);
  const [hints, setHints] = React.useState(0);
  const [passed, setPassed] = React.useState<Set<string>>(() => new Set());
  const challenge = challengeById(mode);
  const locks = React.useMemo(() => (challenge ? canvasLocks(challenge) : null), [challenge]);
  // apply() is stable for React Flow's handlers, so it reads the challenge through a ref.
  const challengeRef = React.useRef(challenge);
  challengeRef.current = challenge;
  const [error, setError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const token = React.useRef(0);
  /** Counts drag sessions, so every move in one drag folds into one undo step and the next drag gets its own. */
  const dragSession = React.useRef(0);

  const apply = React.useCallback((next: CanvasDesign, key?: string) => {
    const ch = challengeRef.current;
    dispatch({ type: "apply", next: ch ? enforceCanvasLocks(next, ch) : next, key });
    setIssues([]);
  }, []);

  const links = React.useMemo(() => linksOf(cd.design), [cd.design]);
  const idle = React.useMemo(() => new Set(unreachable(cd.design)), [cd.design]);
  const stale = !!result && result.fp !== fingerprint(cd, mode);
  const stats = result && !stale ? result.run.summary.blocks : undefined;
  const bottleneck = result && !stale ? bottleneckOf(result.cd, result.run.summary) : null;
  const issueByNode = React.useMemo(() => new Map(issues.filter((i) => i.node).map((i) => [i.node!, i.message])), [issues]);

  // Drop the selection if what it pointed at is gone (deleted, or undone away).
  React.useEffect(() => {
    if (selected?.type === "node" && !cd.design.nodes.some((n) => n.id === selected.id)) setSelected(null);
    if (selected?.type === "link" && !links.some((l) => l.id === selected.id)) setSelected(null);
  }, [cd.design.nodes, links, selected]);

  const nodes: BlockFlowNode[] = cd.design.nodes.map((n) => ({
    id: n.id,
    type: "block",
    position: cd.positions[n.id] ?? { x: 0, y: 0 },
    width: BLOCK_W,
    height: BLOCK_H,
    selected: selected?.type === "node" && selected.id === n.id,
    deletable: !locks?.undeletable.has(n.id),
    data: { node: n, stats: stats?.[n.id], fault: cd.faults[n.id], issue: issueByNode.get(n.id), idle: idle.has(n.id), bottleneck: bottleneck === n.id, locked: !!locks?.undeletable.has(n.id) },
  }));

  const colors = EDGE[theme];
  const edges: Edge[] = links.map((l) => {
    const isSel = selected?.type === "link" && selected.id === l.id;
    const color = isSel ? colors.selected : colors.line;
    const bits = [l.spec?.on === "read" ? "reads" : l.spec?.on === "write" ? "writes" : "", l.spec?.timeoutMs !== undefined ? `≤ ${msLabel(l.spec.timeoutMs)}` : "", l.spec?.retry ? `${l.spec.retry.max}× retry` : ""].filter(Boolean);
    return {
      id: l.id,
      source: l.source,
      target: l.target,
      type: "smoothstep",
      selected: isSel,
      animated: running,
      label: bits.join(" · ") || undefined,
      labelStyle: { fill: colors.label, fontSize: 11 },
      labelBgStyle: { fill: colors.labelBg, fillOpacity: 0.9 },
      labelBgPadding: [4, 2] as [number, number],
      style: { stroke: color, strokeWidth: isSel ? 2.5 : 1.5 },
      markerEnd: { type: MarkerType.ArrowClosed, color },
    };
  });

  // --- React Flow events ------------------------------------------------------

  const onNodesChange = (changes: NodeChange<BlockFlowNode>[]) => {
    let positions = cd.positions;
    let moved = false;
    for (const c of changes) {
      if (c.type === "position" && c.position) {
        positions = { ...positions, [c.id]: c.position };
        moved = true;
      }
      if (c.type === "select" && c.selected) setSelected({ type: "node", id: c.id });
    }
    if (moved) apply({ ...cd, positions }, `drag-${dragSession.current}`);
  };

  const onEdgesChange = (changes: EdgeChange[]) => {
    for (const c of changes) if (c.type === "select" && c.selected) setSelected({ type: "link", id: c.id });
  };

  const onDelete = ({ nodes: ns, edges: es }: { nodes: { id: string }[]; edges: { id: string }[] }) => {
    let next = cd;
    // Remove links first, highest index first, so the indexes of the rest stay right.
    const doomed = links.filter((l) => es.some((e) => e.id === l.id)).sort((a, b) => b.index - a.index);
    for (const l of doomed) next = { ...next, design: disconnect(next.design, l) };
    const kept = ns.filter((n) => locks?.undeletable.has(n.id));
    for (const n of ns) if (!locks?.undeletable.has(n.id)) next = removeNode(next, n.id);
    if (kept.length) setNotice(`${kept.map((n) => cd.design.nodes.find((x) => x.id === n.id)?.label ?? n.id).join(" and ")} ${kept.length === 1 ? "is" : "are"} part of this challenge and can't be deleted.`);
    if (next !== cd) apply(next);
    setSelected(null);
  };

  const onConnect = (c: Connection) => {
    const problem = connectionProblem(cd.design, c.source, c.target);
    if (problem) return setNotice(problem);
    setNotice(null);
    apply({ ...cd, design: connect(cd.design, c.source, c.target) });
  };

  const isValidConnection = (c: Connection | Edge) => !connectionProblem(cd.design, c.source, c.target);

  const onConnectEnd = (_: MouseEvent | TouchEvent, s: FinalConnectionState) => {
    if (s.fromNode && s.toNode && !s.isValid) setNotice(connectionProblem(cd.design, s.fromNode.id, s.toNode.id));
  };

  // --- Adding blocks ----------------------------------------------------------

  const add = (preset: Preset, at?: { x: number; y: number }) => {
    if (cd.design.nodes.length >= MAX_BLOCKS) return setNotice(`A design can have up to ${MAX_BLOCKS} blocks.`);
    if (locks?.noAdd.has(preset)) return setNotice(`This challenge doesn't allow another ${presetInfo(preset).label.toLowerCase()}.`);
    const made = challenge ? makeChallengeNode(preset, cd, challenge) : { node: makeNode(preset, cd.design), role: undefined };
    const node = made.node;
    const position = at ?? freeSpot(cd.positions);
    const roles = made.role ? { ...cd.roles, [node.id]: made.role } : cd.roles;
    apply({ ...cd, design: { nodes: [...cd.design.nodes, node] }, positions: { ...cd.positions, [node.id]: position }, ...(roles ? { roles } : {}) });
    setSelected({ type: "node", id: node.id });
    setNotice(null);
  };

  const onDrop = (e: React.DragEvent) => {
    const preset = e.dataTransfer.getData(DND_TYPE) as Preset;
    if (!PRESETS.some((p) => p.preset === preset)) return;
    e.preventDefault();
    const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    add(preset, { x: p.x - BLOCK_W / 2, y: p.y - BLOCK_H / 2 });
  };

  // --- Toolbar ----------------------------------------------------------------

  const reset = (next: CanvasDesign) => {
    dispatch({ type: "reset", next });
    setSelected(null);
    setIssues([]);
    setNotice(null);
    window.setTimeout(() => flow.fitView(FIT_VIEW), 0);
  };

  const tidy = () => {
    apply({ ...cd, positions: autoLayout(cd.design) });
    window.setTimeout(() => flow.fitView(FIT_VIEW), 0);
  };

  /** Play one of the guided builder's challenges here, or go back to building freely with the current design. */
  const choose = (id: string) => {
    if (id === mode) return;
    token.current++;
    cancelRuns();
    setRunning(false);
    setMode(id);
    setResult(null);
    setError(null);
    setHints(0);
    const ch = challengeById(id);
    if (ch) {
      dispatch({ type: "start", next: challengeCanvas(ch.start) });
      setSelected(null);
      setIssues([]);
      setNotice(null);
      window.setTimeout(() => flow.fitView(FIT_VIEW), 0);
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

  // Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z (or Ctrl+Y), except while typing in a field.
  React.useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z") {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? "redo" : "undo" });
      } else if (k === "y") {
        e.preventDefault();
        dispatch({ type: "redo" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  const toolBtn = "glass-pill glass-hover inline-flex min-h-9 items-center gap-1.5 px-3 text-sm text-foreground disabled:opacity-50";

  return (
    <div className="space-y-4">
      <ChallengePicker mode={mode} onChoose={choose} passed={passed} />
      {challenge && <ChallengeCard challenge={challenge} machines={machineCount(cd.design)} hints={hints} onHint={() => setHints((h) => h + 1)} onLoadSolution={() => reset(challengeCanvas(challenge.solution))} />}

      <div className="grid gap-3 lg:grid-cols-[11rem_minmax(0,1fr)]">
        {/* Palette */}
        <Surface variant="card" radius="2xl" className="space-y-2 p-3">
          <p className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Blocks</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1" aria-label="Blocks you can add">
            {PRESETS.map((p) => {
              const Icon = PALETTE_ICON[p.preset];
              const blocked = !!locks?.noAdd.has(p.preset);
              return (
                <button
                  key={p.preset}
                  type="button"
                  disabled={blocked}
                  title={blocked ? "Not in this challenge" : undefined}
                  draggable={!blocked}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DND_TYPE, p.preset);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={() => add(p.preset)}
                  className="glass-hover flex min-h-10 cursor-grab items-center gap-2 rounded-xl border border-ink/[0.08] px-2.5 py-2 text-left text-sm text-foreground active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={`Add ${p.label}`}
                >
                  <Icon className="h-4 w-4 shrink-0" style={{ color: PALETTE_TONE[p.preset] }} aria-hidden />
                  {p.label}
                </button>
              );
            })}
          </div>
        </Surface>

        {/* Canvas */}
        <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col overflow-hidden p-0">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-ink/[0.08] p-2">
            <button type="button" className={toolBtn} onClick={() => dispatch({ type: "undo" })} disabled={!state.h.past.length} aria-label="Undo">
              <Undo2 className="h-4 w-4" />
            </button>
            <button type="button" className={toolBtn} onClick={() => dispatch({ type: "redo" })} disabled={!state.h.future.length} aria-label="Redo">
              <Redo2 className="h-4 w-4" />
            </button>
            <button type="button" className={toolBtn} onClick={tidy} disabled={!cd.design.nodes.length}>
              <LayoutGrid className="h-4 w-4" /> Tidy up
            </button>
            {challenge ? (
              <button type="button" className={toolBtn} onClick={() => reset(challengeCanvas(challenge.start))}>
                <RotateCcw className="h-4 w-4" /> Reset challenge
              </button>
            ) : (
              <>
                <button type="button" className={toolBtn} onClick={() => reset(starterCanvas())}>
                  <RotateCcw className="h-4 w-4" /> Starter design
                </button>
                <button type="button" className={toolBtn} onClick={() => reset(emptyCanvas())} disabled={!cd.design.nodes.length}>
                  <Eraser className="h-4 w-4" /> Clear
                </button>
              </>
            )}
            <span className="ml-auto pr-1 font-mono text-xs tabular-nums text-muted-foreground">
              {machineCount(cd.design)} {machineCount(cd.design) === 1 ? "machine" : "machines"}
            </span>
          </div>
          <div className="relative">
          <div className="relative h-[420px] sm:h-[560px]" onDragOver={(e) => e.preventDefault()} onDrop={onDrop} aria-label="Design canvas">
            <ReactFlow<BlockFlowNode>
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onDelete={onDelete}
              onConnect={onConnect}
              onConnectEnd={onConnectEnd}
              isValidConnection={isValidConnection}
              onPaneClick={() => setSelected(null)}
              onNodeDragStart={() => dragSession.current++}
              deleteKeyCode={active ? DELETE_KEYS : null}
              snapToGrid
              snapGrid={[20, 20]}
              fitView
              fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
              minZoom={0.25}
              maxZoom={1.75}
              colorMode={theme}
              proOptions={{ hideAttribution: true }}
            >
              <Background gap={20} />
              <Controls showInteractive={false} />
            </ReactFlow>
            {!cd.design.nodes.length && (
              <p className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">Drag blocks here, or click one in the list, to start a design.</p>
            )}
          </div>
          {/* Settings float over the canvas on wide screens, and sit under it on phones, only while something is selected. */}
          {selected && (
            <div className="space-y-3 border-t border-ink/[0.08] p-4 lg:absolute lg:inset-y-3 lg:right-3 lg:w-80 lg:overflow-y-auto lg:rounded-2xl lg:border lg:glass-strong">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{selected.type === "node" ? "Block settings" : "Connection settings"}</p>
                <button type="button" onClick={() => setSelected(null)} aria-label="Close settings" className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:bg-ink/5 hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <SettingsPanel cd={cd} selected={selected} links={links} apply={apply} locks={locks} />
            </div>
          )}
          </div>
          {!selected && (
            <p className="border-t border-ink/[0.08] px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              Select a block to change it or connect it to another, or drag from a block's right dot to another block's left dot. Delete removes what's selected; Ctrl+Z undoes.
            </p>
          )}
          {notice && (
            <p role="status" className="border-t border-ink/[0.08] px-3 py-2 text-sm" style={{ color: C.redText }}>
              {notice}
            </p>
          )}
        </Surface>

      </div>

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

      {issues.length > 0 && (
        <div role="alert" className="space-y-1 rounded-xl border px-3 py-2 text-sm" style={{ borderColor: C.red }}>
          <p className="font-medium text-foreground">Fix these before running:</p>
          <ul className="list-disc space-y-0.5 pl-5" style={{ color: C.redText }}>
            {issues.map((i) => (
              <li key={i.message}>
                {i.node ? (
                  <button type="button" className="underline-offset-2 hover:underline" onClick={() => setSelected({ type: "node", id: i.node! })}>
                    {i.message}
                  </button>
                ) : (
                  i.message
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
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
      {result && <TutorReview key={result.id} payload={(q) => canvasReviewPayload(result.cd, result.run.summary, challengeById(result.mode), hints, q)} stale={stale} />}
    </div>
  );
}

/** `active` is false while the guided builder is showing: the canvas stays mounted, to keep the design, but hidden. */
export default function PlaygroundCanvas({ active }: { active: boolean }) {
  return (
    <ReactFlowProvider>
      <Canvas active={active} />
    </ReactFlowProvider>
  );
}
