// Plots for the SVM page: the street plot (linear street, kernel decision
// map, support vectors), margin-by-direction chart, and the "lifted" view
// that explains the kernel trick.

import * as React from "react";

import { decision, type SvmModel, type SvmPoint } from "../../../lib/ml/svm";
import { C } from "../colors";
import { Plot } from "../shared";
import { labelColor } from "./svmColors";
import { type Street, streetForLine } from "./svmStreet";
import { useTheme } from "../../../lib/theme";

const GRID = 96;

function useDecisionImage(model: SvmModel | null, lo: number, hi: number) {
  const [img, setImg] = React.useState<string | null>(null);
  const theme = useTheme();
  React.useEffect(() => {
    if (!model) {
      setImg(null);
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = GRID;
    canvas.height = GRID;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const css = getComputedStyle(document.documentElement);
    const tone = (v: string) => css.getPropertyValue(v).trim().split(/[\s,]+/).join(" ");
    const pos = tone("--viz-compare");
    const neg = tone("--viz-current");
    for (let i = 0; i < GRID; i++)
      for (let j = 0; j < GRID; j++) {
        const x = lo + ((i + 0.5) / GRID) * (hi - lo);
        const y = hi - ((j + 0.5) / GRID) * (hi - lo);
        const f = decision(model, [x, y]);
        // Solid colour outside the street, faint inside it.
        const a = Math.abs(f) < 1 ? 0.09 : 0.26;
        ctx.fillStyle = `hsl(${f >= 0 ? pos : neg} / ${a})`;
        ctx.fillRect(i, j, 1, 1);
      }
    setImg(canvas.toDataURL());
  }, [model, lo, hi, theme]);
  return img;
}

export const SvmPlot: React.FC<{
  data: readonly SvmPoint[];
  bounds: [number, number];
  /** A linear street to draw. */
  street?: Street | null;
  /** A kernel model whose decision map is painted. */
  map?: SvmModel | null;
  support?: number[];
  /** Points inside the street or on the wrong side, during training. */
  pushing?: number[];
  removed?: Set<number>;
  highlight?: number;
  onPickPoint?: (i: number) => void;
  label: string;
  ticks: number[];
}> = ({ data, bounds, street, map, support = [], pushing = [], removed, highlight, onPickPoint, label, ticks }) => {
  const [lo, hi] = bounds;
  const img = useDecisionImage(map ?? null, lo, hi);
  const sv = new Set(support);
  const push = new Set(pushing);
  return (
    <Plot
      xDomain={bounds}
      yDomain={bounds}
      ticks={ticks}
      width={440}
      height={440}
      label={label}
      onPick={
        onPickPoint
          ? (p) => {
              let best = -1;
              let bd = ((hi - lo) / 20) ** 2;
              data.forEach((q, i) => {
                const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
                if (d < bd) {
                  bd = d;
                  best = i;
                }
              });
              if (best >= 0) onPickPoint(best);
            }
          : undefined
      }
      background={(s) => img && <image href={img} x={s.x(lo)} y={s.y(hi)} width={s.x(hi) - s.x(lo)} height={s.y(lo) - s.y(hi)} preserveAspectRatio="none" />}
    >
      {(s) => {
        let lines: React.ReactNode = null;
        if (street) {
          const [w0, w1] = street.w;
          const nn = w0 * w0 + w1 * w1;
          const c0 = [(lo + hi) / 2, (lo + hi) / 2];
          const d = [-w1 / Math.sqrt(nn), w0 / Math.sqrt(nn)];
          const L = (hi - lo) * 2;
          const at = (c: number) => {
            const k = (w0 * c0[0] + w1 * c0[1] + street.b - c) / nn;
            const p = [c0[0] - k * w0, c0[1] - k * w1];
            return [
              [p[0] - L * d[0], p[1] - L * d[1]],
              [p[0] + L * d[0], p[1] + L * d[1]],
            ];
          };
          const [a1, a2] = at(-1);
          const [b1, b2] = at(1);
          const [m1, m2] = at(0);
          lines = (
            <>
              <polygon points={[a1, a2, b2, b1].map(([x, y]) => `${s.x(x)},${s.y(y)}`).join(" ")} fill={C.fg} fillOpacity={0.06} />
              <line x1={s.x(a1[0])} y1={s.y(a1[1])} x2={s.x(a2[0])} y2={s.y(a2[1])} stroke={labelColor(-1)} strokeWidth={1.5} strokeDasharray="6 4" />
              <line x1={s.x(b1[0])} y1={s.y(b1[1])} x2={s.x(b2[0])} y2={s.y(b2[1])} stroke={labelColor(1)} strokeWidth={1.5} strokeDasharray="6 4" />
              <line x1={s.x(m1[0])} y1={s.y(m1[1])} x2={s.x(m2[0])} y2={s.y(m2[1])} stroke={C.fg} strokeWidth={2.5} />
            </>
          );
        }
        return (
          <>
            {lines}
            {data.map((p, i) => {
              const off = removed?.has(i);
              return (
                <g key={i}>
                  {sv.has(i) && !off && <circle cx={s.x(p.x)} cy={s.y(p.y)} r={10} fill="none" stroke={C.fg} strokeWidth={2} />}
                  {push.has(i) && <circle cx={s.x(p.x)} cy={s.y(p.y)} r={9.5} fill="none" stroke={C.red} strokeWidth={2} strokeDasharray="3 2" />}
                  <circle
                    cx={s.x(p.x)}
                    cy={s.y(p.y)}
                    r={i === highlight ? 7 : 5.5}
                    fill={off ? "none" : labelColor(p.label)}
                    stroke={off ? labelColor(p.label) : "hsl(var(--background))"}
                    strokeWidth={off ? 1.5 : 1.2}
                    strokeDasharray={off ? "2 2" : undefined}
                  >
                    <title>
                      ({p.x}, {p.y}) {p.label > 0 ? "amber" : "teal"}
                      {off ? ", removed" : ""}
                    </title>
                  </circle>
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

const DEGS = Array.from({ length: 180 }, (_, d) => d);

/** Street width for every line angle; gaps where no street at that angle separates the classes. */
export const MarginByAngle: React.FC<{ data: readonly SvmPoint[]; angle: number; best: number }> = ({ data, angle, best }) => {
  const widths = DEGS.map((d) => 2 * streetForLine(d, data).half);
  const top = Math.max(...widths, 0.5) * 1.1;
  return (
    <Plot xDomain={[0, 179]} yDomain={[0, top]} ticks={[0, 45, 90, 135]} yTicks={[0, 1, 2, 3, 4, 5].filter((t) => t < top)} width={520} height={200} label="The widest separating street for every direction; empty where no street of that direction separates the classes">
      {(s) => {
        const segs: string[] = [];
        let cur = "";
        widths.forEach((w, d) => {
          if (w > 0) cur += `${cur ? "L" : "M"}${s.x(d).toFixed(1)},${s.y(w).toFixed(1)}`;
          else if (cur) {
            segs.push(cur);
            cur = "";
          }
        });
        if (cur) segs.push(cur);
        const now = widths[Math.round(angle) % 180];
        return (
          <>
            {segs.map((d, i) => (
              <path key={i} d={d} fill="none" stroke={C.teal} strokeWidth={2.5} />
            ))}
            <line x1={s.x(best)} x2={s.x(best)} y1={s.y(0)} y2={s.y(top)} stroke={C.green} strokeOpacity={0.6} strokeDasharray="2 3" />
            <text x={s.x(best) + 4} y={s.y(top) + 12} fontSize={10} fill={C.green}>
              widest
            </text>
            <line x1={s.x(angle)} x2={s.x(angle)} y1={s.y(0)} y2={s.y(top)} stroke={C.fg} strokeOpacity={0.5} strokeDasharray="3 3" />
            {now > 0 && <circle cx={s.x(angle)} cy={s.y(now)} r={5} fill={C.teal} />}
          </>
        );
      }}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

/** The ring lifted: x across, x² + y² up. A flat line now separates the classes. */
export const LiftPlot: React.FC<{ data: readonly SvmPoint[]; cut: number }> = ({ data, cut }) => (
  <Plot xDomain={[-3, 3]} yDomain={[0, 9]} ticks={[-2, 0, 2]} yTicks={[0, 3, 6, 9]} width={360} height={260} label="The same points with a new feature: x across, x² + y² up. A horizontal line now splits the classes.">
    {(s) => (
      <>
        <rect x={s.x(-3)} y={s.y(cut)} width={s.x(3) - s.x(-3)} height={s.y(0) - s.y(cut)} fill={C.amber} fillOpacity={0.08} />
        <line x1={s.x(-3)} x2={s.x(3)} y1={s.y(cut)} y2={s.y(cut)} stroke={C.fg} strokeWidth={2} />
        {data.map((p, i) => (
          <circle key={i} cx={s.x(p.x)} cy={s.y(Math.min(8.9, p.x * p.x + p.y * p.y))} r={3.5} fill={labelColor(p.label)} fillOpacity={0.9} />
        ))}
        <text x={s.x(2.9)} y={s.y(cut) - 5} fontSize={10} fill={C.fg} textAnchor="end">
          x² + y² = {cut.toFixed(1)}
        </text>
      </>
    )}
  </Plot>
);
