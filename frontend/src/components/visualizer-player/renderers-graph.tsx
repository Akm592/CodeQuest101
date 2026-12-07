// Renderers for structures that aren't a row of boxes: graphs, trees and
// puzzle boards.
//
// Graphs and trees are SVG. Positions come from lib/scene/layout.ts, never from
// the model: a graph is laid out once over every node in the scene so nothing
// jumps between steps, and a tree is laid out per step with each node gliding
// to its new place. Colours are the same viz-* role tokens as the other
// renderers, so a "found" node and a "found" array cell look alike, in both
// themes.

import { motion } from "framer-motion";
import * as React from "react";

import { edgeMatches, graphLayout, NODE_RADIUS, treeEdges, treeLayout, type Layout, type Point } from "../../lib/scene/layout";
import type { GraphEdge, GraphNode, Highlight, HighlightRole, Pointer } from "../../lib/scene/types";
import { cn } from "../../lib/utils";
import { Cell, Empty, type RendererProps } from "./renderers";
import { PRIORITY, ROLE_SVG, roleOf, spring, tagOf } from "./roles";

const NODE_H = NODE_RADIUS * 2;

/** Circles for short labels; pills for longer ones such as "fib(3)". */
function nodeSize(text: string): { w: number; h: number } {
  return text.length <= 3 ? { w: NODE_H, h: NODE_H } : { w: Math.min(140, text.length * 8 + 18), h: NODE_H - 6 };
}

/** Distance from a node's centre to its outline in the direction (dx, dy). */
function reach(size: { w: number; h: number }, dx: number, dy: number): number {
  const len = Math.hypot(dx, dy) || 1;
  if (size.w === size.h) return size.w / 2;
  const t = Math.min(size.w / 2 / (Math.abs(dx) / len || 1e-9), size.h / 2 / (Math.abs(dy) / len || 1e-9));
  return Math.min(t, Math.hypot(size.w, size.h) / 2);
}

function edgeRole(highlights: Highlight[], edge: GraphEdge, directed: boolean): HighlightRole | null {
  const roles = highlights.filter((h) => edgeMatches(h.target, edge, directed)).map((h) => h.role);
  return PRIORITY.find((r) => roles.includes(r)) ?? null;
}

interface Drawn {
  node: GraphNode;
  at: Point;
  size: { w: number; h: number };
}

const EdgeShape: React.FC<{
  from: Drawn;
  to: Drawn;
  edge: GraphEdge;
  role: HighlightRole | null;
  directed: boolean;
  /** Curve the line when the reverse edge is drawn too, so the two don't overlap. */
  bend: boolean;
  animate: boolean;
}> = ({ from, to, edge, role, directed, bend, animate }) => {
  const dx = to.at.x - from.at.x;
  const dy = to.at.y - from.at.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const start = { x: from.at.x + ux * reach(from.size, dx, dy), y: from.at.y + uy * reach(from.size, dx, dy) };
  const gap = reach(to.size, dx, dy) + (directed ? 2 : 0);
  const end = { x: to.at.x - ux * gap, y: to.at.y - uy * gap };
  // A gentle sideways offset for a bent edge, applied to the label too.
  const off = bend ? 14 : 0;
  const mid = { x: (start.x + end.x) / 2 - uy * off, y: (start.y + end.y) / 2 + ux * off };
  const svg = ROLE_SVG[role ?? "none"];
  const width = role ? 3 : 1.75;
  const path = bend
    ? `M${start.x},${start.y} Q${mid.x - uy * off},${mid.y + ux * off} ${end.x},${end.y}`
    : `M${start.x},${start.y} L${end.x},${end.y}`;
  // Arrowhead along the final direction of the line.
  const head = 10;
  const tip = end;
  const bx = tip.x - ux * head;
  const by = tip.y - uy * head;
  const arrow = `${tip.x},${tip.y} ${bx - uy * head * 0.5},${by + ux * head * 0.5} ${bx + uy * head * 0.5},${by - ux * head * 0.5}`;

  return (
    <g>
      <motion.path
        initial={false}
        animate={{ d: path }}
        transition={animate ? spring : { duration: 0 }}
        className={cn("fill-none transition-colors duration-300", svg.edge)}
        strokeWidth={width}
        strokeLinecap="round"
      />
      {directed && <motion.polygon initial={false} animate={{ points: arrow }} transition={animate ? spring : { duration: 0 }} className={svg.arrow} />}
      {edge.weight !== undefined && (
        <text
          x={mid.x}
          y={mid.y}
          dy="0.35em"
          textAnchor="middle"
          className="fill-foreground stroke-popover font-mono text-[12px] font-semibold"
          strokeWidth={4}
          paintOrder="stroke"
        >
          {edge.weight}
        </text>
      )}
    </g>
  );
};

