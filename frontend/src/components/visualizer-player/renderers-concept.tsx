// Renderers for ideas rather than data: concept diagrams and line charts.
//
// Both are SVG with positions computed in lib/scene/concepts.ts, fixed over
// the whole scene: a diagram's boxes never move as the next one appears, and a
// chart's axes never rescale as its lines grow. Colours are the viz-* role
// tokens, as everywhere else in the player, so both themes work.

import { AnimatePresence, motion } from "framer-motion";
import * as React from "react";

import {
  arrowKey,
  chartFrame,
  contains,
  diagramLayout,
  exitPoint,
  labelLines,
  LABEL_LINE,
  parsePoint,
  routeArrow,
  tickLabel,
  wrapNote,
  yFraction,
  type Rect,
} from "../../lib/scene/concepts";
import type { GraphEdge, GraphNode, HighlightRole } from "../../lib/scene/types";
import { cn } from "../../lib/utils";
import { Empty, type RendererProps } from "./renderers";
import { PRIORITY, ROLE_SVG, roleOf, tagOf } from "./roles";

const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.3 } };

// ---------------------------------------------------------------------------
// diagram: boxes, regions holding boxes, labelled arrows
// ---------------------------------------------------------------------------

const BoxShape: React.FC<{ node: GraphNode; rect: Rect; region: boolean; role: HighlightRole | null; tag?: string; pointers: string[] }> = ({
  node,
  rect,
  region,
  role,
  tag,
  pointers,
}) => {
  const svg = ROLE_SVG[role ?? "none"];
  const label = labelLines(node);
  const note = wrapNote(node.value);
  const extra = (Math.max(1, label.length) - 1) * LABEL_LINE;
  return (
    <motion.g {...fade}>
      {/* An opaque base under a leaf box, so arrows never show through its tint. */}
      {!region && <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx={10} className="fill-popover" />}
      <rect
        x={rect.x}
        y={rect.y}
        width={rect.w}
        height={rect.h}
        rx={region ? 16 : 10}
        className={cn("transition-colors duration-300", role ? svg.node : region ? "fill-ink/[0.035] stroke-ink/25" : "fill-transparent stroke-ink/30")}
        strokeWidth={role ? 2.5 : 1.5}
        strokeDasharray={region && !role ? "0" : undefined}
      />
      {region ? (
        <>
          {label.map((line, i) => (
            <text key={`l${i}`} x={rect.x + 14} y={rect.y + 20 + i * LABEL_LINE} className="fill-foreground text-[13px] font-semibold">
              {line}
            </text>
          ))}
          {note.map((line, i) => (
            <text key={i} x={rect.x + 14} y={rect.y + 36 + extra + i * 14} className="fill-muted-foreground text-[11px]">
              {line}
            </text>
          ))}
        </>
      ) : (
        <>
          {label.map((line, i) => (
            <text key={`l${i}`} x={rect.x + rect.w / 2} y={rect.y + 24 + i * LABEL_LINE} textAnchor="middle" className="fill-foreground text-[13px] font-semibold">
              {line}
            </text>
          ))}
          {note.map((line, i) => (
            <text key={i} x={rect.x + rect.w / 2} y={rect.y + 40 + extra + i * 14} textAnchor="middle" className="fill-muted-foreground text-[11px]">
              {line}
            </text>
          ))}
        </>
      )}
      {pointers.length > 0 && (
        <text
          x={rect.x + rect.w - 6}
          y={rect.y - 5}
          textAnchor="end"
          className="fill-viz-pointer stroke-popover font-mono text-[11px] font-bold"
          strokeWidth={4}
          paintOrder="stroke"
        >
          {pointers.join(", ")} ▾
        </text>
      )}
      {tag && (
        <text
          x={rect.x + rect.w / 2}
          y={rect.y + rect.h + 13}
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

/** Where an arrow starts and ends. Into or out of a region that holds the other box, it meets the region's header. */
function arrowEnds(from: Rect, to: Rect, toHeader: number, fromHeader: number): { a: { x: number; y: number }; b: { x: number; y: number } } {
  if (contains(to, from)) {
    const b = { x: to.x + to.w / 2, y: to.y + toHeader - 6 };
    return { a: { x: from.x + from.w / 2, y: from.y }, b };
  }
  if (contains(from, to)) {
    const a = { x: from.x + from.w / 2, y: from.y + fromHeader - 6 };
    return { a, b: { x: to.x + to.w / 2, y: to.y } };
  }
  return { a: exitPoint(from, to), b: exitPoint(to, from) };
}

const ArrowShape: React.FC<{
  edge: GraphEdge;
  from: Rect;
  to: Rect;
  fromHeader: number;
  toHeader: number;
  others: Rect[];
  /** Sideways shift, so an arrow and its reverse (SYN, then SYN-ACK) don't overlap. */
  shift: number;
  role: HighlightRole | null;
}> = ({ edge, from, to, fromHeader, toHeader, others, shift, role }) => {
  const ends = arrowEnds(from, to, toHeader, fromHeader);
  const len = Math.hypot(ends.b.x - ends.a.x, ends.b.y - ends.a.y) || 1;
  const px = (-(ends.b.y - ends.a.y) / len) * shift;
  const py = ((ends.b.x - ends.a.x) / len) * shift;
  const a = { x: ends.a.x + px, y: ends.a.y + py };
  const b = { x: ends.b.x + px, y: ends.b.y + py };
  const route = routeArrow(from, to, others, a, b);
  // Labels sit on the outer side of a shifted pair: above one arrow, below the other.
  const labelY = route.label.y + (shift > 0 ? 22 : 0);
  const { tip, dir } = route;
  const head = 10;
  const bx = tip.x - dir.x * head;
  const by = tip.y - dir.y * head;
  const svg = ROLE_SVG[role ?? "none"];
  return (
    <motion.g {...fade}>
      <path d={route.d} className={cn("fill-none transition-colors duration-300", role ? svg.edge : "stroke-ink/45")} strokeWidth={role ? 3 : 1.75} strokeLinecap="round" />
      <polygon
        points={`${tip.x},${tip.y} ${bx - dir.y * head * 0.5},${by + dir.x * head * 0.5} ${bx + dir.y * head * 0.5},${by - dir.x * head * 0.5}`}
        className={role ? svg.arrow : "fill-ink/45"}
      />
      {edge.weight && (
        <text
          x={route.label.x}
          y={labelY}
          textAnchor="middle"
          className="fill-foreground stroke-popover text-[11px] font-medium"
          strokeWidth={4}
          paintOrder="stroke"
        >
          {edge.weight}
        </text>
      )}
    </motion.g>
  );
};

export const DiagramView: React.FC<RendererProps> = ({ state, highlights, pointers, spec, history }) => {
  const layout = React.useMemo(
    () => diagramLayout(history ?? [state]),
    // The layout belongs to the scene, not the step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history],
  );
  const nodes = state?.nodes ?? [];
  if (nodes.length === 0) return <Empty>empty diagram</Empty>;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  // Regions first, outermost first, so contents and arrows sit on top.
  const ordered = [...nodes].sort((x, y) => (layout.depth.get(x.id) ?? 0) - (layout.depth.get(y.id) ?? 0));
  const regions = ordered.filter((n) => layout.regions.has(n.id));
  const leaves = ordered.filter((n) => !layout.regions.has(n.id));
  const edgeRole = (e: GraphEdge) => {
    const roles = highlights.filter((h) => h.target === arrowKey(e)).map((h) => h.role);
    return PRIORITY.find((r) => roles.includes(r)) ?? null;
  };
  const box = (n: GraphNode) => {
    const rect = layout.boxes.get(n.id);
    if (!rect) return null;
    return (
      <BoxShape
        key={n.id}
        node={n}
        rect={rect}
        region={layout.regions.has(n.id)}
        role={roleOf(highlights, n.id)}
        tag={tagOf(highlights, n.id)}
        pointers={pointers.filter((p) => p.target === n.id).map((p) => p.name)}
      />
    );
  };
  const edges = state?.edges ?? [];
  return (
    <div className="overflow-x-auto pb-1">
      <svg
        width={layout.width}
        height={layout.height}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="mx-auto block h-auto max-w-full"
        role="img"
        aria-label={`${spec?.label ?? "diagram"}: ${nodes.map((n) => n.label ?? n.id).join(", ")}`}
      >
        <AnimatePresence initial={false}>{regions.map(box)}</AnimatePresence>
        <AnimatePresence initial={false}>
          {edges.map((e) => {
            const from = layout.boxes.get(e.source);
            const to = layout.boxes.get(e.target);
            if (!from || !to || !byId.has(e.source) || !byId.has(e.target)) return null;
            return (
              <ArrowShape
                key={arrowKey(e)}
                edge={e}
                from={from}
                to={to}
                fromHeader={layout.headers.get(e.source) ?? 0}
                toHeader={layout.headers.get(e.target) ?? 0}
                shift={edges.some((r) => r.source === e.target && r.target === e.source) ? (e.source < e.target ? -6 : 6) : 0}
                others={leaves.filter((n) => n.id !== e.source && n.id !== e.target).map((n) => layout.boxes.get(n.id)).filter((r): r is Rect => !!r)}
                role={edgeRole(e)}
              />
            );
          })}
        </AnimatePresence>
        <AnimatePresence initial={false}>{leaves.map(box)}</AnimatePresence>
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// chart: lines over a shared x axis
// ---------------------------------------------------------------------------

// One colour per line, in order. Literal class names, so Tailwind keeps them.
const LINE_COLOURS = [
  { stroke: "stroke-viz-pointer", fill: "fill-viz-pointer" },
  { stroke: "stroke-viz-compare", fill: "fill-viz-compare" },
  { stroke: "stroke-viz-swap", fill: "fill-viz-swap" },
  { stroke: "stroke-viz-found", fill: "fill-viz-found" },
  { stroke: "stroke-viz-current", fill: "fill-viz-current" },
  { stroke: "stroke-secondary-bright", fill: "fill-secondary-bright" },
];

const W = 600;
const H = 300;
const M = { left: 52, right: 96, top: 18, bottom: 40 };

export const ChartView: React.FC<RendererProps> = ({ state, highlights, pointers, spec, history }) => {
  const log = spec?.scale === "log";
  const frame = React.useMemo(
    () => chartFrame(history ?? [state], log),
    // Fixed for the scene, so the axes never rescale between steps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history, log],
  );
  const series = state?.series ?? [];
  if (frame.x.length === 0 || (series.length === 0 && (history ?? []).every((s) => !s?.series?.length))) {
    return <Empty>empty chart</Empty>;
  }
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const xAt = (i: number) => M.left + (frame.x.length === 1 ? plotW / 2 : (i * plotW) / (frame.x.length - 1));
  const yAt = (v: number) => M.top + plotH * (1 - yFraction(frame, v));
  // Colour by the line's place in the whole scene, so it keeps its colour when others come and go.
  const order: string[] = [];
  for (const s of history ?? [state]) for (const line of s?.series ?? []) if (!order.includes(line.name)) order.push(line.name);
  const colour = (name: string) => LINE_COLOURS[Math.max(0, order.indexOf(name)) % LINE_COLOURS.length];
  const lineRoles = new Map(series.map((s) => [s.name, roleOf(highlights, s.name)]));
  const anyLine = [...lineRoles.values()].some(Boolean);
  const points = highlights
    .map((h) => ({ h, at: parsePoint(h.target, series) }))
    .filter((p): p is { h: (typeof highlights)[number]; at: { name: string; index: number } } => p.at !== null);
  const columns = highlights.filter((h) => /^\d+$/.test(h.target) && !series.some((s) => s.name === h.target) && Number(h.target) < frame.x.length);
  const xPointers = pointers.filter((p) => /^\d+$/.test(p.target) && Number(p.target) < frame.x.length);
  // End labels, nudged apart so two lines ending close together stay readable.
  const ends = series
    .filter((s) => s.values.length > 0)
    .map((s) => ({ name: s.name, y: yAt(Number(s.values[s.values.length - 1])), x: xAt(s.values.length - 1) }))
    .sort((a, b) => b.y - a.y);
  // Keep end labels off the x axis, and 14px apart, nudging upwards.
  for (let i = 0; i < ends.length; i++) {
    const floor = i === 0 ? M.top + plotH - 8 : ends[i - 1].y - 14;
    ends[i].y = Math.min(ends[i].y, floor);
  }

  return (
    <div className="overflow-x-auto pb-1">
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="mx-auto block h-auto max-w-full"
        role="img"
        aria-label={`${spec?.label ?? "chart"}: ${series.map((s) => `${s.name} reaches ${s.values[s.values.length - 1] ?? "nothing yet"}`).join("; ")}`}
      >
        {/* Grid and axes */}
        {frame.ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={M.left + plotW} y1={yAt(t)} y2={yAt(t)} className="stroke-ink/10" />
            <text x={M.left - 8} y={yAt(t)} dy="0.35em" textAnchor="end" className="fill-muted-foreground font-mono text-[11px]">
              {tickLabel(t)}
            </text>
          </g>
        ))}
        <line x1={M.left} x2={M.left + plotW} y1={M.top + plotH} y2={M.top + plotH} className="stroke-ink/30" />
        {frame.x.map((x, i) => {
          const every = Math.ceil(frame.x.length / 12);
          return i % every === 0 || i === frame.x.length - 1 ? (
            <text key={i} x={xAt(i)} y={M.top + plotH + 16} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
              {x}
            </text>
          ) : null;
        })}
        {log && (
          <text x={M.left} y={M.top - 6} className="fill-muted-foreground text-[10px]">
            log scale
          </text>
        )}
        {/* Highlighted x positions and pointers */}
        {columns.map((h) => (
          <line key={`col-${h.target}-${h.role}`} x1={xAt(Number(h.target))} x2={xAt(Number(h.target))} y1={M.top} y2={M.top + plotH} className={ROLE_SVG[h.role].edge} strokeWidth={2} strokeDasharray="4 4" />
        ))}
        {xPointers.map((p) => (
          <g key={`ptr-${p.name}`}>
            <line x1={xAt(Number(p.target))} x2={xAt(Number(p.target))} y1={M.top} y2={M.top + plotH} className="stroke-viz-pointer/60" strokeDasharray="2 4" />
            <text x={xAt(Number(p.target))} y={M.top + plotH + 30} textAnchor="middle" className="fill-viz-pointer font-mono text-[11px] font-bold">
              {p.name} ▴
            </text>
          </g>
        ))}
        {/* Lines */}
        {series.map((s) => {
          const role = lineRoles.get(s.name) ?? null;
          const c = colour(s.name);
          const d = s.values.map((v, i) => `${i ? "L" : "M"}${xAt(i)},${yAt(Number(v))}`).join(" ");
          return (
            <g key={s.name} className={cn("transition-opacity duration-300", anyLine && !role && "opacity-35")}>
              <path d={d} className={cn("fill-none", c.stroke)} strokeWidth={role ? 3.5 : 2.25} strokeLinejoin="round" strokeLinecap="round" />
              {s.values.map((v, i) => (
                <circle key={i} cx={xAt(i)} cy={yAt(Number(v))} r={2.5} className={c.fill} />
              ))}
            </g>
          );
        })}
        {ends.map((e) => (
          <text key={`end-${e.name}`} x={e.x + 8} y={e.y} dy="0.35em" className={cn("font-mono text-[12px] font-semibold", colour(e.name).fill, anyLine && !lineRoles.get(e.name) && "opacity-35")}>
            {e.name}
          </text>
        ))}
        {/* Highlighted points */}
        {points.map(({ h, at }) => {
          const line = series.find((s) => s.name === at.name)!;
          const cx = xAt(at.index);
          const cy = yAt(Number(line.values[at.index]));
          return (
            <g key={`pt-${h.target}-${h.role}`}>
              <circle cx={cx} cy={cy} r={6.5} className={cn("fill-popover", ROLE_SVG[h.role].edge)} strokeWidth={2.5} />
              {/* Left of the point: the line's name sits to the right of its end. */}
              <text x={cx - 11} y={cy - 9} textAnchor="end" className="fill-foreground stroke-popover font-mono text-[11px] font-bold" strokeWidth={4} paintOrder="stroke">
                {h.label ?? line.values[at.index]}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
