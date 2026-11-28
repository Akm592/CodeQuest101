// Plots for the DBSCAN & Hierarchical page: the cluster scatter (with core,
// border and noise points and ε-discs), the k-distance curve, and the
// dendrogram with its cut line.

import * as React from "react";

import { dendroLayout, type Merge, type Point, type PointKind } from "../../../lib/ml/clustering";
import { C } from "../colors";
import { Plot } from "../shared";
import { clusterColor } from "./clusterColors";

const TICKS = [0, 2, 4, 6, 8, 10];

const Cross: React.FC<{ x: number; y: number; r?: number }> = ({ x, y, r = 3.2 }) => (
  <path d={`M${x - r},${y - r} L${x + r},${y + r} M${x + r},${y - r} L${x - r},${y + r}`} stroke={C.muted} strokeWidth={1.6} strokeLinecap="round" />
);

export const ClusterPlot: React.FC<{
  points: readonly Point[];
  /** Cluster per point, −1 for noise. */
  labels: readonly number[];
  kinds?: readonly (PointKind | "unvisited")[];
  /** Precomputed colours, instead of colouring by label. */
  colors?: readonly string[];
  eps?: number;
  /** Draw a faint ε-disc around every core point. */
  discs?: boolean;
  /** The point being looked at, with its ε-circle. */
  current?: number;
  near?: readonly number[];
  queue?: readonly number[];
  /** A segment to draw, such as the distance a merge used. */
  segment?: { from: Point; to: Point; text: string } | null;
  numbered?: boolean;
  onPick?: (p: Point) => void;
  label: string;
  size?: number;
}> = ({ points, labels, kinds, colors, eps = 0, discs, current = -1, near = [], queue = [], segment, numbered, onPick, label, size = 440 }) => {
  const nearSet = new Set(near);
  const queued = new Set(queue);
  return (
    <Plot xDomain={[0, 10]} yDomain={[0, 10]} ticks={TICKS} width={size} height={size} label={label} onPick={onPick}>
      {(s) => {
        const r = s.x(eps) - s.x(0);
        const color = (i: number) => colors?.[i] ?? (kinds?.[i] === "unvisited" ? C.idle : clusterColor(labels[i]));
        return (
          <>
            {discs && eps > 0 && (
              <g opacity={0.13}>
                {points.map((p, i) => (kinds?.[i] === "core" ? <circle key={`d${i}`} cx={s.x(p.x)} cy={s.y(p.y)} r={r} fill={color(i)} /> : null))}
              </g>
            )}
            {current >= 0 && points[current] && (
              <>
                {near.map((j) =>
                  j === current ? null : (
                    <line key={`n${j}`} x1={s.x(points[current].x)} y1={s.y(points[current].y)} x2={s.x(points[j].x)} y2={s.y(points[j].y)} stroke={C.fg} strokeOpacity={0.35} strokeWidth={1} />
                  ),
                )}
                <circle cx={s.x(points[current].x)} cy={s.y(points[current].y)} r={r} fill={C.fg} fillOpacity={0.05} stroke={C.fg} strokeOpacity={0.7} strokeWidth={1.5} strokeDasharray="5 4" />
              </>
            )}
            {segment && (
              <g>
                <line x1={s.x(segment.from.x)} y1={s.y(segment.from.y)} x2={s.x(segment.to.x)} y2={s.y(segment.to.y)} stroke={C.fg} strokeWidth={2} strokeDasharray="5 3" />
                {(() => {
                  // Label the segment beside its midpoint, pushed off the line so it clears the points.
                  const x1 = s.x(segment.from.x);
                  const y1 = s.y(segment.from.y);
                  const x2 = s.x(segment.to.x);
                  const y2 = s.y(segment.to.y);
                  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
                  const nx = -(y2 - y1) / len;
                  const ny = (x2 - x1) / len;
                  const side = ny > 0 ? -1 : 1;
                  return (
                    <text
                      x={(x1 + x2) / 2 + nx * 16 * side}
                      y={(y1 + y2) / 2 + ny * 16 * side + 4}
                      fontSize={12}
                      fontWeight={600}
                      textAnchor="middle"
                      fill={C.fg}
                      stroke="hsl(var(--background))"
                      strokeWidth={4}
                      paintOrder="stroke"
                    >
                      {segment.text}
                    </text>
                  );
                })()}
              </g>
            )}
            {points.map((p, i) => {
              const kind = kinds?.[i];
              const x = s.x(p.x);
              const y = s.y(p.y);
              const ring = queued.has(i) ? (
                <circle cx={x} cy={y} r={8.5} fill="none" stroke={C.amber} strokeWidth={1.6} strokeDasharray="3 2" />
              ) : i === current ? (
                <circle cx={x} cy={y} r={9} fill="none" stroke={C.fg} strokeWidth={2} />
              ) : null;
              let dot: React.ReactNode;
              if (kind === "noise" || (!kinds && labels[i] < 0 && !colors)) dot = <Cross x={x} y={y} />;
              else if (kind === "unvisited") dot = <circle cx={x} cy={y} r={3.6} fill={C.idle} opacity={nearSet.has(i) ? 1 : 0.75} />;
              else if (kind === "border") dot = <circle cx={x} cy={y} r={3.4} fill="hsl(var(--background))" stroke={color(i)} strokeWidth={2} />;
              else dot = <circle cx={x} cy={y} r={numbered ? 7 : 4.6} fill={color(i)} stroke="hsl(var(--background))" strokeWidth={1} />;
              return (
                <g key={i}>
                  {ring}
                  {dot}
                  {numbered && (
                    <text x={x} y={y + 3.5} fontSize={9.5} textAnchor="middle" fill="hsl(var(--background))" fontWeight={700}>
                      {i + 1}
                    </text>
                  )}
                  <title>
                    {`Point ${i + 1} (${p.x}, ${p.y})`}
                    {kind && kind !== "unvisited" ? `: ${kind}` : ""}
                    {labels[i] >= 0 && kind !== "unvisited" && !colors ? `, cluster ${labels[i] + 1}` : ""}
                  </title>
                </g>
              );
            })}
          </>
        );
      }}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

/** Every point's distance to its k-th nearest neighbour, sorted; the ε line cuts off the points that can't be core. */
export const KDistancePlot: React.FC<{ values: readonly number[]; eps: number; k: number; onPickEps?: (e: number) => void }> = ({ values, eps, k, onPickEps }) => {
  const top = Math.max(1.6, Math.ceil(Math.max(...values, eps) * 2.2) / 2);
  const n = values.length;
  const yTicks = Array.from({ length: Math.floor(top / 0.5) + 1 }, (_, i) => i * 0.5);
  return (
    <Plot
      xDomain={[0, Math.max(1, n - 1)]}
      yDomain={[0, top]}
      ticks={[0, Math.round(n / 2), n - 1]}
      yTicks={yTicks}
      width={440}
      height={300}
      label={`Distance from each point to its ${k}th nearest neighbour, sorted from small to large, with ε = ${eps.toFixed(2)} drawn across`}
      onPick={onPickEps ? (p) => onPickEps(p.y) : undefined}
    >
      {(s) => {
        const d = values.map((v, i) => `${i ? "L" : "M"}${s.x(i).toFixed(1)},${s.y(Math.min(v, top)).toFixed(1)}`).join("");
        return (
          <>
            <rect x={s.x(0)} y={s.y(top)} width={s.x(n - 1) - s.x(0)} height={s.y(Math.min(eps, top)) - s.y(top)} fill={C.red} fillOpacity={0.06} />
            <path d={d} fill="none" stroke={C.teal} strokeWidth={2} />
            {values.map((v, i) => (v > eps ? <circle key={i} cx={s.x(i)} cy={s.y(Math.min(v, top))} r={2.4} fill={C.red} /> : null))}
            <line x1={s.x(0)} x2={s.x(n - 1)} y1={s.y(eps)} y2={s.y(eps)} stroke={C.fg} strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={s.x(0) + 6} y={s.y(eps) - 6} fontSize={11} fill={C.fg}>
              ε = {eps.toFixed(2)}
            </text>
            <text x={s.x(n - 1) - 4} y={s.y(top) + 14} fontSize={10} fill={C.redText} textAnchor="end">
              above the line: not core
            </text>
          </>
        );
      }}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

/** The dendrogram: one ⊓-shaped link per merge, at the merge's height. */
export const Dendrogram: React.FC<{
  n: number;
  merges: readonly Merge[];
  /** How many merges to draw (the stepper grows the tree). */
  shown: number;
  /** Cut height, or null for no cut line. */
  cut: number | null;
  leafColors: readonly string[];
  onPickHeight?: (h: number) => void;
  label: string;
  leafLabels?: boolean;
}> = ({ n, merges, shown, cut, leafColors, onPickHeight, label, leafLabels = true }) => {
  const layout = React.useMemo(() => dendroLayout(n, merges), [n, merges]);
  const top = Math.max(1, ...merges.map((m) => m.height)) * 1.08;
  const step = top > 8 ? 2 : top > 4 ? 1 : 0.5;
  const yTicks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => +(i * step).toFixed(2));
  // Colour a link when everything under it falls in one cluster of the cut.
  const colorOf = React.useMemo(() => {
    const col: string[] = [];
    for (let i = 0; i < n; i++) col[i] = leafColors[i] ?? C.idle;
    merges.forEach((m, i) => {
      const a = col[m.a];
      const b = col[m.b];
      col[n + i] = cut !== null && m.height <= cut && a === b ? a : C.muted;
    });
    return col;
  }, [n, merges, leafColors, cut]);
  const yOf = (id: number) => (id < n ? 0 : merges[id - n].height);
  return (
    <Plot
      xDomain={[-0.7, Math.max(n - 0.3, 0.3)]}
      yDomain={[-top * 0.12, top]}
      ticks={[]}
      yTicks={yTicks}
      width={520}
      height={300}
      label={label}
      onPick={onPickHeight ? (p) => onPickHeight(p.y) : undefined}
    >
      {(s) => (
        <>
          {merges.slice(0, shown).map((m, i) => {
            const h = m.height;
            const xa = s.x(layout.x[m.a]);
            const xb = s.x(layout.x[m.b]);
            const isLast = i === shown - 1;
            return (
              <path
                key={i}
                d={`M${xa},${s.y(yOf(m.a))} V${s.y(h)} H${xb} V${s.y(yOf(m.b))}`}
                fill="none"
                stroke={isLast && cut === null ? C.fg : colorOf[n + i]}
                strokeWidth={isLast && cut === null ? 2.6 : 1.8}
              />
            );
          })}
          {leafLabels &&
            layout.order.map((leaf) => (
              <g key={leaf}>
                <circle cx={s.x(layout.x[leaf])} cy={s.y(0)} r={n > 30 ? 1.8 : 4} fill={leafColors[leaf] ?? C.idle} />
                {n <= 30 && (
                  <text x={s.x(layout.x[leaf])} y={s.y(-top * 0.08) + 4} fontSize={10} textAnchor="middle" fill={C.muted}>
                    {leaf + 1}
                  </text>
                )}
              </g>
            ))}
          {cut !== null && (
            <g>
              <line x1={s.x(-0.7)} x2={s.x(n - 0.3)} y1={s.y(cut)} y2={s.y(cut)} stroke={C.red} strokeWidth={1.6} strokeDasharray="6 4" />
              <text x={s.x(n - 0.3) - 4} y={s.y(cut) - 6} fontSize={11} fill={C.redText} textAnchor="end">
                cut at {cut.toFixed(2)}
              </text>
            </g>
          )}
        </>
      )}
    </Plot>
  );
};