const NodeShape: React.FC<{
  drawn: Drawn;
  role: HighlightRole | null;
  tag?: string;
  pointers: string[];
}> = ({ drawn, role, tag, pointers }) => {
  const { node, at, size } = drawn;
  const text = node.label ?? node.id;
  const svg = ROLE_SVG[role ?? "none"];
  const round = size.w === size.h;
  return (
    <motion.g initial={false} animate={{ x: at.x, y: at.y }} transition={spring}>
      {/* An opaque base, so edges never show through a translucent role tint. */}
      {round ? (
        <>
          <circle r={size.w / 2} className="fill-popover" />
          <circle r={size.w / 2} className={cn("transition-colors duration-300", svg.node)} strokeWidth={role ? 2.5 : 1.5} />
        </>
      ) : (
        <>
          <rect x={-size.w / 2} y={-size.h / 2} width={size.w} height={size.h} rx={size.h / 2} className="fill-popover" />
          <rect
            x={-size.w / 2}
            y={-size.h / 2}
            width={size.w}
            height={size.h}
            rx={size.h / 2}
            className={cn("transition-colors duration-300", svg.node)}
            strokeWidth={role ? 2.5 : 1.5}
          />
        </>
      )}
      <text dy="0.35em" textAnchor="middle" className="fill-foreground font-mono text-[13px] font-semibold">
        {text}
      </text>
      {node.value !== undefined && (
        <text
          x={size.w / 2 + 5}
          y={-size.h / 2 + 4}
          className="fill-secondary-bright stroke-popover font-mono text-[12px] font-bold"
          strokeWidth={4}
          paintOrder="stroke"
        >
          {node.value}
        </text>
      )}
      {pointers.length > 0 && (
        <text
          y={-size.h / 2 - 7}
          textAnchor="middle"
          className="fill-viz-pointer stroke-popover font-mono text-[11px] font-bold"
          strokeWidth={4}
          paintOrder="stroke"
        >
          {pointers.join(", ")} ▾
        </text>
      )}
      {tag && (
        <text
          y={size.h / 2 + 14}
          textAnchor="middle"
          className="fill-viz-compare stroke-popover text-[10px]"
          strokeWidth={4}
          paintOrder="stroke"
        >
          {tag}
        </text>
      )}
    </motion.g>
  );
};

