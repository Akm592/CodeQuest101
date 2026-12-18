// The canvas editor: palette, toolbar, the React Flow canvas and the settings
// panel. Shared by the Playground's canvas (sandbox and challenges) and the
// Design Problems page, which differ only in their rules (locks, how a new
// block starts) and what Run does. The engine Design stays the single source
// of truth: React Flow only draws it, and every edit goes through the pure
// functions in lib/sysdesign/canvas/model.ts.

import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type FinalConnectionState,
  type NodeChange,
} from "@xyflow/react";
import { Database, Inbox, LayoutGrid, Network, Redo2, Server, Undo2, Users, X, Zap, type LucideIcon } from "lucide-react";
import * as React from "react";
import "@xyflow/react/dist/style.css";

import type { CanvasLocks } from "../../../../lib/sysdesign/canvas/challenge";
import { autoLayout, connect, connectionProblem, disconnect, freeSpot, linksOf, makeNode, PRESETS, presetInfo, removeNode, unreachable, type CanvasDesign, type Issue, type Preset } from "../../../../lib/sysdesign/canvas/model";
import type { BlockStats } from "../../../../lib/sysdesign/canvas/run";
import { MAX_BLOCKS } from "../../../../lib/sysdesign/canvas/share";
import type { DesignNode } from "../../../../lib/sysdesign/engine/types";
import { useTheme } from "../../../../lib/theme";
import { C } from "../../../ml/colors";
import { Surface } from "../../../ui/surface";
import { BLOCK_H, BLOCK_W, BlockNode, type BlockFlowNode } from "./BlockNode";
import { msLabel } from "./labels";
import { SettingsPanel } from "./SettingsPanel";
import { FIT_VIEW, toolBtn, type CanvasHistory, type Selected } from "./editorState";

const DND_TYPE = "application/x-codequest-block";
const nodeTypes = { block: BlockNode };
const DELETE_KEYS = ["Backspace", "Delete"];

const PALETTE_ICON: Record<Preset, LucideIcon> = { users: Users, loadBalancer: Network, appServer: Server, database: Database, cache: Zap, queue: Inbox };
const PALETTE_TONE: Record<Preset, string> = { users: C.sky, loadBalancer: C.teal, appServer: C.violet, database: C.violet, cache: C.amber, queue: C.green };

/** Edge colours as hex: React Flow builds marker ids from the colour string, so `var(...)` won't do (see AGENTS.md). */
const EDGE = {
  dark: { line: "#64748b", selected: "#5eead4", label: "#cbd5e1", labelBg: "#0f172a" },
  light: { line: "#94a3b8", selected: "#0d9488", label: "#334155", labelBg: "#ffffff" },
};

// ---------------------------------------------------------------------------

export interface CanvasEditorProps {
  history: CanvasHistory;
  locks: CanvasLocks | null;
  /** A new block from the palette; problems and challenges give servers their own specs and a role. */
  make?: (preset: Preset, cd: CanvasDesign) => { node: DesignNode; role?: "app" | "db" };
  selected: Selected;
  onSelect: (s: Selected) => void;
  /** Measured per block in the last run, if it still matches the design. */
  stats?: Record<string, BlockStats>;
  bottleneck?: string | null;
  issues: Issue[];
  /** Clears the issue list after an edit. */
  onEdited: () => void;
  running: boolean;
  /** Keyboard shortcuts only while the editor is on screen. */
  active: boolean;
  /** Buttons after Undo, Redo and Tidy up. */
  toolbar?: React.ReactNode;
  /** Right end of the toolbar, e.g. the machine count. */
  status?: React.ReactNode;
  emptyText?: string;
}

