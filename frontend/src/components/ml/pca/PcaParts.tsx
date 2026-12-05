// Plots for the PCA page: the body-measurement plot (rotating line and the
// stepper), spread-by-angle chart, scree chart, loading bars, the scores map
// and the little pixel pictures for the digits.

import * as React from "react";

import { angleOf, BODIES, BODY_COV, BODY_MEAN, DIGIT_SIZE, lineStats, type PcaStep, symmetricEigen, unit, type Vec } from "../../../lib/ml/pca";
import { C } from "../colors";
import { Arrowhead, Plot } from "../shared";
import { useTheme } from "../../../lib/theme";

const DOM: [number, number] = [148, 196];
const TICKS = [150, 160, 170, 180, 190];
const EIG = symmetricEigen(BODY_COV);

/** The body measurements, with either a line at a chosen angle or a step of the PCA run. */
export const BodyPlot: React.FC<{ angle?: number; step?: PcaStep; trail?: Vec[] }> = ({ angle, step, trail = [] }) => {
  const [mx, my] = BODY_MEAN;
  const centred = step ? step.centred : true;
  const lineDir = angle !== undefined ? unit(angle) : step?.projected ? step.found[0].v : undefined;
  const drops = angle !== undefined || !!step?.projected;
  const shadow = (x: number, y: number): [number, number] => {
    const t = (x - mx) * lineDir![0] + (y - my) * lineDir![1];
    return [mx + t * lineDir![0], my + t * lineDir![1]];
  };
  return (
    <Plot
      xDomain={DOM}
      yDomain={DOM}
      ticks={TICKS}
      width={440}
      height={440}
      label={`${BODIES.length} people: height in cm across, arm span in cm up.${angle !== undefined ? ` A line through the average at ${angle}°, with each point dropped onto it.` : ""}`}
    >
      {(s) => {
        const px = s.x(1) - s.x(0);
        const arrow = (v: Vec, len: number, color: string, id: string, w = 3) => (
          <line x1={s.x(mx)} y1={s.y(my)} x2={s.x(mx + v[0] * len)} y2={s.y(my + v[1] * len)} stroke={color} strokeWidth={w} markerEnd={`url(#${id})`} />
        );
        return (
          <>
            <Arrowhead id="pca-ar-t" color={C.teal} />
            <Arrowhead id="pca-ar-v" color={C.violet} />
            <Arrowhead id="pca-ar-a" color={C.amber} />
            {step?.phase === "covariance" && (
              <ellipse
                cx={s.x(mx)}
                cy={s.y(my)}
                rx={2 * Math.sqrt(EIG.values[0]) * px}
                ry={2 * Math.sqrt(EIG.values[1]) * px}
                transform={`rotate(${-angleOf(EIG.vectors[0])} ${s.x(mx)} ${s.y(my)})`}
                fill={C.teal}
                fillOpacity={0.07}
                stroke={C.teal}
                strokeDasharray="5 4"
              />
            )}
            {centred && step && (
              <g stroke={C.muted} strokeDasharray="4 4" strokeOpacity={0.8}>
                <line x1={s.x(DOM[0])} x2={s.x(DOM[1])} y1={s.y(my)} y2={s.y(my)} />
                <line x1={s.x(mx)} x2={s.x(mx)} y1={s.y(DOM[0])} y2={s.y(DOM[1])} />
              </g>
            )}
            {lineDir && (
              <line
                x1={s.x(mx - 40 * lineDir[0])}
                y1={s.y(my - 40 * lineDir[1])}
                x2={s.x(mx + 40 * lineDir[0])}
                y2={s.y(my + 40 * lineDir[1])}
                stroke={C.teal}
                strokeWidth={2}
              />
            )}
            {drops &&
              BODIES.map((b, i) => {
                const [qx, qy] = shadow(b.height, b.span);
                return <line key={`d${i}`} x1={s.x(b.height)} y1={s.y(b.span)} x2={s.x(qx)} y2={s.y(qy)} stroke={C.red} strokeOpacity={0.8} strokeDasharray="3 2" />;
              })}
            {BODIES.map((b, i) => (
              <circle key={i} cx={s.x(b.height)} cy={s.y(b.span)} r={4.5} fill={C.fg} fillOpacity={drops ? 0.35 : 0.75} stroke="hsl(var(--background))" strokeWidth={1}>
                <title>
                  {b.height} cm tall, {b.span} cm span
                </title>
              </circle>
            ))}
            {drops &&
              BODIES.map((b, i) => {
                const [qx, qy] = shadow(b.height, b.span);
                return <circle key={`p${i}`} cx={s.x(qx)} cy={s.y(qy)} r={3.5} fill={C.amber} />;
              })}
            {trail.map((v, i) => (
              <line key={`t${i}`} x1={s.x(mx)} y1={s.y(my)} x2={s.x(mx + v[0] * 18)} y2={s.y(my + v[1] * 18)} stroke={C.amber} strokeOpacity={0.3} strokeWidth={2} />
            ))}
            {step?.phase === "iterate" && step.v && arrow(step.v, 18, C.amber, "pca-ar-a")}
            {step?.found[0] && !step.projected && arrow(step.found[0].v, 2 * Math.sqrt(step.found[0].value), C.teal, "pca-ar-t")}
            {step?.found[1] && !step.projected && arrow(step.found[1].v, 2 * Math.sqrt(step.found[1].value), C.violet, "pca-ar-v")}
            {(step || angle !== undefined) && (
              <g stroke={C.fg} strokeWidth={2.5}>
                <line x1={s.x(mx) - 7} x2={s.x(mx) + 7} y1={s.y(my)} y2={s.y(my)} />
                <line x1={s.x(mx)} x2={s.x(mx)} y1={s.y(my) - 7} y2={s.y(my) + 7} />
              </g>
            )}
          </>
        );
      }}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

const ANGLES = Array.from({ length: 181 }, (_, d) => d);
const STATS = ANGLES.map((d) => lineStats(d));

/** Spread kept along the line and lost across it, for every angle. */
export const SpreadChart: React.FC<{ angle: number }> = ({ angle }) => {
  const total = STATS[0].total;
  return (
    <Plot xDomain={[0, 180]} yDomain={[0, total * 1.04]} ticks={[0, 45, 90, 135, 180]} yTicks={[0, 50, 100]} width={520} height={220} label="Variance kept along the line (teal) and lost across it (red) for every angle">
      {(s) => {
        const d = (f: (i: number) => number) => ANGLES.map((a, i) => `${i ? "L" : "M"}${s.x(a).toFixed(1)},${s.y(f(i)).toFixed(1)}`).join(" ");
        const cur = lineStats(angle);
        const best = angleOf(EIG.vectors[0]);
        return (
          <>
            <line x1={s.x(best)} x2={s.x(best)} y1={s.y(0)} y2={s.y(total * 1.04)} stroke={C.teal} strokeOpacity={0.5} strokeDasharray="2 3" />
            <text x={s.x(best) + 4} y={s.y(total * 0.55)} fontSize={10} fill={C.teal}>
              PC1
            </text>
            <path d={d((i) => STATS[i].along)} fill="none" stroke={C.teal} strokeWidth={2.5} />
            <path d={d((i) => STATS[i].across)} fill="none" stroke={C.red} strokeWidth={2.5} />
            <line x1={s.x(angle)} x2={s.x(angle)} y1={s.y(0)} y2={s.y(total * 1.04)} stroke={C.fg} strokeOpacity={0.5} strokeDasharray="3 3" />
            <circle cx={s.x(angle)} cy={s.y(cur.along)} r={5} fill={C.teal} />
            <circle cx={s.x(angle)} cy={s.y(cur.across)} r={5} fill={C.red} />
          </>
        );
      }}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

/** Bars for each component's share of the variance, and the running total. */
export const ScreeChart: React.FC<{ explained: number[]; keep: number; label: string; height?: number }> = ({ explained, keep, label, height = 220 }) => {
  const n = explained.length;
  const W = 520;
  const pad = { l: 34, r: 10, t: 10, b: 26 };
  const bw = (W - pad.l - pad.r) / n;
  const y = (v: number) => height - pad.b - v * (height - pad.t - pad.b);
  let cum = 0;
  const cums = explained.map((v) => (cum += v));
  const step = n > 12 ? 5 : 1;
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="mx-auto block h-auto w-full max-w-3xl" role="img" aria-label={label}>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={C.grid} strokeWidth={0.6} />
          <text x={pad.l - 5} y={y(t) + 3} fontSize={10} fill={C.muted} textAnchor="end">
            {t * 100}%
          </text>
        </g>
      ))}
      {explained.map((v, i) => (
        <rect key={i} x={pad.l + i * bw + bw * 0.12} y={y(v)} width={bw * 0.76} height={y(0) - y(v)} rx={Math.min(3, bw * 0.2)} fill={i < keep ? C.teal : C.muted} fillOpacity={i < keep ? 0.9 : 0.35} />
      ))}
      <path d={cums.map((v, i) => `${i ? "L" : "M"}${(pad.l + (i + 0.5) * bw).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} fill="none" stroke={C.amber} strokeWidth={2} />
      {cums.map((v, i) => i < keep && <circle key={i} cx={pad.l + (i + 0.5) * bw} cy={y(v)} r={n > 12 ? 2 : 3.5} fill={C.amber} />)}
      {explained.map(
        (_, i) =>
          (i === 0 || (i + 1) % step === 0) && (
            <text key={i} x={pad.l + (i + 0.5) * bw} y={height - 9} fontSize={10} fill={C.muted} textAnchor="middle">
              {n > 12 ? i + 1 : `PC${i + 1}`}
            </text>
          ),
      )}
    </svg>
  );
};

// ---------------------------------------------------------------------------

/** One component's weights on each feature, as bars either side of zero. */
export const LoadingBars: React.FC<{ names: readonly string[]; weights: number[]; title: string; tone: string }> = ({ names, weights, title, tone }) => (
  <div className="space-y-1.5">
    <p className="text-xs font-semibold" style={{ color: tone }}>
      {title}
    </p>
    <ul className="space-y-1">
      {names.map((n, i) => {
        const w = weights[i];
        return (
          <li key={n} className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.75rem] items-center gap-2 text-xs">
            <span className="text-muted-foreground">{n}</span>
            <span className="relative h-3 rounded-full bg-ink/[0.06]">
              <span className="absolute inset-y-0 left-1/2 w-px bg-ink/20" />
              <span
                className="absolute inset-y-0 rounded-full"
                style={{ left: w >= 0 ? "50%" : `${50 + w * 50}%`, width: `${Math.abs(w) * 50}%`, background: w >= 0 ? tone : C.amber, opacity: 0.9 }}
              />
            </span>
            <span className="text-right font-mono tabular-nums text-foreground">{w.toFixed(2)}</span>
          </li>
        );
      })}
    </ul>
  </div>
);

// ---------------------------------------------------------------------------

/** Students placed by their first two component scores. */
export const ScoreMap: React.FC<{ points: [number, number][]; groups: number[]; xLabel: string; yLabel: string }> = ({ points, groups, xLabel, yLabel }) => {
  const lim = Math.ceil(Math.max(...points.flat().map(Math.abs)) * 1.08);
  const t = lim > 20 ? [-60, -30, 0, 30, 60].filter((v) => Math.abs(v) < lim) : [-4, -2, 0, 2, 4].filter((v) => Math.abs(v) < lim);
  return (
    <Plot xDomain={[-lim, lim]} yDomain={[-lim, lim]} ticks={t} width={420} height={420} label={`${points.length} students placed by ${xLabel} (across) and ${yLabel} (up)`}>
      {(s) => (
        <>
          <line x1={s.x(-lim)} x2={s.x(lim)} y1={s.y(0)} y2={s.y(0)} stroke={C.muted} strokeOpacity={0.5} />
          <line x1={s.x(0)} x2={s.x(0)} y1={s.y(-lim)} y2={s.y(lim)} stroke={C.muted} strokeOpacity={0.5} />
          {points.map(([x, y], i) => (
            <circle key={i} cx={s.x(x)} cy={s.y(y)} r={4} fill={groups[i] ? C.violet : C.teal} fillOpacity={0.85} stroke="hsl(var(--background))" strokeWidth={0.8} />
          ))}
          <text x={s.x(lim) - 4} y={s.y(0) - 6} fontSize={10} fill={C.fg} textAnchor="end">
            {xLabel} →
          </text>
          <text x={s.x(0) + 6} y={s.y(lim) + 12} fontSize={10} fill={C.fg}>
            ↑ {yLabel}
          </text>
        </>
      )}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

const hsl = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim().split(/[\s,]+/).join(" ");

/**
 * A 16 × 16 picture. "ink" draws 0…1 as foreground ink; "signed" draws a
 * component: teal where it adds ink, amber where it takes it away.
 */
export const PixelImage: React.FC<{ pixels: number[]; mode?: "ink" | "signed"; label: string; className?: string }> = ({ pixels, mode = "ink", label, className }) => {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  React.useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const fg = hsl("--foreground");
    const pos = hsl("--viz-current");
    const neg = hsl("--viz-compare");
    const max = mode === "signed" ? Math.max(...pixels.map(Math.abs), 1e-9) : 1;
    ctx.clearRect(0, 0, DIGIT_SIZE, DIGIT_SIZE);
    pixels.forEach((v, i) => {
      const a = mode === "signed" ? Math.abs(v) / max : Math.max(0, Math.min(1, v));
      if (a < 0.01) return;
      ctx.fillStyle = `hsl(${mode === "signed" ? (v >= 0 ? pos : neg) : fg} / ${a.toFixed(3)})`;
      ctx.fillRect(i % DIGIT_SIZE, Math.floor(i / DIGIT_SIZE), 1, 1);
    });
  }, [pixels, mode, theme]);
  return (
    <canvas
      ref={ref}
      width={DIGIT_SIZE}
      height={DIGIT_SIZE}
      role="img"
      aria-label={label}
      className={`block aspect-square w-full rounded-md border border-ink/[0.06] bg-well/30 ${className ?? ""}`}
      style={{ imageRendering: "pixelated" }}
    />
  );
};