const NetworkSvg: React.FC<{
  label: string;
  layout: Layout;
  nodes: GraphNode[];
  edges: GraphEdge[];
  directed: boolean;
  highlights: Highlight[];
  pointers: Pointer[];
  animateEdges: boolean;
}> = ({ label, layout, nodes, edges, directed, highlights, pointers, animateEdges }) => {
  const drawn = new Map<string, Drawn>();
  for (const node of nodes) {
    const at = layout.positions.get(node.id);
    if (at) drawn.set(node.id, { node, at, size: nodeSize(node.label ?? node.id) });
  }
  const pairs = new Set(edges.map((e) => `${e.source}->${e.target}`));
  return (
    <div className="overflow-x-auto pb-1">
      <svg
        width={layout.width}
        height={layout.height}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="mx-auto block h-auto max-w-full"
        role="img"
        aria-label={`${label}: ${nodes.length} nodes, ${edges.length} edges`}
      >
        <g>
          {edges.map((edge) => {
            const from = drawn.get(edge.source);
            const to = drawn.get(edge.target);
            if (!from || !to || from === to) return null;
            return (
              <EdgeShape
                key={`${edge.source}->${edge.target}`}
                from={from}
                to={to}
                edge={edge}
                role={edgeRole(highlights, edge, directed)}
                directed={directed}
                bend={directed && pairs.has(`${edge.target}->${edge.source}`)}
                animate={animateEdges}
              />
            );
          })}
        </g>
        <g>
          {[...drawn.values()].map((d) => (
            <NodeShape
              key={d.node.id}
              drawn={d}
              role={roleOf(highlights, d.node.id)}
              tag={tagOf(highlights, d.node.id)}
              pointers={pointers.filter((p) => p.target === d.node.id).map((p) => p.name)}
            />
          ))}
        </g>
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// graph: laid out once for the whole scene
// ---------------------------------------------------------------------------

export const GraphView: React.FC<RendererProps> = ({ state, highlights, pointers, spec, history }) => {
  const layout = React.useMemo(
    () => graphLayout(history ?? [state], { layout: spec?.layout, directed: spec?.directed }),
    // The layout belongs to the scene, not the step: recompute only when the scene changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history, spec?.layout, spec?.directed],
  );
  const nodes = state?.nodes ?? [];
  if (nodes.length === 0) return <Empty>empty graph</Empty>;
  return (
    <NetworkSvg
      label={spec?.label ?? "graph"}
      layout={layout}
      nodes={nodes}
      edges={state?.edges ?? []}
      directed={spec?.directed ?? false}
      highlights={highlights}
      pointers={pointers}
      animateEdges={false}
    />
  );
};

// ---------------------------------------------------------------------------
// tree: laid out per step, nodes glide when the shape changes
// ---------------------------------------------------------------------------

export const TreeView: React.FC<RendererProps> = ({ state, highlights, pointers, spec, history }) => {
  const nodes = React.useMemo(() => state?.nodes ?? [], [state]);
  // Size the drawing for the largest step, so it doesn't resize as the tree grows.
  const frame = React.useMemo(() => {
    const layouts = (history ?? [state]).map((s) => treeLayout(s?.nodes ?? []));
    return { width: Math.max(...layouts.map((l) => l.width)), height: Math.max(...layouts.map((l) => l.height)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history]);
  const layout = React.useMemo(() => {
    const own = treeLayout(nodes);
    const dx = (frame.width - own.width) / 2;
    const positions = new Map([...own.positions].map(([id, p]) => [id, { x: p.x + dx, y: p.y }]));
    return { positions, width: frame.width, height: frame.height };
  }, [nodes, frame]);
  if (nodes.length === 0) return <Empty>empty tree</Empty>;
  return (
    <NetworkSvg
      label={spec?.label ?? "tree"}
      layout={layout}
      nodes={nodes}
      edges={treeEdges(nodes)}
      directed={false}
      highlights={highlights}
      pointers={pointers}
      animateEdges
    />
  );
};

// ---------------------------------------------------------------------------
// board: N-Queens, Sudoku, mazes, islands
// ---------------------------------------------------------------------------

const WALL = "#";

export const BoardView: React.FC<RendererProps> = ({ state, highlights, pointers }) => {
  const rows = state?.rows ?? [];
  if (rows.length === 0) return <Empty />;
  const width = Math.max(...rows.map((r) => r.cells.length));
  // Sudoku-style boxes: thicker lines every √n cells on a square board of 4, 9 or 16.
  const box = rows.length === width && [4, 9, 16].includes(width) ? Math.sqrt(width) : 0;
  return (
    <div className="overflow-x-auto pb-1">
      <div
        className="mx-auto grid w-max gap-0.5 rounded-lg border border-ink/15 p-0.5"
        style={{ gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))` }}
        role="grid"
        aria-rowcount={rows.length}
        aria-colcount={width}
      >
        {rows.flatMap((row, r) =>
          Array.from({ length: width }, (_, c) => {
            const value = row.cells[c] ?? "";
            const target = `${r},${c}`;
            const role = roleOf(highlights, target);
            const names = pointers.filter((p) => p.target === target).map((p) => p.name);
            const wall = value === WALL;
            return (
              <div
                key={target}
                role="gridcell"
                aria-label={wall ? `row ${r}, column ${c}: wall` : `row ${r}, column ${c}: ${value || "empty"}`}
                className={cn(
                  box && c % box === 0 && c > 0 && "ml-0.5",
                  box && r % box === 0 && r > 0 && "mt-0.5",
                )}
              >
                {wall && !role ? (
                  <div className="h-10 w-10 rounded-md bg-ink/60 sm:h-11 sm:w-11" />
                ) : (
                  <Cell role={role} className={cn("relative h-10 w-10 min-w-0 rounded-md text-base font-bold sm:h-11 sm:w-11", !role && (r + c) % 2 === 1 && "bg-ink/[0.08]")}>
                    {wall ? "" : value}
                    {names.length > 0 && (
                      <span className="absolute -top-1.5 right-0.5 font-mono text-[9px] font-bold text-viz-pointer">{names.join(",")}</span>
                    )}
                  </Cell>
                )}
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
};
