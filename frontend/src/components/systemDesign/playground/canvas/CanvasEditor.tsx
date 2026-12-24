// The canvas editor: palette, toolbar, the React Flow canvas and the settings
// panel. Shared by the Playground's canvas (sandbox and challenges) and the
// Design Problems page, which differ only in their rules (locks, how a new
// block starts) and what Run does. The engine Design stays the single source
// of truth: React Flow only draws it, and every edit goes through the pure
// functions in lib/sysdesign/canvas/model.ts.

import {
  Background,
  ControlButton,
  Controls,
  MarkerType,
  ReactFlow,
  useConnection,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type FinalConnectionState,
  type NodeChange,
} from "@xyflow/react";
import { BotMessageSquare, CloudLightning, Database, FileSearch, Filter, FolderOpen, Globe, Inbox, Layers, LayoutGrid, Maximize, Network, Redo2, Server, Undo2, Users, X, Zap, type LucideIcon } from "lucide-react";
import * as React from "react";
import "@xyflow/react/dist/style.css";

import type { CanvasLocks } from "../../../../lib/sysdesign/canvas/challenge";
import { AI_PRESETS, autoLayout, connect, connectionProblem, COL_GAP, DELIVERY_PRESETS, disconnect, linksOf, makeNode, oneWayOut, openSpot, PRESET_GROUPS, PRESETS, presetInfo, removeNode, SCALING_PRESETS, unreachable, type CanvasDesign, type Issue, type Preset, type XY } from "../../../../lib/sysdesign/canvas/model";
import type { BlockStats } from "../../../../lib/sysdesign/canvas/run";
import { MAX_BLOCKS } from "../../../../lib/sysdesign/canvas/share";
import type { DesignNode } from "../../../../lib/sysdesign/engine/types";
import { useTheme } from "../../../../lib/theme";
import { cn } from "../../../../lib/utils";
import { C } from "../../../ml/colors";
import { Surface } from "../../../ui/surface";
import { BLOCK_H, blockWidth, BlockNode, type BlockFlowNode } from "./BlockNode";
import { FlowEdge, type FlowEdgeType } from "./FlowEdge";
import { msLabel } from "./labels";
import { SettingsPanel } from "./SettingsPanel";
import { fromView, SceneContext, toolBtn, toView, type CanvasHistory, type CanvasScene, type Selected } from "./editorState";

const DND_TYPE = "application/x-codequest-block";
const nodeTypes = { block: BlockNode };
const edgeTypes = { flow: FlowEdge };
const DELETE_KEYS = ["Backspace", "Delete"];

const PALETTE_ICON: Record<Preset, LucideIcon> = { users: Users, loadBalancer: Network, appServer: Server, database: Database, cache: Zap, queue: Inbox, autoScaling: Layers, serverless: CloudLightning, rateLimiter: Filter, llm: BotMessageSquare, vectorDb: FileSearch, cdn: Globe, fileStore: FolderOpen };
const PALETTE_TONE: Record<Preset, string> = { users: C.sky, loadBalancer: C.teal, appServer: C.violet, database: C.violet, cache: C.amber, queue: C.green, autoScaling: C.violet, serverless: C.violet, rateLimiter: C.amber, llm: C.teal, vectorDb: C.sky, cdn: C.teal, fileStore: C.sky };

/** Edge colours as hex: React Flow builds marker ids from the colour string, so `var(...)` won't do (see AGENTS.md). */
const EDGE = {
  dark: { line: "#7c8ca3", selected: "#5eead4" },
  light: { line: "#7487a0", selected: "#0d9488" },
};

/** Room kept clear when bringing the design into view: in the full layout, for the controls that float over the canvas. */
const INSET = {
  page: { left: 24, right: 32, top: 24, bottom: 24 },
  full: { left: 212, right: 40, top: 72, bottom: 84 },
  phone: { left: 16, right: 16, top: 84, bottom: 76 },
};
const PANEL_W = 344;
const MENU_W = 208;
/** The menu's height with this many blocks in it. */
const menuHeight = (n: number, groups: number) => 44 + n * 44 + groups * 24;

