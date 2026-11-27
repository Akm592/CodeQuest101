// Plots for the Overfitting page: data with fitted curves, error charts on a
// log scale, coefficient bars, and the cross-validation fold strip and table.

import * as React from "react";

import { evalAt, type Poly, trueCurve } from "../../../lib/ml/overfitting";
import type { Point } from "../../../lib/ml/random";
import { cn } from "../../../lib/utils";
import { C, CLUSTER } from "../colors";
import { Plot, type Scale } from "../shared";

const Y: [number, number] = [-1.9, 1.9];

const curvePath = (s: Scale, f: (x: number) => number) =>
  Array.from({ length: 241 }, (_, i) => {
    const x = i / 240;
    const y = Math.max(-50, Math.min(50, f(x)));
    return `${i ? "L" : "M"}${s.x(x).toFixed(1)},${s.y(y).toFixed(1)}`;
  }).join(" ");

export const CurvePlot: React.FC<{
  train: Point[];
  valid?: Point[];
  fit?: Poly | null;
  /** Faint extra fits, e.g. one per resampled training set. */
  ghosts?: Poly[];
  /** A curve given by its values on an even grid over [0, 1]. */
  mean?: number[];
  highlight?: (i: number) => boolean;
  /** Per-point colour, e.g. by cross-validation fold. */
  pointColor?: (i: number) => string;
  showTruth?: boolean;
  label: string;
  height?: number;
}> = ({ train, valid, fit, ghosts, mean, highlight, pointColor, showTruth = true, label, height = 340 }) => (
  <Plot xDomain={[0, 1]} yDomain={Y} ticks={[0, 0.25, 0.5, 0.75, 1]} yTicks={[-1, 0, 1]} width={520} height={height} label={label}>
    {(s) => (
      <>
        {showTruth && <path d={curvePath(s, trueCurve)} fill="none" stroke={C.muted} strokeWidth={2} strokeDasharray="6 5" />}
        {ghosts?.map((g, i) => <path key={i} d={curvePath(s, (x) => evalAt(g, x))} fill="none" stroke={C.violet} strokeOpacity={0.3} strokeWidth={1.3} />)}
        {mean && (
          <path
            d={mean.map((v, i) => `${i ? "L" : "M"}${s.x(i / (mean.length - 1)).toFixed(1)},${s.y(Math.max(-50, Math.min(50, v))).toFixed(1)}`).join(" ")}
            fill="none"
            stroke={C.amber}
            strokeWidth={3}
          />
        )}
        {fit && <path d={curvePath(s, (x) => evalAt(fit, x))} fill="none" stroke={C.violet} strokeWidth={3} />}
        {valid?.map((p, i) => <circle key={`v${i}`} cx={s.x(p.x)} cy={s.y(p.y)} r={4.5} fill="none" stroke={C.amber} strokeWidth={1.8} />)}
        {train.map((p, i) => (
          <circle key={i} cx={s.x(p.x)} cy={s.y(p.y)} r={highlight?.(i) ? 7 : 5} fill={pointColor?.(i) ?? C.teal} stroke={highlight?.(i) ? C.fg : "hsl(var(--background))"} strokeWidth={highlight?.(i) ? 2 : 1.3} />
        ))}
      </>
    )}
  </Plot>
);

// ---------------------------------------------------------------------------

export interface Series {
  label: string;
  tone: string;
  values: number[];
  dashed?: boolean;
}

/** Lines over evenly spaced x positions, with y on a log scale. */
export const LogChart: React.FC<{
  series: Series[];
  xLabels: string[];
  /** Show only every n-th x label. */
  labelEvery?: number;
  marker?: number;
  floor?: { value: number; label: string };
  yRange: [number, number];
  xTitle: string;
  label: string;
  width?: number;
  height?: number;
}> = ({ series, xLabels, labelEvery = 1, marker, floor, yRange, xTitle, label, width = 520, height = 300 }) => {
  const W = width;
  const H = height;
  const pad = { l: 46, r: 12, t: 12, b: 40 };
  const n = xLabels.length;
  const x = (i: number) => pad.l + (i / Math.max(1, n - 1)) * (W - pad.l - pad.r);
  const [lo, hi] = yRange.map(Math.log10);
  const y = (v: number) => {
    const l = Math.log10(Math.max(v, yRange[0]));
    return pad.t + (1 - (Math.min(l, hi) - lo) / (hi - lo)) * (H - pad.t - pad.b);
  };
  const decades = Array.from({ length: Math.round(hi - lo) + 1 }, (_, i) => lo + i);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={label}>
      {decades.map((d) => (
        <g key={d}>
          <line x1={pad.l} x2={W - pad.r} y1={y(10 ** d)} y2={y(10 ** d)} stroke={C.grid} strokeWidth={0.6} />
          <text x={pad.l - 6} y={y(10 ** d) + 3.5} fontSize={10} fill={C.muted} textAnchor="end">
            {d >= 0 ? (10 ** d).toLocaleString("en") : (10 ** d).toFixed(-d)}
          </text>
        </g>
      ))}
      {xLabels.map((l, i) =>
        i % labelEvery === 0 || i === n - 1 ? (
          <text key={i} x={x(i)} y={H - pad.b + 14} fontSize={10} fill={C.muted} textAnchor="middle">
            {l}
          </text>
        ) : null,
      )}
      <text x={(pad.l + W - pad.r) / 2} y={H - 6} fontSize={11} fill={C.muted} textAnchor="middle">
        {xTitle}
      </text>
      {floor && (
        <g>
          <line x1={pad.l} x2={W - pad.r} y1={y(floor.value)} y2={y(floor.value)} stroke={C.green} strokeDasharray="4 4" />
          <text x={W - pad.r - 4} y={y(floor.value) + 13} fontSize={10} fill={C.green} textAnchor="end">
            {floor.label}
          </text>
        </g>
      )}
      {marker !== undefined && <line x1={x(marker)} x2={x(marker)} y1={pad.t} y2={H - pad.b} stroke={C.fg} strokeOpacity={0.5} strokeDasharray="3 3" />}
      {series.map((sr) => (
        <g key={sr.label}>
          <path d={sr.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} fill="none" stroke={sr.tone} strokeWidth={2.5} strokeDasharray={sr.dashed ? "6 4" : undefined} />
          {marker !== undefined && <circle cx={x(marker)} cy={y(sr.values[marker])} r={5} fill={sr.tone} />}
        </g>
      ))}
    </svg>
  );
};

