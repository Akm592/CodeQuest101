// Renderers for ideas rather than data: concept diagrams, message sequences,
// neural networks, timelines and line charts.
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
import { largestWeight, NEURON_R, networkLayout, weightWidth } from "../../lib/scene/network";
import { MAX_MESSAGES, messageIndex, SELF_LOOP, sequenceLayout } from "../../lib/scene/sequence";
import { timelineFrame } from "../../lib/scene/timeline";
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
          textAnchor={route.anchor}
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

// ---------------------------------------------------------------------------
// sequence: actors' lifelines, messages going down in time order
// ---------------------------------------------------------------------------

const Arrowhead: React.FC<{ x: number; y: number; dir: 1 | -1; className: string }> = ({ x, y, dir, className }) => (
  <polygon points={`${x},${y} ${x - dir * 10},${y - 5} ${x - dir * 10},${y + 5}`} className={className} />
);

export const SequenceView: React.FC<RendererProps> = ({ state, highlights, pointers, spec, history }) => {
  const layout = React.useMemo(
    () => sequenceLayout(history ?? [state]),
    // The layout belongs to the scene, not the step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history],
  );
  const actors = (state?.nodes ?? []).filter((n) => layout.x.has(n.id));
  if (actors.length === 0) return <Empty>no actors yet</Empty>;
  const present = new Set(actors.map((a) => a.id));
  const messages = (state?.edges ?? []).slice(0, MAX_MESSAGES);
  const messageRole = (i: number) => {
    const roles = highlights.filter((h) => messageIndex(h.target) === i).map((h) => h.role);
    return PRIORITY.find((r) => roles.includes(r)) ?? null;
  };
  const top = layout.boxTop;
  return (
    <div className="overflow-x-auto pb-1">
      <svg
        width={layout.width}
        height={layout.height}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="mx-auto block h-auto max-w-full"
        role="img"
        aria-label={`${spec?.label ?? "sequence"}: ${messages.map((m) => `${m.source} to ${m.target}${m.weight ? `: ${m.weight}` : ""}`).join("; ") || "no messages yet"}`}
      >
        {/* Lifelines */}
        {actors.map((a) => {
          const x = layout.x.get(a.id)!;
          return <line key={`life-${a.id}`} x1={x} x2={x} y1={top + layout.boxH} y2={layout.lifelineEnd} className="stroke-ink/25" strokeDasharray="4 5" strokeWidth={1.5} />;
        })}
        {/* Messages, one row each, in the order they were sent */}
        <AnimatePresence initial={false}>
          {messages.map((m, i) => {
            if (!present.has(m.source) || !present.has(m.target)) return null;
            const role = messageRole(i);
            const svg = ROLE_SVG[role ?? "none"];
            const y = layout.rowY(i);
            const x1 = layout.x.get(m.source)!;
            const x2 = layout.x.get(m.target)!;
            const stroke = role ? svg.edge : "stroke-ink/55";
            const head = role ? svg.arrow : "fill-ink/55";
            const tag = tagOf(highlights, `#${i}`);
            const text = "fill-foreground stroke-popover text-[11px] font-medium";
            if (x1 === x2) {
              const { w, h } = SELF_LOOP;
              return (
                <motion.g key={`m${i}`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                  <path d={`M${x1},${y} h${w} v${h} H${x1 + 11}`} className={cn("fill-none", stroke)} strokeWidth={role ? 2.75 : 1.75} />
                  <Arrowhead x={x1 + 1} y={y + h} dir={-1} className={head} />
                  {m.weight && (
                    <text x={x1 + w + 8} y={y + h / 2 + 4} className={text} strokeWidth={4} paintOrder="stroke">
                      {m.weight}
                    </text>
                  )}
                  {tag && (
                    <text x={x1 + w + 8} y={y + h + 14} className="fill-viz-compare stroke-popover text-[10px]" strokeWidth={4} paintOrder="stroke">
                      {tag}
                    </text>
                  )}
                </motion.g>
              );
            }
            const dir = x2 > x1 ? 1 : -1;
            return (
              <motion.g key={`m${i}`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <motion.line
                  x1={x1}
                  x2={x2 - dir * 11}
                  y1={y}
                  y2={y}
                  className={cn(stroke, "transition-colors duration-300")}
                  strokeWidth={role ? 2.75 : 1.75}
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                />
                <Arrowhead x={x2 - dir * 1} y={y} dir={dir} className={head} />
                {m.weight && (
                  <text x={(x1 + x2) / 2} y={y - 7} textAnchor="middle" className={text} strokeWidth={4} paintOrder="stroke">
                    {m.weight}
                  </text>
                )}
                {tag && (
                  <text x={(x1 + x2) / 2} y={y + 15} textAnchor="middle" className="fill-viz-compare stroke-popover text-[10px]" strokeWidth={4} paintOrder="stroke">
                    {tag}
                  </text>
                )}
              </motion.g>
            );
          })}
        </AnimatePresence>
        {/* Actors on top of their lifelines */}
        {actors.map((a) => {
          const x = layout.x.get(a.id)!;
          const w = layout.boxW.get(a.id)!;
          const role = roleOf(highlights, a.id);
          const names = pointers.filter((p) => p.target === a.id).map((p) => p.name);
          return (
            <g key={`actor-${a.id}`}>
              <rect x={x - w / 2} y={top} width={w} height={layout.boxH} rx={10} className="fill-popover" />
              <rect
                x={x - w / 2}
                y={top}
                width={w}
                height={layout.boxH}
                rx={10}
                className={cn("transition-colors duration-300", role ? ROLE_SVG[role].node : "fill-ink/[0.04] stroke-ink/35")}
                strokeWidth={role ? 2.5 : 1.5}
              />
              <text x={x} y={top + 23} textAnchor="middle" className="fill-foreground text-[13px] font-semibold">
                {a.label ?? a.id}
              </text>
              {a.value && (
                <motion.text
                  key={a.value}
                  x={x}
                  y={top + 40}
                  textAnchor="middle"
                  className="fill-muted-foreground font-mono text-[11px]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.3 }}
                >
                  {a.value}
                </motion.text>
              )}
              {names.length > 0 && (
                <text x={x + w / 2 - 6} y={top + layout.boxH + 14} textAnchor="end" className="fill-viz-pointer font-mono text-[11px] font-bold">
                  ▴ {names.join(", ")}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// network: layers of neurons, weighted connections
// ---------------------------------------------------------------------------

export const NetworkView: React.FC<RendererProps> = ({ state, highlights, pointers, spec, history }) => {
  const layout = React.useMemo(
    () => networkLayout(history ?? [state]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history],
  );
  const largest = React.useMemo(
    () => largestWeight(history ?? [state]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history],
  );
  const nodes = new Map((state?.nodes ?? []).map((n) => [n.id, n]));
  const present = layout.layers.filter((l) => nodes.has(l));
  if (present.length === 0) return <Empty>no layers yet</Empty>;
  const edges = (state?.edges ?? []).filter((e) => layout.pos.has(e.source) && layout.pos.has(e.target) && nodes.has(e.source) && nodes.has(e.target));
  // Every weight's number would bury the picture; show them only on a small network, or where the step points.
  const showAll = edges.length <= 6;
  const top = Math.min(...[...layout.pos.values()].map((p) => p.y)) - NEURON_R;
  const bottom = Math.max(...[...layout.pos.values()].map((p) => p.y)) + NEURON_R;
  return (
    <div className="overflow-x-auto pb-1">
      <svg
        width={layout.width}
        height={layout.height}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="mx-auto block h-auto max-w-full"
        role="img"
        aria-label={`${spec?.label ?? "network"}: layers ${present.map((l) => `${nodes.get(l)?.label ?? l} (${layout.neurons.get(l)!.filter((n) => nodes.has(n)).length})`).join(", ")}`}
      >
        {/* Layer columns and names */}
        {present.map((l) => {
          const x = layout.columnX.get(l)!;
          const role = roleOf(highlights, l);
          return (
            <g key={`layer-${l}`}>
              {role && <rect x={x - NEURON_R - 12} y={top - 10} width={2 * NEURON_R + 24} height={bottom - top + 20} rx={16} className={cn(ROLE_SVG[role].node, "transition-colors duration-300")} strokeWidth={1.5} />}
              <text x={x} y={18} textAnchor="middle" className="fill-muted-foreground text-[12px] font-semibold">
                {nodes.get(l)?.label ?? l}
              </text>
            </g>
          );
        })}
        {/* Connections */}
        {edges.map((e) => {
          const a = layout.pos.get(e.source)!;
          const b = layout.pos.get(e.target)!;
          const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const ux = (b.x - a.x) / len;
          const uy = (b.y - a.y) / len;
          const role = roleOf(highlights, arrowKey(e));
          const negative = Number(e.weight) < 0;
          const lx = a.x + (b.x - a.x) * 0.38;
          const ly = a.y + (b.y - a.y) * 0.38;
          return (
            <g key={arrowKey(e)}>
              <line
                x1={a.x + ux * NEURON_R}
                y1={a.y + uy * NEURON_R}
                x2={b.x - ux * NEURON_R}
                y2={b.y - uy * NEURON_R}
                className={cn("transition-all duration-300", role ? ROLE_SVG[role].edge : "stroke-ink/30")}
                strokeWidth={role ? Math.max(2.5, weightWidth(e.weight, largest)) : weightWidth(e.weight, largest)}
                strokeDasharray={negative ? "5 4" : undefined}
              />
              {e.weight && (showAll || role) && (
                <text x={lx} y={ly - 4} textAnchor="middle" className="fill-foreground stroke-popover font-mono text-[10px] font-medium" strokeWidth={4} paintOrder="stroke">
                  {e.weight}
                </text>
              )}
            </g>
          );
        })}
        {/* Neurons */}
        {[...layout.pos].map(([id, p]) => {
          const n = nodes.get(id);
          if (!n) return null;
          const role = roleOf(highlights, id);
          const names = pointers.filter((x) => x.target === id).map((x) => x.name);
          const tag = tagOf(highlights, id);
          return (
            <g key={id}>
              <circle cx={p.x} cy={p.y} r={NEURON_R} className="fill-popover" />
              <circle cx={p.x} cy={p.y} r={NEURON_R} className={cn("transition-colors duration-300", role ? ROLE_SVG[role].node : "fill-ink/[0.04] stroke-ink/40")} strokeWidth={role ? 2.5 : 1.5} />
              {n.value !== undefined && (
                <motion.text key={n.value} x={p.x} y={p.y} dy="0.35em" textAnchor="middle" className="fill-foreground font-mono text-[11px] font-semibold" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
                  {n.value}
                </motion.text>
              )}
              {n.label && (
                <text x={p.x} y={p.y + NEURON_R + 13} textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">
                  {n.label}
                </text>
              )}
              {names.length > 0 && (
                <text x={p.x} y={p.y - NEURON_R - 5} textAnchor="middle" className="fill-viz-pointer stroke-popover font-mono text-[11px] font-bold" strokeWidth={4} paintOrder="stroke">
                  {names.join(", ")} ▾
                </text>
              )}
              {tag && (
                <text x={p.x + NEURON_R + 4} y={p.y - NEURON_R + 4} className="fill-viz-compare stroke-popover text-[10px]" strokeWidth={4} paintOrder="stroke">
                  {tag}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// timeline: lanes over a time axis, spans as bars
// ---------------------------------------------------------------------------

// Span colours: one per lane, or on a single lane one per label, so P1 keeps its colour.
const SPAN_COLOURS = [
  "fill-viz-pointer/25 stroke-viz-pointer/70",
  "fill-viz-compare/25 stroke-viz-compare/70",
  "fill-viz-found/25 stroke-viz-found/70",
  "fill-viz-current/25 stroke-viz-current/70",
  "fill-viz-swap/25 stroke-viz-swap/70",
  "fill-secondary-bright/25 stroke-secondary-bright/70",
];

export const TimelineView: React.FC<RendererProps> = ({ state, highlights, pointers, spec, history }) => {
  const frame = React.useMemo(
    () => timelineFrame(history ?? [state]),
    // Fixed for the scene: the spans set the axis; a "now" past them is drawn at the end.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history],
  );
  const spans = state?.spans ?? [];
  if (frame.lanes.length === 0) return <Empty>empty timeline</Empty>;
  const top = frame.laneY(frame.lanes[0]);
  const bottom = top + frame.lanes.length * frame.laneH;
  const clampX = (t: number) => Math.min(frame.x(frame.max), Math.max(frame.x(frame.min), frame.x(t)));
  return (
    <div className="overflow-x-auto pb-1">
      <svg
        width={frame.width}
        height={frame.height}
        viewBox={`0 0 ${frame.width} ${frame.height}`}
        className="mx-auto block h-auto max-w-full"
        role="img"
        aria-label={`${spec?.label ?? "timeline"}: ${spans.map((s) => `${s.label ?? s.lane} on ${s.lane} from ${s.start} to ${s.end}`).join("; ") || "nothing yet"}`}
      >
        {/* Lanes */}
        {frame.lanes.map((lane, i) => {
          const y = frame.laneY(lane);
          const role = roleOf(highlights, lane);
          return (
            <g key={`lane-${lane}`}>
              <rect x={frame.x(frame.min)} y={y} width={frame.x(frame.max) - frame.x(frame.min)} height={frame.laneH} rx={role ? 8 : 0} className={cn(i % 2 ? "fill-ink/[0.03]" : "fill-transparent", role && ROLE_SVG[role].edge, "transition-colors duration-300")} strokeWidth={role ? 2 : 0} />
              <text x={frame.x(frame.min) - 10} y={y + frame.laneH / 2} dy="0.35em" textAnchor="end" className={cn("font-mono text-[12px]", role ? "fill-foreground font-bold" : "fill-muted-foreground")}>
                {lane}
              </text>
            </g>
          );
        })}
        {/* Axis */}
        {frame.ticks.map((t) => (
          <g key={`tick-${t}`}>
            <line x1={frame.x(t)} x2={frame.x(t)} y1={top} y2={bottom} className="stroke-ink/10" />
            <text x={frame.x(t)} y={bottom + 16} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
              {tickLabel(t)}
            </text>
          </g>
        ))}
        <line x1={frame.x(frame.min)} x2={frame.x(frame.max)} y1={bottom} y2={bottom} className="stroke-ink/30" />
        {/* Spans */}
        {spans.map((s, i) => {
          if (!frame.lanes.includes(s.lane)) return null;
          const x1 = clampX(s.start);
          const x2 = clampX(s.end);
          const y = frame.laneY(s.lane) + 6;
          const h = frame.laneH - 12;
          const role = PRIORITY.find((r) => highlights.some((hl) => hl.target === `#${i}` && hl.role === r)) ?? null;
          // Several lanes (one per process): a lane keeps one colour. One lane ("CPU"): colour by what runs.
          const key = frame.lanes.length > 1 ? frame.lanes.indexOf(s.lane) : frame.labels.indexOf(s.label ?? "");
          const colour = SPAN_COLOURS[Math.max(0, key) % SPAN_COLOURS.length];
          const tag = tagOf(highlights, `#${i}`);
          const fits = s.label && (s.label.length * 6.6 + 8 <= x2 - x1);
          return (
            <g key={`span-${i}`}>
              <motion.rect
                x={x1}
                y={y}
                height={h}
                rx={6}
                initial={{ width: 0 }}
                animate={{ width: Math.max(2, x2 - x1) }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className={cn(colour, role && ROLE_SVG[role].edge, "transition-colors duration-300")}
                strokeWidth={role ? 2.75 : 1.25}
              />
              {s.label && (
                <text
                  x={fits ? (x1 + x2) / 2 : x2 + 4}
                  y={y + h / 2}
                  dy="0.35em"
                  textAnchor={fits ? "middle" : "start"}
                  className="fill-foreground stroke-popover font-mono text-[11px] font-semibold"
                  strokeWidth={fits ? 0 : 4}
                  paintOrder="stroke"
                >
                  {s.label}
                </text>
              )}
              {tag && (
                <text x={(x1 + x2) / 2} y={y - 2} textAnchor="middle" className="fill-viz-compare stroke-popover text-[10px]" strokeWidth={4} paintOrder="stroke">
                  {tag}
                </text>
              )}
            </g>
          );
        })}
        {/* "now" and other moments */}
        {pointers.map((p) => {
          const t = Number(p.target);
          if (!Number.isFinite(t)) return null;
          const x = clampX(t);
          return (
            <g key={`ptr-${p.name}`}>
              <line x1={x} x2={x} y1={top - 6} y2={bottom} className="stroke-viz-pointer" strokeWidth={2} strokeDasharray="4 3" />
              <text x={x} y={top - 10} textAnchor="middle" className="fill-viz-pointer font-mono text-[11px] font-bold">
                {p.name} ▾
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