export function CanvasEditor({ history, locks, make, selected, onSelect, stats, bottleneck, issues, onEdited, running, active, toolbar, status, emptyText }: CanvasEditorProps) {
  const theme = useTheme();
  const flow = useReactFlow();
  const { cd } = history;
  const [notice, setNotice] = React.useState<string | null>(null);
  /** Counts drag sessions, so every move in one drag folds into one undo step and the next drag gets its own. */
  const dragSession = React.useRef(0);
  const historyRef = React.useRef(history);
  historyRef.current = history;

  const apply = React.useCallback(
    (next: CanvasDesign, key?: string) => {
      historyRef.current.apply(next, key);
      onEdited();
    },
    [onEdited],
  );

  const links = React.useMemo(() => linksOf(cd.design), [cd.design]);
  const idle = React.useMemo(() => new Set(unreachable(cd.design)), [cd.design]);
  const issueByNode = React.useMemo(() => new Map(issues.filter((i) => i.node).map((i) => [i.node!, i.message])), [issues]);

  // Drop the selection if what it pointed at is gone (deleted, or undone away).
  React.useEffect(() => {
    if (selected?.type === "node" && !cd.design.nodes.some((n) => n.id === selected.id)) onSelect(null);
    if (selected?.type === "link" && !links.some((l) => l.id === selected.id)) onSelect(null);
  }, [cd.design.nodes, links, selected, onSelect]);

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
      if (c.type === "select" && c.selected) onSelect({ type: "node", id: c.id });
    }
    if (moved) apply({ ...cd, positions }, `drag-${dragSession.current}`);
  };

  const onEdgesChange = (changes: EdgeChange[]) => {
    for (const c of changes) if (c.type === "select" && c.selected) onSelect({ type: "link", id: c.id });
  };

  const onDelete = ({ nodes: ns, edges: es }: { nodes: { id: string }[]; edges: { id: string }[] }) => {
    let next = cd;
    // Remove links first, highest index first, so the indexes of the rest stay right.
    const doomed = links.filter((l) => es.some((e) => e.id === l.id)).sort((a, b) => b.index - a.index);
    for (const l of doomed) next = { ...next, design: disconnect(next.design, l) };
    const kept = ns.filter((n) => locks?.undeletable.has(n.id));
    for (const n of ns) if (!locks?.undeletable.has(n.id)) next = removeNode(next, n.id);
    if (kept.length && locks) setNotice(`${kept.map((n) => cd.design.nodes.find((x) => x.id === n.id)?.label ?? n.id).join(" and ")} ${kept.length === 1 ? "is" : "are"} part of this ${locks.by} and can't be deleted.`);
    if (next !== cd) apply(next);
    onSelect(null);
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
    if (locks?.noAdd.has(preset)) return setNotice(`This ${locks.by} doesn't allow another ${presetInfo(preset).label.toLowerCase()}.`);
    const made = make ? make(preset, cd) : { node: makeNode(preset, cd.design), role: undefined };
    const node = made.node;
    const position = at ?? freeSpot(cd.positions);
    const roles = made.role ? { ...cd.roles, [node.id]: made.role } : cd.roles;
    apply({ ...cd, design: { nodes: [...cd.design.nodes, node] }, positions: { ...cd.positions, [node.id]: position }, ...(roles ? { roles } : {}) });
    onSelect({ type: "node", id: node.id });
    setNotice(null);
  };

  const onDrop = (e: React.DragEvent) => {
    const preset = e.dataTransfer.getData(DND_TYPE) as Preset;
    if (!PRESETS.some((p) => p.preset === preset)) return;
    e.preventDefault();
    const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    add(preset, { x: p.x - BLOCK_W / 2, y: p.y - BLOCK_H / 2 });
  };

  const tidy = () => {
    apply({ ...cd, positions: autoLayout(cd.design) });
    window.setTimeout(() => flow.fitView(FIT_VIEW), 0);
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
        if (e.shiftKey) historyRef.current.redo();
        else historyRef.current.undo();
      } else if (k === "y") {
        e.preventDefault();
        historyRef.current.redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  return (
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
                title={blocked && locks ? `Not in this ${locks.by}` : undefined}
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
          <button type="button" className={toolBtn} onClick={history.undo} disabled={!history.canUndo} aria-label="Undo">
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" className={toolBtn} onClick={history.redo} disabled={!history.canRedo} aria-label="Redo">
            <Redo2 className="h-4 w-4" />
          </button>
          <button type="button" className={toolBtn} onClick={tidy} disabled={!cd.design.nodes.length}>
            <LayoutGrid className="h-4 w-4" /> Tidy up
          </button>
          {toolbar}
          <span className="ml-auto pr-1 font-mono text-xs tabular-nums text-muted-foreground">{status}</span>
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
              onPaneClick={() => onSelect(null)}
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
            {!cd.design.nodes.length && <p className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">{emptyText ?? "Drag blocks here, or click one in the list, to start a design."}</p>}
          </div>
          {/* Settings float over the canvas on wide screens, and sit under it on phones, only while something is selected. */}
          {selected && (
            <div className="space-y-3 border-t border-ink/[0.08] p-4 lg:absolute lg:inset-y-3 lg:right-3 lg:w-80 lg:overflow-y-auto lg:rounded-2xl lg:border lg:glass-strong">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{selected.type === "node" ? "Block settings" : "Connection settings"}</p>
                <button type="button" onClick={() => onSelect(null)} aria-label="Close settings" className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:bg-ink/5 hover:text-foreground">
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
  );
}

/** The run's problems, each one a button that selects the block it's about. */
export function IssueList({ issues, onSelect }: { issues: Issue[]; onSelect: (s: Selected) => void }) {
  if (!issues.length) return null;
  return (
    <div role="alert" className="space-y-1 rounded-xl border px-3 py-2 text-sm" style={{ borderColor: C.red }}>
      <p className="font-medium text-foreground">Fix these before running:</p>
      <ul className="list-disc space-y-0.5 pl-5" style={{ color: C.redText }}>
        {issues.map((i) => (
          <li key={i.message}>
            {i.node ? (
              <button type="button" className="underline-offset-2 hover:underline" onClick={() => onSelect({ type: "node", id: i.node! })}>
                {i.message}
              </button>
            ) : (
              i.message
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
