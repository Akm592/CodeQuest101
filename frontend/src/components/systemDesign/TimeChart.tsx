// A small line chart over simulated time, shared by the System Design pages.
// The whole run is drawn faintly; the part played so far is drawn solid.

import * as React from "react";

import { C } from "../ml/colors";

export interface Series {
  name: string;
  values: number[];
  color: string;
}

export const TimeChart: React.FC<{
  label: string;
  series: Series[];
  /** How many points are "played"; -1 = none yet (draw everything faintly). */
  upto: number;
  /** Seconds per point. */
  step: number;
  yDomain: [number, number];
  /** Tick values in data units (before the transform). */
  yTicks: { v: number; label: string }[];
  /** Applied to every value, tick and reference before plotting, e.g. Math.log10; yDomain is in transformed units. */
  transform?: (v: number) => number;
  /** A horizontal reference line, e.g. a limit. */
  reference?: { v: number; label: string; color: string };
}> = ({ label, series, upto, step, yDomain, yTicks, transform = (v) => v, reference }) => {
  const W = 320;
  const H = 150;
  const pad = { l: 40, r: 8, t: 10, b: 22 };
  const n = Math.max(...series.map((s) => s.values.length), 1);
  const x = (i: number) => pad.l + ((i + 1) / n) * (W - pad.l - pad.r);
  const y = (v: number) => {
    const t = Math.min(yDomain[1], Math.max(yDomain[0], transform(v)));
    return pad.t + (1 - (t - yDomain[0]) / (yDomain[1] - yDomain[0])) * (H - pad.t - pad.b);
  };
  // Non-finite values (NaN) leave a gap, e.g. a second with nothing to measure.
  const path = (vs: number[]) =>
    vs
      .map((v, i) => (Number.isFinite(v) ? `${i && Number.isFinite(vs[i - 1]) ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}` : ""))
      .filter(Boolean)
      .join(" ");
  const total = n * step;
  const xTicks = [0, total / 4, total / 2, (3 * total) / 4, total];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={label}>
      {yTicks.map((t) => (
        <g key={t.v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t.v)} y2={y(t.v)} stroke={C.grid} strokeWidth={0.6} />
          <text x={pad.l - 5} y={y(t.v) + 3} textAnchor="end" fontSize={9} fill={C.muted}>
            {t.label}
          </text>
        </g>
      ))}
      {xTicks.map((t) => (
        <text key={t} x={pad.l + (t / total) * (W - pad.l - pad.r)} y={H - 6} textAnchor="middle" fontSize={9} fill={C.muted}>
          {t}s
        </text>
      ))}
      {reference && (
        <g>
          <line x1={pad.l} x2={W - pad.r} y1={y(reference.v)} y2={y(reference.v)} stroke={reference.color} strokeDasharray="4 3" strokeWidth={1} />
          <text x={W - pad.r - 2} y={y(reference.v) - 3} textAnchor="end" fontSize={9} fill={reference.color}>
            {reference.label}
          </text>
        </g>
      )}
      {series.map((s) => (
        <g key={s.name}>
          <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth={1.4} opacity={upto < 0 ? 0.55 : 0.2} />
          {upto >= 0 && <path d={path(s.values.slice(0, upto + 1))} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />}
          {upto >= 0 && Number.isFinite(s.values[upto]) && <circle cx={x(upto)} cy={y(s.values[upto])} r={3} fill={s.color} />}
        </g>
      ))}
    </svg>
  );
};