// ---------------------------------------------------------------------------

/** One bar per coefficient, on a signed log scale so 0.01 and 800 both show. */
export const CoefBars: React.FC<{ coef: number[] }> = ({ coef }) => {
  const h = (v: number) => (Math.log10(1 + Math.abs(v) * 100) / Math.log10(1 + 1000 * 100)) * 46;
  return (
    <div className="space-y-1">
      <div className="grid items-center gap-1" style={{ gridTemplateColumns: `repeat(${coef.length}, minmax(0, 1fr))` }} role="img" aria-label={`Coefficients: ${coef.map((c) => c.toFixed(2)).join(", ")}`}>
        {coef.map((c, k) => (
          <div key={k} className="flex h-24 flex-col items-center justify-center" title={`w${k} (t^${k}): ${c.toFixed(4)}`}>
            <div className="flex h-12 w-full items-end justify-center">{c > 0 && <span className="w-3/5 rounded-t-sm" style={{ height: h(c), background: k ? C.violet : C.muted }} />}</div>
            <div className="h-px w-full bg-white/20" />
            <div className="flex h-12 w-full items-start justify-center">{c < 0 && <span className="w-3/5 rounded-b-sm" style={{ height: h(c), background: k ? C.red : C.muted }} />}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-1 text-center font-mono text-[10px] text-muted-foreground" style={{ gridTemplateColumns: `repeat(${coef.length}, minmax(0, 1fr))` }}>
        {coef.map((c, k) => (
          <span key={k} style={c === 0 ? { color: C.green } : undefined}>
            {c === 0 ? "0" : Math.abs(c) >= 100 ? Math.round(c) : Math.abs(c) >= 10 ? c.toFixed(0) : c.toFixed(1)}
          </span>
        ))}
      </div>
      <div className="grid gap-1 text-center text-[10px] text-muted-foreground" style={{ gridTemplateColumns: `repeat(${coef.length}, minmax(0, 1fr))` }}>
        {coef.map((_, k) => (
          <span key={k}>
            w<sub>{k}</sub>
          </span>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------

export const FOLD_COLOR = CLUSTER;

/** The data as a row of cells coloured by fold; the held-out fold is lit, the rest dimmed. */
export const FoldStrip: React.FC<{ folds: number[]; heldOut?: number }> = ({ folds, heldOut }) => (
  <div className="space-y-1.5">
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${folds.length}, minmax(0, 1fr))` }} role="img" aria-label={heldOut === undefined ? "Points dealt into folds" : `Fold ${heldOut + 1} held out for validation`}>
      {folds.map((f, i) => (
        <span
          key={i}
          className="h-6 rounded"
          style={{
            background: FOLD_COLOR[f],
            opacity: heldOut === undefined || f === heldOut ? 1 : 0.22,
            outline: f === heldOut ? `2px solid ${C.fg}` : undefined,
          }}
        />
      ))}
    </div>
    <p className="text-xs text-muted-foreground">{heldOut === undefined ? "Each cell is one point, coloured by its fold." : `Lit: fold ${heldOut + 1}, held out for scoring. Dim: the training folds.`}</p>
  </div>
);

export const CvTable: React.FC<{ degrees: number[]; scores: (number | null)[][]; means: (number | null)[]; current?: { d: number; k?: number }; best?: number }> = ({
  degrees,
  scores,
  means,
  current,
  best,
}) => {
  const fmt = (v: number | null) => (v === null ? "" : v >= 100 ? v.toExponential(0) : v.toFixed(3));
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-[3px] text-xs">
        <thead>
          <tr className="text-muted-foreground">
            <th className="px-1.5 text-left font-normal">degree</th>
            {scores[0].map((_, k) => (
              <th key={k} className="px-1.5 font-normal">
                <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: FOLD_COLOR[k] }} />
                {k + 1}
              </th>
            ))}
            <th className="px-1.5 font-normal">average</th>
          </tr>
        </thead>
        <tbody>
          {degrees.map((d, i) => (
            <tr key={d} style={best === i ? { color: C.green } : undefined}>
              <td className={cn("px-1.5 font-mono", current?.d === i ? "font-semibold text-foreground" : "text-muted-foreground")}>{d}</td>
              {scores[i].map((v, k) => (
                <td key={k} className={cn("min-w-[3.4rem] rounded bg-black/20 px-1.5 py-1 text-center font-mono tabular-nums", current?.d === i && current.k === k && "ring-1 ring-foreground/60")} style={v !== null && v > 1 ? { color: C.redText } : undefined}>
                  {fmt(v)}
                </td>
              ))}
              <td className={cn("min-w-[3.6rem] rounded px-1.5 py-1 text-center font-mono font-semibold tabular-nums", best === i ? "bg-white/[0.1]" : "bg-black/30")} style={means[i] !== null && means[i]! > 1 ? { color: C.redText } : best === i ? { color: C.green } : undefined}>{fmt(means[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