const PHONE = "(max-width: 639px)";
const onPhoneChange = (fn: () => void) => {
  const q = window.matchMedia(PHONE);
  q.addEventListener("change", fn);
  return () => q.removeEventListener("change", fn);
};
const usePhone = () => React.useSyncExternalStore(onPhoneChange, () => window.matchMedia(PHONE).matches, () => false);

const pointOf = (e: MouseEvent | TouchEvent): XY => {
  const p = "changedTouches" in e ? e.changedTouches[0] : e;
  return { x: p.clientX, y: p.clientY };
};

/** One line on what to do next: what letting go would do while connecting, else the last notice, else a hint. */
function Tip({ design, notice, idle, className }: { design: CanvasDesign["design"]; notice: Notice; idle?: string; className: (bad: boolean) => string }) {
  const { from, to } = useConnection((c) => ({ from: c.inProgress ? c.fromNode.id : null, to: c.inProgress ? (c.toNode?.id ?? null) : null }));
  const name = (id: string) => design.nodes.find((n) => n.id === id)?.label || id;
  let text = "Drag from a + to connect two blocks. Click a + to add the next block.";
  let bad = false;
  if (from) {
    const problem = to && to !== from ? connectionProblem(design, from, to) : null;
    bad = !!problem;
    text = problem ?? (to && to !== from ? `Let go to connect to ${name(to)}` : "Let go on any glowing block, or on empty space to add a new one");
  } else if (notice) {
    text = notice.text;
    bad = !!notice.bad;
  } else if (idle) text = `${idle} gets no requests yet. Drag to it from another block's +.`;
  return (
    <p role="status" className={className(bad)}>
      {text}
    </p>
  );
}

type Notice = { text: string; bad?: boolean } | null;
/** The menu opened from a block's +: where it shows in the canvas, and where the new block goes. */
type AddMenu = { from: string; x: number; y: number; spot: XY } | null;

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
  /** What each block costs a month. Without it, the editor says nothing about prices or sizes. */
  costs?: Record<string, { text: string; top: boolean }>;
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
  /** "page" sits in a page as a card; "full" fills its parent, with its controls floating over the canvas. */
  layout?: "page" | "full";
}

