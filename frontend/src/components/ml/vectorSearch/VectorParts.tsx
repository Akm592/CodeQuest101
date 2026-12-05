// Plots for the Vector Search page: the 2-D point plot with graph links,
// IVF cells, LSH planes and PQ codebooks; and the recall-vs-cost chart.

import * as React from "react";

import { type BenchPoint, type Layer, lshKey, type Lsh, PLANE_BOUND, type Vec } from "../../../lib/ml/vectorSearch";
import { C } from "../colors";
import { Plot } from "../shared";
import { METHOD_COLOR } from "./vectorColors";
import { useTheme } from "../../../lib/theme";

const GRID = 120;

/** Paint a small canvas, one colour per pixel, and return it as an image URL. */
function usePainted(paint: ((x: number, y: number, tone: (v: string) => string) => string | null) | null, deps: unknown[]) {
  const [img, setImg] = React.useState<string | null>(null);
  const theme = useTheme();
  React.useEffect(() => {
    if (!paint) {
      setImg(null);
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = GRID;
    canvas.height = GRID;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const css = getComputedStyle(document.documentElement);
    const cache = new Map<string, string>();
    const tone = (v: string) => {
      if (!cache.has(v)) cache.set(v, css.getPropertyValue(v).trim().split(/[\s,]+/).join(" "));
      return cache.get(v)!;
    };
    for (let i = 0; i < GRID; i++)
      for (let j = 0; j < GRID; j++) {
        const c = paint(((i + 0.5) / GRID) * PLANE_BOUND, PLANE_BOUND - ((j + 0.5) / GRID) * PLANE_BOUND, tone);
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(i, j, 1, 1);
      }
    setImg(canvas.toDataURL());
  }, [...deps, theme]); // eslint-disable-line react-hooks/exhaustive-deps
  return img;
}

const CELL_VARS = ["--viz-current", "--viz-visited", "--viz-compare", "--viz-pointer", "--viz-found", "--viz-swap"];

export interface PointPlotProps {
  points: readonly Vec[];
  query: Vec;
  onPick?: (q: Vec) => void;
  label: string;
  /** Links to draw: one layer of a graph. */
  layer?: Layer;
  /** Nodes on the shown layer (others are faded). */
  onLayer?: Set<number>;
  visited?: number[];
  /** The search's answer. */
  found?: number[];
  /** The true nearest, outlined. */
  exact?: number[];
  current?: number;
  /** A path of node ids to draw as arrows. */
  path?: number[];
  /** Lines from the query to every point (brute force). */
  spokes?: boolean;
  /** IVF: centres and which cells are probed. */
  cells?: { centres: Vec[]; probed: number[] };
  /** LSH: the planes, shaded where a point would share the query's bucket. */
  lsh?: { index: Lsh; table: number };
  /** PQ: the codebook centres, and each point's code. */
  codebook?: { centres: Vec[]; assign: number[] };
}

export const PointPlot: React.FC<PointPlotProps> = ({ points, query, onPick, label, layer, onLayer, visited = [], found = [], exact = [], current, path, spokes, cells, lsh, codebook }) => {
  const vis = new Set(visited);
  const fnd = new Set(found);
  const ex = new Set(exact);
  const cellImg = usePainted(
    cells
      ? (x, y, tone) => {
          let best = 0;
          let bd = Infinity;
          cells.centres.forEach((c, j) => {
            const d = (c[0] - x) ** 2 + (c[1] - y) ** 2;
            if (d < bd) {
              bd = d;
              best = j;
            }
          });
          return `hsl(${tone(CELL_VARS[best % CELL_VARS.length])} / ${cells.probed.includes(best) ? 0.3 : 0.07})`;
        }
      : null,
    [cells?.centres, cells?.probed.join(",")],
  );
  const qKey = lsh ? lshKey(lsh.index.planes[lsh.table], query) : "";
  const lshImg = usePainted(lsh ? (x, y, tone) => (lshKey(lsh.index.planes[lsh.table], [x, y]) === qKey ? `hsl(${tone("--viz-compare")} / 0.22)` : null) : null, [lsh?.index, lsh?.table, qKey]);
  const img = cellImg ?? lshImg;
  return (
    <Plot
      xDomain={[0, PLANE_BOUND]}
      yDomain={[0, PLANE_BOUND]}
      ticks={[0, 2, 4, 6, 8, 10]}
      width={440}
      height={440}
      label={label}
      onPick={onPick ? (p) => onPick([+p.x.toFixed(2), +p.y.toFixed(2)]) : undefined}
      background={(s) => img && <image href={img} x={s.x(0)} y={s.y(PLANE_BOUND)} width={s.x(PLANE_BOUND) - s.x(0)} height={s.y(0) - s.y(PLANE_BOUND)} preserveAspectRatio="none" />}
    >
      {(s) => (
        <>
          {spokes && points.map((p, i) => <line key={`s${i}`} x1={s.x(query[0])} y1={s.y(query[1])} x2={s.x(p[0])} y2={s.y(p[1])} stroke={C.fg} strokeOpacity={0.08} />)}
          {lsh &&
            lsh.index.planes[lsh.table].map((pl, i) => {
              // n·x = o → a line; draw it long and let the frame clip it.
              const [a, b] = pl.n;
              const nn = a * a + b * b;
              const p0 = [(a * pl.o) / nn, (b * pl.o) / nn];
              const d = [-b / Math.sqrt(nn), a / Math.sqrt(nn)];
              return <line key={`p${i}`} x1={s.x(p0[0] - 30 * d[0])} y1={s.y(p0[1] - 30 * d[1])} x2={s.x(p0[0] + 30 * d[0])} y2={s.y(p0[1] + 30 * d[1])} stroke={C.violet} strokeWidth={1.5} strokeDasharray="6 4" />;
            })}
          {layer &&
            [...layer].flatMap(([a, nbs]) =>
              nbs
                .filter((b) => a < b || !layer.get(b)?.includes(a))
                .map((b) => <line key={`e${a}-${b}`} x1={s.x(points[a][0])} y1={s.y(points[a][1])} x2={s.x(points[b][0])} y2={s.y(points[b][1])} stroke={C.fg} strokeOpacity={0.16} />),
            )}
          {codebook && points.map((p, i) => <line key={`c${i}`} x1={s.x(p[0])} y1={s.y(p[1])} x2={s.x(codebook.centres[codebook.assign[i]][0])} y2={s.y(codebook.centres[codebook.assign[i]][1])} stroke={C.amber} strokeOpacity={0.35} />)}
          {path &&
            path.slice(1).map((id, i) => (
              <line key={`w${i}`} x1={s.x(points[path[i]][0])} y1={s.y(points[path[i]][1])} x2={s.x(points[id][0])} y2={s.y(points[id][1])} stroke={C.amber} strokeWidth={2.5} />
            ))}
          {found.length > 0 && found.map((id) => <line key={`f${id}`} x1={s.x(query[0])} y1={s.y(query[1])} x2={s.x(points[id][0])} y2={s.y(points[id][1])} stroke={C.teal} strokeWidth={1.5} strokeDasharray="3 3" />)}
          {points.map((p, i) => {
            const faded = onLayer && !onLayer.has(i);
            const isVis = vis.has(i);
            return (
              <g key={i}>
                {ex.has(i) && <circle cx={s.x(p[0])} cy={s.y(p[1])} r={9} fill="none" stroke={C.green} strokeWidth={2} />}
                <circle
                  cx={s.x(p[0])}
                  cy={s.y(p[1])}
                  r={i === current ? 7 : fnd.has(i) ? 6 : isVis ? 4.5 : 3.5}
                  fill={fnd.has(i) ? C.teal : isVis || i === current ? C.amber : C.fg}
                  fillOpacity={faded ? 0.15 : fnd.has(i) || isVis || i === current ? 1 : 0.5}
                  stroke="hsl(var(--background))"
                  strokeWidth={1}
                >
                  <title>
                    node {i} ({p[0]}, {p[1]})
                  </title>
                </circle>
              </g>
            );
          })}
          {cells?.centres.map((c, j) => (
            <g key={`k${j}`} transform={`translate(${s.x(c[0])} ${s.y(c[1])})`}>
              <rect x={-6} y={-6} width={12} height={12} transform="rotate(45)" fill={cells.probed.includes(j) ? C.fg : C.card} stroke={C.fg} strokeWidth={1.5} />
            </g>
          ))}
          {codebook?.centres.map((c, j) => (
            <g key={`b${j}`} transform={`translate(${s.x(c[0])} ${s.y(c[1])})`}>
              <rect x={-5} y={-5} width={10} height={10} transform="rotate(45)" fill={C.amber} stroke={C.fg} strokeWidth={1.2} />
            </g>
          ))}
          <g transform={`translate(${s.x(query[0])} ${s.y(query[1])})`}>
            <circle r={8} fill={C.card} stroke={C.fg} strokeWidth={2} />
            <text y={3.5} fontSize={10} fontWeight={700} textAnchor="middle" fill={C.fg}>
              q
            </text>
          </g>
        </>
      )}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

const LOG_MIN = Math.log10(0.005);
const LOG_MAX = 0;

/** Recall@10 against the share of vectors measured (log scale), one line per method. */
export const TradeoffChart: React.FC<{ points: BenchPoint[]; selected: Partial<Record<BenchPoint["method"], number>> }> = ({ points, selected }) => {
  const W = 560;
  const H = 300;
  const pad = { l: 44, r: 14, t: 12, b: 36 };
  const x = (c: number) => pad.l + ((Math.log10(Math.max(c, 0.005)) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * (W - pad.l - pad.r);
  const y = (r: number) => H - pad.b - r * (H - pad.t - pad.b);
  const methods = ["hnsw", "ivf", "lsh"] as const;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block h-auto w-full max-w-3xl" role="img" aria-label="Recall at 10 against the share of vectors measured, for HNSW, IVF and LSH">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={C.grid} strokeWidth={0.6} />
          <text x={pad.l - 6} y={y(t) + 3} fontSize={10} fill={C.muted} textAnchor="end">
            {t * 100}%
          </text>
        </g>
      ))}
      {[0.01, 0.03, 0.1, 0.3, 1].map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={y(0)} y2={y(1)} stroke={C.grid} strokeWidth={0.6} />
          <text x={x(t)} y={H - 20} fontSize={10} fill={C.muted} textAnchor="middle">
            {t * 100}%
          </text>
        </g>
      ))}
      <text x={(pad.l + W - pad.r) / 2} y={H - 4} fontSize={10.5} fill={C.muted} textAnchor="middle">
        share of the 2,000 vectors measured per query (log scale) → slower
      </text>
      {methods.map((m) => {
        const ps = points.filter((p) => p.method === m).sort((a, b) => a.cost - b.cost);
        return (
          <g key={m}>
            <path d={ps.map((p, i) => `${i ? "L" : "M"}${x(p.cost).toFixed(1)},${y(p.recall).toFixed(1)}`).join(" ")} fill="none" stroke={METHOD_COLOR[m]} strokeWidth={2.5} />
            {ps.map((p) => (
              <circle key={p.setting} cx={x(p.cost)} cy={y(p.recall)} r={p.setting === selected[m] ? 6.5 : 3.5} fill={METHOD_COLOR[m]} stroke={p.setting === selected[m] ? C.fg : "none"} strokeWidth={2}>
                <title>
                  {m.toUpperCase()} {p.setting}: recall {(p.recall * 100).toFixed(1)}%, {(p.cost * 100).toFixed(1)}% measured
                </title>
              </circle>
            ))}
          </g>
        );
      })}
      <line x1={x(1)} x2={x(1)} y1={y(0)} y2={y(1)} stroke={C.fg} strokeOpacity={0.4} strokeDasharray="3 3" />
      <text x={x(1) - 4} y={y(0.04)} fontSize={10} fill={C.fg} textAnchor="end">
        brute force
      </text>
    </svg>
  );
};
