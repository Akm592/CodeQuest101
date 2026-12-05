// Plots for the Logistic Regression page: students on 0/1 rails with a line or
// a sigmoid, the two loss curves, and the 2-D probability map.

import * as React from "react";

import { boundaryAt, features, logit, type Model, type Point2, pointLoss, predict, type Student } from "../../../lib/ml/logistic";
import { C } from "../colors";
import { Plot, type Scale } from "../shared";
import { NEG, POS } from "./logisticColors";
import { useTheme } from "../../../lib/theme";


// ---------------------------------------------------------------------------

export const StudentPlot: React.FC<{
  students: Student[];
  xMax: number;
  line?: { slope: number; intercept: number } | null;
  model?: Model | null;
  /** Draw each student's gap to the curve, which is what the log-loss charges for. */
  gaps?: boolean;
  label: string;
  height?: number;
}> = ({ students, xMax, line, model, gaps, label, height = 300 }) => {
  const ticks = Array.from({ length: Math.floor(xMax / 2) + 1 }, (_, i) => i * 2);
  // The line's label goes on whichever side of its marker is away from the sigmoid's.
  const sigX = model && Math.abs(model.w[0]) > 1e-6 ? -model.b / model.w[0] : null;
  const linX = line ? (0.5 - line.intercept) / line.slope : null;
  const cross = (s: Scale, x: number, tone: string, text: string, dy: number, right: boolean) =>
    x > 0 && x < xMax && (
      <g>
        <line x1={s.x(x)} x2={s.x(x)} y1={s.y(-0.3)} y2={s.y(1.3)} stroke={tone} strokeDasharray="3 4" strokeOpacity={0.8} />
        <text x={s.x(x) + (right ? 5 : -5)} y={s.y(dy)} fontSize={11} fill={tone} textAnchor={right ? "start" : "end"}>
          {text}
        </text>
      </g>
    );
  return (
    <Plot xDomain={[0, xMax]} yDomain={[-0.35, 1.35]} ticks={ticks} yTicks={[0, 0.5, 1]} width={520} height={height} label={label}>
      {(s) => (
        <>
          <rect x={s.x(0)} y={s.y(0)} width={s.x(xMax) - s.x(0)} height={s.y(-0.35) - s.y(0)} fill={C.red} fillOpacity={0.06} />
          <rect x={s.x(0)} y={s.y(1.35)} width={s.x(xMax) - s.x(0)} height={s.y(1) - s.y(1.35)} fill={C.red} fillOpacity={0.06} />
          {model && gaps &&
            students.map((st, i) => {
              const p = predict(model, [st.hours]);
              const loss = pointLoss(p, st.passed);
              return <line key={i} x1={s.x(st.hours)} x2={s.x(st.hours)} y1={s.y(st.passed)} y2={s.y(p)} stroke={C.red} strokeOpacity={Math.min(1, 0.25 + loss / 2)} strokeWidth={1.5 + Math.min(4, loss * 1.5)} />;
            })}
          {line && (
            <>
              <line x1={s.x(0)} y1={s.y(line.intercept)} x2={s.x(xMax)} y2={s.y(line.intercept + line.slope * xMax)} stroke={C.red} strokeWidth={2.5} />
              {linX !== null && cross(s, linX, C.redText, "line crosses 0.5", 1.18, sigX === null || linX >= sigX)}
            </>
          )}
          {model && (
            <>
              <path
                d={Array.from({ length: 121 }, (_, i) => {
                  const x = (i / 120) * xMax;
                  return `${i ? "L" : "M"}${s.x(x).toFixed(1)},${s.y(predict(model, [x])).toFixed(1)}`;
                }).join(" ")}
                fill="none"
                stroke={C.violet}
                strokeWidth={3}
              />
              {sigX !== null && cross(s, sigX, C.violet, "p = 0.5", 1.18, linX === null || sigX > linX)}
            </>
          )}
          {students.map((st, i) => (
            <circle key={i} cx={s.x(st.hours)} cy={s.y(st.passed)} r={6} fill={st.passed ? POS : NEG} stroke="hsl(var(--background))" strokeWidth={1.5}>
              <title>
                {st.hours} hours: {st.passed ? "passed" : "failed"}
                {model ? `, model says ${(predict(model, [st.hours]) * 100).toFixed(0)}% chance of passing` : ""}
              </title>
            </circle>
          ))}
        </>
      )}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

/** −ln p against (1 − p)² for a point whose true label is 1. */
export const LossCurves: React.FC<{ p: number }> = ({ p }) => {
  const top = 4.6;
  const path = (f: (q: number) => number) =>
    Array.from({ length: 200 }, (_, i) => {
      const q = 0.005 + (i / 199) * 0.995;
      return [q, Math.min(top, f(q))];
    });
  return (
    <Plot xDomain={[0, 1]} yDomain={[0, top]} ticks={[0, 0.25, 0.5, 0.75, 1]} yTicks={[0, 1, 2, 3, 4]} width={480} height={300} label={`Loss for a student who passed, if the model says ${p.toFixed(2)}: log-loss ${(-Math.log(p)).toFixed(2)}, squared error ${((1 - p) ** 2).toFixed(2)}`}>
      {(s) => {
        const d = (pts: number[][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${s.x(x).toFixed(1)},${s.y(y).toFixed(1)}`).join(" ");
        const ll = Math.min(top, -Math.log(p));
        const se = (1 - p) ** 2;
        return (
          <>
            <path d={d(path((q) => -Math.log(q)))} fill="none" stroke={C.violet} strokeWidth={3} />
            <path d={d(path((q) => (1 - q) ** 2))} fill="none" stroke={C.muted} strokeWidth={2} strokeDasharray="5 4" />
            <line x1={s.x(p)} x2={s.x(p)} y1={s.y(0)} y2={s.y(top)} stroke={C.grid} />
            <circle cx={s.x(p)} cy={s.y(ll)} r={6} fill={C.violet} />
            <circle cx={s.x(p)} cy={s.y(se)} r={5} fill={C.muted} />
          </>
        );
      }}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

const GRID = 72;

/** The plane coloured by the model's probability, the boundary where p = threshold, and the points. */
export const ProbabilityMap: React.FC<{ points: Point2[]; model: Model | null; squares: boolean; threshold?: number; label: string }> = ({
  points,
  model,
  squares,
  threshold = 0.5,
  label,
}) => {
  // The shading is painted pixel by pixel on a small canvas, then drawn smoothed as one image.
  const [shade, setShade] = React.useState<string | null>(null);
  const theme = useTheme();
  React.useEffect(() => {
    if (!model) {
      setShade(null);
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = GRID;
    canvas.height = GRID;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const css = getComputedStyle(document.documentElement);
    const tone = (v: string) => css.getPropertyValue(v).trim().split(/[\s,]+/).join(" ");
    const pos = tone("--viz-current");
    const neg = tone("--viz-compare");
    for (let i = 0; i < GRID; i++)
      for (let j = 0; j < GRID; j++) {
        const p = predict(model, features({ x: ((i + 0.5) / GRID) * 10, y: ((GRID - j - 0.5) / GRID) * 10 }, squares));
        const a = 0.05 + (0.4 * Math.abs(p - threshold)) / Math.max(threshold, 1 - threshold);
        ctx.fillStyle = `hsl(${p >= threshold ? pos : neg} / ${a.toFixed(3)})`;
        ctx.fillRect(i, j, 1, 1);
      }
    setShade(canvas.toDataURL());
  }, [model, squares, threshold, theme]);
  const b = model ? boundaryAt(model, logit(threshold)) : { kind: "none" as const };
  return (
    <Plot
      xDomain={[0, 10]}
      yDomain={[0, 10]}
      ticks={[0, 2, 4, 6, 8, 10]}
      width={440}
      height={420}
      label={label}
      background={(s) =>
        shade && <image href={shade} x={s.x(0)} y={s.y(10)} width={s.x(10) - s.x(0)} height={s.y(0) - s.y(10)} preserveAspectRatio="none" />
      }
    >
      {(s) => (
        <>
          {b.kind === "line" &&
            (Math.abs(b.b) > Math.abs(b.a) ? (
              <line x1={s.x(-1)} y1={s.y(-(b.a * -1 + b.c) / b.b)} x2={s.x(11)} y2={s.y(-(b.a * 11 + b.c) / b.b)} stroke={C.fg} strokeWidth={2} />
            ) : (
              <line x1={s.x(-(b.b * -1 + b.c) / b.a)} y1={s.y(-1)} x2={s.x(-(b.b * 11 + b.c) / b.a)} y2={s.y(11)} stroke={C.fg} strokeWidth={2} />
            ))}
          {b.kind === "circle" && <circle cx={s.x(b.cx)} cy={s.y(b.cy)} r={s.x(b.r) - s.x(0)} fill="none" stroke={C.fg} strokeWidth={2} />}
          {points.map((p, i) => {
            const wrong = model ? (predict(model, features(p, squares)) >= threshold ? 1 : 0) !== p.label : false;
            return (
              <g key={i}>
                {wrong && <circle cx={s.x(p.x)} cy={s.y(p.y)} r={10} fill="none" stroke={C.red} strokeWidth={2} />}
                <circle cx={s.x(p.x)} cy={s.y(p.y)} r={5.5} fill={p.label ? POS : NEG} stroke="hsl(var(--background))" strokeWidth={1.5}>
                  <title>
                    ({p.x}, {p.y}): class {p.label}
                    {model ? `, p = ${predict(model, features(p, squares)).toFixed(3)}` : ""}
                  </title>
                </circle>
              </g>
            );
          })}
        </>
      )}
    </Plot>
  );
};
