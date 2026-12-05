// Plots for the K-Nearest Neighbours page: the playground with its decision
// map and neighbourhood, vote bars, the accuracy-by-k chart, the age/income
// scaling plot and the curse-of-dimensionality histogram.

import * as React from "react";

import { classify, CLASS_NAMES, type KnnStep, type LabeledPoint, type Metric, type Person, xy } from "../../../lib/ml/knn";
import { C } from "../colors";
import { Plot } from "../shared";
import { CLASS_COLOR } from "./knnColors";
import { useTheme } from "../../../lib/theme";

const CLASS_VAR = ["--viz-current", "--viz-visited", "--viz-compare"];

const GRID = 96;

/** The decision map: every pixel classified, painted on a small canvas and drawn smoothed as an image. */
function useDecisionImage(data: LabeledPoint[], k: number, metric: Metric, weighted: boolean, on: boolean) {
  const [img, setImg] = React.useState<string | null>(null);
  const theme = useTheme();
  React.useEffect(() => {
    if (!on) {
      setImg(null);
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = GRID;
    canvas.height = GRID;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const css = getComputedStyle(document.documentElement);
    const tones = CLASS_VAR.map((v) => css.getPropertyValue(v).trim().split(/[\s,]+/).join(" "));
    const P = data.map(xy);
    const L = data.map((p) => p.label);
    for (let i = 0; i < GRID; i++)
      for (let j = 0; j < GRID; j++) {
        const v = classify([((i + 0.5) / GRID) * 10, ((GRID - j - 0.5) / GRID) * 10], P, L, k, metric, weighted);
        const total = v.tally.reduce((a, b) => a + b, 0);
        const share = v.tally[v.winner] / total;
        ctx.fillStyle = `hsl(${tones[v.winner]} / ${(0.1 + 0.25 * share).toFixed(3)})`;
        ctx.fillRect(i, j, 1, 1);
      }
    setImg(canvas.toDataURL());
  }, [data, k, metric, weighted, on, theme]);
  return img;
}

export const KnnPlot: React.FC<{
  data: LabeledPoint[];
  step: KnnStep | undefined;
  query: [number, number];
  k: number;
  metric: Metric;
  weighted: boolean;
  showMap: boolean;
  onPick?: (p: [number, number]) => void;
}> = ({ data, step, query, k, metric, weighted, showMap, onPick }) => {
  const img = useDecisionImage(data, k, metric, weighted, showMap);
  const chosen = new Set(step?.chosen.map((c) => c.index) ?? []);
  const radius = step?.chosen.length ? step.chosen[step.chosen.length - 1].dist : 0;
  const q = step?.query ?? query;
  return (
    <Plot
      xDomain={[0, 10]}
      yDomain={[0, 10]}
      ticks={[0, 2, 4, 6, 8, 10]}
      width={460}
      height={440}
      onPick={onPick ? (p) => onPick([+p.x.toFixed(2), +p.y.toFixed(2)]) : undefined}
      label={`${data.length} training points in three classes${step?.winner !== undefined ? `; the new point is classified ${CLASS_NAMES[step.winner]}` : ""}. Click to move the new point.`}
      background={(s) => img && <image href={img} x={s.x(0)} y={s.y(10)} width={s.x(10) - s.x(0)} height={s.y(0) - s.y(10)} preserveAspectRatio="none" />}
    >
      {(s) => {
        const r = s.x(radius) - s.x(0);
        return (
          <>
            {step?.phase === "measure" && data.map((p, i) => <line key={`m${i}`} x1={s.x(q[0])} y1={s.y(q[1])} x2={s.x(p.x)} y2={s.y(p.y)} stroke={C.fg} strokeOpacity={0.12} />)}
            {radius > 0 &&
              (metric === "euclidean" ? (
                <circle cx={s.x(q[0])} cy={s.y(q[1])} r={r} fill={C.fg} fillOpacity={0.05} stroke={C.fg} strokeDasharray="5 4" />
              ) : (
                <polygon
                  points={`${s.x(q[0])},${s.y(q[1]) - r} ${s.x(q[0]) + r},${s.y(q[1])} ${s.x(q[0])},${s.y(q[1]) + r} ${s.x(q[0]) - r},${s.y(q[1])}`}
                  fill={C.fg}
                  fillOpacity={0.05}
                  stroke={C.fg}
                  strokeDasharray="5 4"
                />
              ))}
            {step?.chosen.map((c) => (
              <line key={`c${c.index}`} x1={s.x(q[0])} y1={s.y(q[1])} x2={s.x(data[c.index].x)} y2={s.y(data[c.index].y)} stroke={CLASS_COLOR[c.label]} strokeWidth={2} />
            ))}
            {data.map((p, i) => (
              <circle key={i} cx={s.x(p.x)} cy={s.y(p.y)} r={chosen.has(i) ? 7 : 5} fill={CLASS_COLOR[p.label]} stroke={chosen.has(i) ? C.fg : "hsl(var(--background))"} strokeWidth={chosen.has(i) ? 2 : 1.2}>
                <title>
                  ({p.x}, {p.y}) {CLASS_NAMES[p.label]}
                  {step?.dists ? `, distance ${step.dists[i].toFixed(2)}` : ""}
                </title>
              </circle>
            ))}
            <g transform={`translate(${s.x(q[0])} ${s.y(q[1])})`}>
              <rect x={-8} y={-8} width={16} height={16} rx={3} transform="rotate(45)" fill={step?.winner !== undefined ? CLASS_COLOR[step.winner] : C.card} stroke={C.fg} strokeWidth={2} />
              {step?.winner === undefined && (
                <text y={4} fontSize={11} fontWeight={700} fill={C.fg} textAnchor="middle">
                  ?
                </text>
              )}
            </g>
          </>
        );
      }}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

export const VoteBars: React.FC<{ tally: number[]; winner?: number; weighted: boolean }> = ({ tally, winner, weighted }) => {
  const max = Math.max(...tally, 1e-9);
  return (
    <ul className="space-y-1.5">
      {tally.map((t, c) => (
        <li key={c} className="grid grid-cols-[3.5rem_minmax(0,1fr)_3rem] items-center gap-2 text-xs">
          <span style={{ color: CLASS_COLOR[c] }} className={c === winner ? "font-semibold" : ""}>
            {CLASS_NAMES[c]}
          </span>
          <span className="h-3 overflow-hidden rounded-full bg-ink/[0.06]">
            <span className="block h-full rounded-full transition-all duration-300" style={{ width: `${(t / max) * 100}%`, background: CLASS_COLOR[c], opacity: c === winner ? 1 : 0.6 }} />
          </span>
          <span className="text-right font-mono tabular-nums text-foreground">{weighted ? t.toFixed(2) : t}</span>
        </li>
      ))}
    </ul>
  );
};

// ---------------------------------------------------------------------------

export const AccuracyByK: React.FC<{ train: number[]; test: number[]; ks: number[]; k: number }> = ({ train, test, ks, k }) => {
  const i = ks.indexOf(k);
  return (
    <Plot xDomain={[1, ks[ks.length - 1]]} yDomain={[0.3, 1.02]} ticks={[1, 10, 20, 30, 40, 49]} yTicks={[0.4, 0.6, 0.8, 1]} width={520} height={260} label="Accuracy on the training points and on new points for every k">
      {(s) => {
        const d = (v: number[]) => v.map((a, j) => `${j ? "L" : "M"}${s.x(ks[j]).toFixed(1)},${s.y(a).toFixed(1)}`).join(" ");
        return (
          <>
            <path d={d(train)} fill="none" stroke={C.teal} strokeWidth={2.5} />
            <path d={d(test)} fill="none" stroke={C.amber} strokeWidth={2.5} />
            {i >= 0 && (
              <>
                <line x1={s.x(k)} x2={s.x(k)} y1={s.y(0.3)} y2={s.y(1.02)} stroke={C.fg} strokeOpacity={0.5} strokeDasharray="3 3" />
                <circle cx={s.x(k)} cy={s.y(train[i])} r={5} fill={C.teal} />
                <circle cx={s.x(k)} cy={s.y(test[i])} r={5} fill={C.amber} />
              </>
            )}
          </>
        );
      }}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

/** People by age and income (in $1,000s); the query's k nearest under the chosen scaling are joined to it. */
export const PeoplePlot: React.FC<{ people: Person[]; query: number; near: number[]; onPick: (i: number) => void }> = ({ people, query, near, onPick }) => {
  const q = people[query];
  const nearSet = new Set(near);
  return (
    <Plot
      xDomain={[18, 72]}
      yDomain={[20, 125]}
      ticks={[20, 30, 40, 50, 60, 70]}
      yTicks={[40, 60, 80, 100, 120]}
      width={480}
      height={360}
      label={`People by age (across) and income in thousands of dollars (up). The highlighted person's ${near.length} nearest neighbours are joined to them.`}
      onPick={(p) => {
        let best = 0;
        let bd = Infinity;
        people.forEach((pp, i) => {
          const d = ((pp.age - p.x) / 54) ** 2 + ((pp.income / 1000 - p.y) / 105) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        });
        onPick(best);
      }}
    >
      {(s) => (
        <>
          {near.map((i) => (
            <line key={`l${i}`} x1={s.x(q.age)} y1={s.y(q.income / 1000)} x2={s.x(people[i].age)} y2={s.y(people[i].income / 1000)} stroke={C.fg} strokeOpacity={0.55} />
          ))}
          <line x1={s.x(45)} x2={s.x(45)} y1={s.y(20)} y2={s.y(125)} stroke={C.muted} strokeDasharray="4 4" />
          <text x={s.x(45) + 5} y={s.y(122)} fontSize={10} fill={C.muted}>
            buyers are mostly over 45
          </text>
          {people.map((p, i) => (
            <circle key={i} cx={s.x(p.age)} cy={s.y(p.income / 1000)} r={i === query ? 8 : nearSet.has(i) ? 6.5 : 5} fill={p.label ? C.teal : C.amber} stroke={i === query || nearSet.has(i) ? C.fg : "hsl(var(--background))"} strokeWidth={i === query ? 3 : nearSet.has(i) ? 1.8 : 1}>
              <title>
                {p.age} years, ${p.income.toLocaleString("en")}: {p.label ? "bought" : "didn't buy"}
              </title>
            </circle>
          ))}
        </>
      )}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

/** Histogram of distances from one point, as fractions of the largest. */
export const DistanceHistogram: React.FC<{ relative: number[]; dims: number }> = ({ relative, dims }) => {
  const bins = 25;
  const counts = new Array(bins).fill(0);
  for (const r of relative) counts[Math.min(bins - 1, Math.floor(r * bins))]++;
  const max = Math.max(...counts);
  const W = 480;
  const H = 220;
  const pad = { l: 12, r: 12, t: 10, b: 34 };
  const bw = (W - pad.l - pad.r) / bins;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`In ${dims} dimensions, distances from one point to 400 others, as a fraction of the largest`}>
      {counts.map((c, i) => {
        const h = (c / max) * (H - pad.t - pad.b);
        return <rect key={i} x={pad.l + i * bw + 1} y={H - pad.b - h} width={bw - 2} height={h} rx={2} fill={C.violet} fillOpacity={0.85} />;
      })}
      <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke={C.grid} />
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <text key={t} x={pad.l + t * (W - pad.l - pad.r)} y={H - pad.b + 14} fontSize={10} fill={C.muted} textAnchor="middle">
          {t}
        </text>
      ))}
      <text x={W / 2} y={H - 4} fontSize={11} fill={C.muted} textAnchor="middle">
        distance ÷ largest distance
      </text>
    </svg>
  );
};