export function CanvasEditor({ history, locks, make, selected, onSelect, stats, bottleneck, costs, issues, onEdited, running, active, toolbar, status, emptyText, layout = "page" }: CanvasEditorProps) {
  // Rules set before the scaling, AI and file blocks existed leave them out altogether, rather than showing them greyed out.
  const offered = React.useMemo(() => PRESETS.filter((p) => !([...SCALING_PRESETS, ...AI_PRESETS, ...DELIVERY_PRESETS].includes(p.preset) && locks?.noAdd.has(p.preset))), [locks]);
  const theme = useTheme();
  const flow = useReactFlow();
  const { cd } = history;
  const full = layout === "full";
  const vertical = usePhone();
  const blockW = blockWidth(vertical);
  const pane = React.useRef<HTMLDivElement>(null);
  const [menu, setMenu] = React.useState<AddMenu>(null);
  const [notice, setNoticeState] = React.useState<Notice>(null);
  const setNotice = React.useCallback((text: string | null) => setNoticeState(text ? { text, bad: true } : null), []);
  const tell = React.useCallback((text: string) => setNoticeState({ text }), []);
  React.useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNoticeState(null), 6000);
    return () => window.clearTimeout(t);
  }, [notice]);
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

  // --- Bringing the design into view -------------------------------------------

  const fit = React.useCallback(
    (duration = 300, coveredRight = 0) => {
      const el = pane.current;
      const all = Object.values(historyRef.current.cd.positions).map((p) => toView(p, vertical));
      if (!el || !el.clientWidth || !all.length) return;
      const inset = !full ? INSET.page : vertical ? INSET.phone : INSET.full;
      const x0 = Math.min(...all.map((p) => p.x));
      const y0 = Math.min(...all.map((p) => p.y));
      const w = Math.max(...all.map((p) => p.x)) + blockW - x0;
      const h = Math.max(...all.map((p) => p.y)) + BLOCK_H + (vertical ? 56 : 32) - y0; // a block grows a little after a run
      const roomX = el.clientWidth - inset.left - inset.right - coveredRight;
      const roomY = el.clientHeight - inset.top - inset.bottom;
      const zoom = Math.max(0.25, Math.min(full ? 1.25 : 1, roomX / w, roomY / h));
      void flow.setViewport({ x: inset.left + (roomX - w * zoom) / 2 - x0 * zoom, y: inset.top + (roomY - h * zoom) / 2 - y0 * zoom, zoom }, { duration });
    },
    [flow, full, vertical, blockW],
  );
  const fitRef = React.useRef(fit);
  fitRef.current = fit;

  // When a whole design arrives, and when the canvas changes size (results opening, a turned phone, coming back from hidden).
  React.useEffect(() => {
    if (history.arrivals) fitRef.current();
  }, [history.arrivals]);
  React.useEffect(() => {
    const el = pane.current;
    if (!el) return;
    let size = "";
    let timer: number | undefined;
    const seen = new ResizeObserver(() => {
      const next = `${el.clientWidth}x${el.clientHeight}`;
      // A phone's keyboard also changes the size: leave the view alone while someone is typing.
      if (next === size || !el.clientWidth || document.activeElement?.tagName === "INPUT") return;
      const first = !size;
      size = next;
      window.clearTimeout(timer);
      if (first) fitRef.current(0);
      else timer = window.setTimeout(() => fitRef.current(), 120);
    });
    seen.observe(el);
    return () => {
      seen.disconnect();
      window.clearTimeout(timer);
    };
  }, []);
  React.useEffect(() => fitRef.current(0), [vertical]);

  // The settings open over the right of the canvas: move a block out from under them.
  const selectedNode = selected?.type === "node" ? selected.id : null;
  React.useEffect(() => {
    const el = pane.current;
    const p = selectedNode && historyRef.current.cd.positions[selectedNode];
    if (!el || !p || !window.matchMedia("(min-width: 1024px)").matches) return;
    const v = flow.getViewport();
    const over = v.x + (p.x + blockW + 30) * v.zoom - (el.clientWidth - PANEL_W);
    if (over <= 0) return;
    // Sliding aside must not push the first blocks under the block list: shrink the whole design to fit instead.
    const first = Math.min(...Object.values(historyRef.current.cd.positions).map((p) => toView(p, vertical).x));
    if (full && first * v.zoom + v.x - over < INSET.full.left) fitRef.current(200, PANEL_W);
    else void flow.setViewport({ ...v, x: v.x - over }, { duration: 200 });
  }, [selectedNode, flow, blockW, full, vertical]);

  const nodes: BlockFlowNode[] = cd.design.nodes.map((n) => ({
    id: n.id,
    type: "block",
    position: toView(cd.positions[n.id] ?? { x: 0, y: 0 }, vertical),
    width: blockW,
    height: BLOCK_H,
    selected: selected?.type === "node" && selected.id === n.id,
    deletable: !locks?.undeletable.has(n.id),
    data: { node: n, stats: stats?.[n.id], fault: cd.faults[n.id], issue: issueByNode.get(n.id), idle: idle.has(n.id), bottleneck: bottleneck === n.id, cost: costs?.[n.id], locked: !!locks?.undeletable.has(n.id) },
  }));

  const colors = EDGE[theme];
  const nameOf = (id: string) => cd.design.nodes.find((n) => n.id === id)?.label || id;
  const edges: FlowEdgeType[] = links.map((l) => {
    const isSel = selected?.type === "link" && selected.id === l.id;
    const near = isSel || (selected?.type === "node" && (selected.id === l.source || selected.id === l.target));
    const color = near ? colors.selected : colors.line;
    const backup = cd.design.nodes.find((n) => n.id === l.source)?.kind === "llm";
    const bits = [backup ? "backup" : "", l.spec?.on === "read" ? "reads" : l.spec?.on === "write" ? "writes" : "", l.spec?.timeoutMs !== undefined ? `≤ ${msLabel(l.spec.timeoutMs)}` : "", l.spec?.retry ? `${l.spec.retry.max}× retry` : "", l.spec?.breaker ? "breaker" : l.spec?.fallback ? "optional" : ""].filter(Boolean);
    return {
      id: l.id,
      source: l.source,
      target: l.target,
      type: "flow",
      selected: isSel,
      animated: running,
      data: { text: bits.join(" · ") || undefined, removable: near, name: `${nameOf(l.source)} to ${nameOf(l.target)}` },
      style: { stroke: color, strokeWidth: isSel ? 3 : 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
    };
  });

  const cut = React.useCallback(
    (id: string) => {
      const now = historyRef.current.cd;
      const link = linksOf(now.design).find((l) => l.id === id);
      if (link) apply({ ...now, design: disconnect(now.design, link) });
    },
    [apply],
  );
  const scene = React.useMemo<CanvasScene>(() => ({ design: cd.design, vertical, fixed: locks?.fixed, cut }), [cd.design, vertical, locks, cut]);

  // --- React Flow events ------------------------------------------------------

  const onNodesChange = (changes: NodeChange<BlockFlowNode>[]) => {
    let positions = cd.positions;
    let moved = false;
    for (const c of changes) {
      if (c.type === "position" && c.position) {
        positions = { ...positions, [c.id]: fromView(c.position, vertical) };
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

  /** Says what a new connection did: Users, a cache, a queue and an LLM send to one block, so connecting them again moves the line. */
  const tellConnected = (before: CanvasDesign["design"], source: string, target: string, added = "") => {
    const old = linksOf(before).find((l) => l.source === source)?.target;
    const moved = old && old !== target && oneWayOut(before.nodes.find((n) => n.id === source));
    tell(moved ? `${added}${nameOf(source)} can send to only one block, so it no longer sends to ${nameOf(old)}.` : added ? `${added}${nameOf(source)} now sends to it.` : `${nameOf(source)} now sends to ${nameOf(target)}.`);
  };

  const onConnect = (c: Connection) => {
    const problem = connectionProblem(cd.design, c.source, c.target);
    if (problem) return setNotice(problem);
    apply({ ...cd, design: connect(cd.design, c.source, c.target) });
    tellConnected(cd.design, c.source, c.target);
  };

  const isValidConnection = (c: Connection | Edge) => !connectionProblem(cd.design, c.source, c.target);

  const dragStart = React.useRef<XY | null>(null);
  // Letting go of a connection also counts as a click on the canvas, which must not close the menu it just opened.
  // Ignored until the next press, however long the browser takes to send that click.
  const ignoreClick = React.useRef(false);

  /** What can come after this block, group by group: only what it is allowed to send to. */
  const nextBlocks = (from: string) =>
    PRESET_GROUPS.map((g) => ({
      ...g,
      items: offered.filter((p) => {
        if (p.preset === "users" || !g.presets.includes(p.preset) || locks?.noAdd.has(p.preset)) return false;
        const node = makeNode(p.preset, cd.design);
        return !connectionProblem({ nodes: [...cd.design.nodes, node] }, from, node.id);
      }),
    })).filter((g) => g.items.length);

  const openMenu = (from: string, at: XY, spot: XY) => {
    const box = pane.current?.getBoundingClientRect();
    if (!box) return;
    ignoreClick.current = true;
    onSelect(null);
    setNoticeState(null);
    const groups = nextBlocks(from);
    const tall = menuHeight(groups.reduce((a, g) => a + g.items.length, 0), groups.length);
    setMenu({ from, spot, x: Math.max(8, Math.min(at.x - box.left, box.width - MENU_W - 8)), y: Math.max(8, Math.min(at.y - box.top, box.height - tall - 8)) });
  };

  const onConnectEnd = (e: MouseEvent | TouchEvent, s: FinalConnectionState) => {
    const from = s.fromNode?.id;
    const start = dragStart.current;
    dragStart.current = null;
    if (!from || s.isValid) return;
    const at = pointOf(e);
    const next = cd.positions[from] ?? { x: 0, y: 0 };
    if (!start || Math.hypot(at.x - start.x, at.y - start.y) < 8) return openMenu(from, vertical ? { x: at.x - MENU_W / 2, y: at.y + 28 } : { x: at.x + 28, y: at.y - 60 }, { x: next.x + COL_GAP, y: next.y });
    if (s.toNode) return setNotice(s.toNode.id === from ? null : connectionProblem(cd.design, from, s.toNode.id));
    if (!document.elementFromPoint(at.x, at.y)?.closest(".react-flow__pane")) return;
    const p = flow.screenToFlowPosition(at);
    openMenu(from, at, fromView(vertical ? { x: p.x - blockW / 2, y: p.y } : { x: p.x, y: p.y - BLOCK_H / 2 }, vertical));
  };

  // --- Adding blocks ----------------------------------------------------------

  /** Adds a block at `at`, or in the nearest free place. With `from`, that block sends requests to it. */
  const add = (preset: Preset, { at, near, from }: { at?: XY; near?: XY; from?: string } = {}) => {
    setMenu(null);
    if (cd.design.nodes.length >= MAX_BLOCKS) return setNotice(`A design can have up to ${MAX_BLOCKS} blocks.`);
    if (locks?.noAdd.has(preset)) return setNotice(`This ${locks.by} doesn't allow another ${presetInfo(preset).label.toLowerCase()}.`);
    const { node, role } = make ? make(preset, cd) : { node: makeNode(preset, cd.design), role: undefined };
    const box = pane.current?.getBoundingClientRect();
    let position = at;
    if (!position) {
      let goal = near;
      if (!goal && box) {
        const mid = flow.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
        goal = fromView({ x: mid.x - blockW / 2, y: mid.y - BLOCK_H / 2 }, vertical);
      }
      // Requests flow away from the users, so a new block goes beside them rather than under them.
      const users = cd.design.nodes.filter((n) => n.kind === "client").map((n) => cd.positions[n.id]?.x ?? 0);
      if (!from && goal && preset !== "users" && users.length) goal = { x: Math.max(goal.x, Math.max(...users) + COL_GAP), y: goal.y };
      position = openSpot(cd.positions, goal ?? { x: 0, y: 0 }, !!from);
    }
    const nodesNow = { nodes: [...cd.design.nodes, node] };
    const roles = role ? { ...cd.roles, [node.id]: role } : cd.roles;
    apply({ ...cd, design: from ? connect(nodesNow, from, node.id) : nodesNow, positions: { ...cd.positions, [node.id]: position }, ...(roles ? { roles } : {}) });
    const label = node.label ?? node.id;
    if (from) tellConnected(cd.design, from, node.id, `${label} added. `);
    else tell(preset === "users" ? `${label} added. Drag from its + to the block it sends requests to.` : `${label} added. Drag to it from another block's +.`);
    // Bring it into view if it landed outside.
    if (box) {
      const v = flow.getViewport();
      const p = toView(position, vertical);
      const x = v.x + p.x * v.zoom;
      const y = v.y + p.y * v.zoom;
      if (x < 0 || y < 0 || x + blockW * v.zoom > box.width || y + BLOCK_H * v.zoom > box.height) window.setTimeout(() => fitRef.current(), 0);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    const preset = e.dataTransfer.getData(DND_TYPE) as Preset;
    if (!PRESETS.some((p) => p.preset === preset)) return;
    e.preventDefault();
    const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    add(preset, { at: fromView({ x: p.x - blockW / 2, y: p.y - BLOCK_H / 2 }, vertical) });
  };

  const tidy = () => {
    apply({ ...cd, positions: autoLayout(cd.design) });
    window.setTimeout(() => fitRef.current(), 0);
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

  const idleBlock = cd.design.nodes.find((n) => idle.has(n.id));
  const paletteButton = (p: (typeof PRESETS)[number]) => {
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
        className={cn(
          "glass-hover cursor-grab text-foreground active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40",
          full
            ? "flex min-h-14 shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-xs font-medium leading-tight"
            : "flex min-h-10 items-center gap-2 rounded-xl border border-ink/[0.08] px-2.5 py-2 text-left text-sm",
        )}
        aria-label={`Add ${p.label}`}
      >
        <Icon className={full ? "h-5 w-5 shrink-0" : "h-4 w-4 shrink-0"} style={{ color: PALETTE_TONE[p.preset] }} aria-hidden />
        {p.label}
      </button>
    );
  };
  /** The block list, by group. On a phone's bar the headings go, and the buttons sit side by side. */
  const palette = PRESET_GROUPS.map((g) => {
    const items = g.presets.map((x) => offered.find((p) => p.preset === x)).filter((p) => !!p);
    if (!items.length) return null;
    return (
      <div key={g.name} role="group" aria-label={g.name} className={full ? "max-sm:contents" : "contents"}>
        <p className={cn("font-semibold text-muted-foreground", full ? "px-2 pb-0.5 pt-1.5 text-xs max-sm:hidden" : "col-span-full px-1 pt-1 text-xs")}>{g.name}</p>
        <div className={full ? "grid grid-cols-2 max-sm:contents" : "contents"}>{items.map(paletteButton)}</div>
      </div>
    );
  });
  const tools = (
    <>
      <button type="button" className={toolBtn} onClick={history.undo} disabled={!history.canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
        <Undo2 className="h-4 w-4" />
      </button>
      <button type="button" className={toolBtn} onClick={history.redo} disabled={!history.canRedo} aria-label="Redo" title="Redo (Ctrl+Y)">
        <Redo2 className="h-4 w-4" />
      </button>
      <button type="button" className={toolBtn} onClick={tidy} disabled={!cd.design.nodes.length} title="Tidy up">
        <LayoutGrid className="h-4 w-4" /> <span className={full ? "max-sm:sr-only" : undefined}>Tidy up</span>
      </button>
      {toolbar}
    </>
  );

  const canvas = (
    <div ref={pane} onPointerDownCapture={() => (ignoreClick.current = false)} className={cn("relative", full ? "min-h-0 flex-1" : "h-[420px] sm:h-[560px]")} onDragOver={(e) => e.preventDefault()} onDrop={onDrop} aria-label="Design canvas">
      <SceneContext.Provider value={scene}>
        <ReactFlow<BlockFlowNode, FlowEdgeType>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onDelete={onDelete}
          onConnect={onConnect}
          onConnectStart={(e) => {
            dragStart.current = pointOf(e);
            setMenu(null);
          }}
          onConnectEnd={onConnectEnd}
          isValidConnection={isValidConnection}
          connectOnClick={false}
          connectionRadius={1}
          connectionLineStyle={{ stroke: colors.selected, strokeWidth: 3, strokeDasharray: "7 6" }}
          onPaneClick={() => {
            if (ignoreClick.current) return;
            setMenu(null);
            onSelect(null);
          }}
          onMoveStart={(e) => e && setMenu(null)}
          onNodeDragStart={() => {
            dragSession.current++;
            setMenu(null);
          }}
          selectNodesOnDrag={false}
          nodeDragThreshold={4}
          deleteKeyCode={active ? DELETE_KEYS : null}
          snapToGrid={!vertical}
          snapGrid={[20, 20]}
          minZoom={0.25}
          maxZoom={1.75}
          colorMode={theme}
          style={{ background: full ? "hsl(var(--background))" : "transparent", "--xy-background-color": "transparent" } as React.CSSProperties}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={20} />
          <Controls showInteractive={false} showFitView={false} position={full ? "bottom-right" : "bottom-left"}>
            <ControlButton onClick={() => fit()} title="Fit the design to the screen" aria-label="Fit the design to the screen">
              <Maximize className="!fill-none" />
            </ControlButton>
          </Controls>
        </ReactFlow>
      </SceneContext.Provider>
      {!cd.design.nodes.length && <p className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">{emptyText ?? "Drag blocks here, or click one in the list, to start a design."}</p>}
      {menu && (
        <div
          role="group"
          aria-label={`Add a block after ${nameOf(menu.from)}`}
          onKeyDown={(e) => e.key === "Escape" && setMenu(null)}
          className="absolute z-20 overflow-y-auto rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-xl"
          style={{ left: menu.x, top: menu.y, width: MENU_W, maxHeight: "calc(100% - 1rem)" }}
        >
          <p className="px-2.5 pb-1 pt-1.5 text-xs text-muted-foreground">Add and connect</p>
          {nextBlocks(menu.from).map((g, gi) => (
            <div key={g.name} role="group" aria-label={g.name}>
              <p className="px-2.5 pt-2 text-xs font-semibold text-muted-foreground">{g.name}</p>
              {g.items.map((p, i) => {
            const Icon = PALETTE_ICON[p.preset];
            return (
              <button key={p.preset} type="button" autoFocus={gi === 0 && i === 0} onClick={() => add(p.preset, { near: menu.spot, from: menu.from })} className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-sm font-medium hover:bg-ink/[0.06]">
                <Icon className="h-5 w-5 shrink-0" style={{ color: PALETTE_TONE[p.preset] }} aria-hidden />
                {p.label}
              </button>
            );
              })}
            </div>
          ))}
        </div>
      )}
      {full && (
        <>
          <div className="absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-4.5rem)] flex-wrap gap-1 rounded-2xl border border-border bg-card/95 p-1 shadow-lg">{tools}</div>
          {cd.design.nodes.length > 0 && !issues.length && (
            <Tip
              design={cd.design}
              notice={notice}
              idle={idleBlock && nameOf(idleBlock.id)}
              className={(bad) =>
                cn(
                  "pointer-events-none absolute left-1/2 top-3 z-10 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-2xl px-4 py-2 text-center text-sm font-medium shadow-lg sm:max-w-[min(36rem,calc(100%-26rem))]",
                  bad ? "bg-destructive text-destructive-foreground" : "bg-foreground text-background",
                )
              }
            />
          )}
        </>
      )}
    </div>
  );

  const settings = selected && (
    <div
      className={cn(
        "space-y-3 p-4 lg:absolute lg:z-20 lg:w-80 lg:overflow-y-auto lg:rounded-2xl lg:border lg:glass-strong",
        full ? "absolute inset-x-0 bottom-0 z-20 max-h-[55%] overflow-y-auto border-t border-border bg-card lg:bottom-auto lg:left-auto lg:right-3 lg:top-3 lg:max-h-[calc(100%-1.5rem)]" : "border-t border-ink/[0.08] lg:inset-y-3 lg:right-3",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">{selected.type === "node" ? "Block settings" : "Connection settings"}</p>
        <button type="button" onClick={() => onSelect(null)} aria-label="Close settings" className="grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:bg-ink/5 hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
      <SettingsPanel cd={cd} selected={selected} links={links} apply={apply} locks={locks} priced={!!costs} />
    </div>
  );

  if (full)
    return (
      <div className="relative flex h-full min-h-0 flex-col">
        <div className="relative flex min-h-0 flex-1 flex-col">
          {canvas}
          {settings}
        </div>
        {/* A rail over the canvas on wide screens, a bar under it on phones. */}
        <div
          aria-label="Blocks you can add"
          className={cn("z-10 grid shrink-0 border-t border-border bg-card p-1 sm:absolute sm:left-3 sm:top-3 sm:max-h-[calc(100%-5.5rem)] sm:w-44 sm:grid-cols-1 sm:overflow-y-auto sm:rounded-2xl sm:border sm:bg-card/95 sm:shadow-lg", offered.length > 6 ? "max-sm:auto-cols-[4.75rem] max-sm:grid-flow-col max-sm:overflow-x-auto" : "grid-cols-6")}
        >
          {palette}
        </div>
      </div>
    );

  return (
    <div className="grid gap-3 lg:grid-cols-[11rem_minmax(0,1fr)]">
      <Surface variant="card" radius="2xl" className="space-y-2 p-3">
        <p className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Blocks</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1" aria-label="Blocks you can add">
          {palette}
        </div>
      </Surface>

      <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-ink/[0.08] p-2">
          {tools}
          <span className="ml-auto pr-1 font-mono text-xs tabular-nums text-muted-foreground">{status}</span>
        </div>
        <Tip
          design={cd.design}
          notice={notice}
          idle={idleBlock && nameOf(idleBlock.id)}
          className={(bad) => cn("border-b border-ink/[0.08] px-3 py-2 text-sm", bad ? "font-medium text-destructive-bright" : "text-muted-foreground")}
        />
        <div className="relative">
          {canvas}
          {/* Settings float over the canvas on wide screens, and sit under it on phones, only while something is selected. */}
          {settings}
        </div>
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
              <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onSelect({ type: "node", id: i.node! })}>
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
