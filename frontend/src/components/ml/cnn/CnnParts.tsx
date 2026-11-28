// Pictures for the CNN page: a pixel grid (an image, a kernel or a feature
// map, with an optional sliding window), an editable 3×3 kernel, the training
// curves and the class-probability bars.

import * as React from "react";

import type { Grid } from "../../../lib/ml/cnn";
import { C } from "../colors";

/** Positive values in teal, negative in amber; ink (0…1) in the foreground colour. */
export const valueColor = (v: number, mode: "ink" | "signed") => (mode === "ink" ? C.fg : v >= 0 ? C.teal : C.amber);

export interface Window {
  top: number;
  left: number;
  size: number;
  color?: string;
}

export const GridView: React.FC<{
  grid: (number | null)[][];
  mode?: "ink" | "signed";
  /** The value that maps to full colour; defaults to the grid's largest |value|. */
  max?: number;
  window?: Window | null;
  /** Rings of zero padding drawn (dashed) around the grid. */
  pad?: number;
  numbers?: boolean;
  /** Called with the cell under the pointer, or null when it leaves. */
  onHover?: (cell: { row: number; col: number } | null) => void;
  selected?: { row: number; col: number } | null;
  label: string;
  className?: string;
}> = ({ grid, mode = "signed", max, window: win, pad = 0, numbers, onHover, selected, label, className }) => {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const H = h + 2 * pad;
  const W = w + 2 * pad;
  const top = max ?? Math.max(1e-9, ...grid.flat().map((v) => Math.abs(v ?? 0)));
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : Math.abs(v) < 10 ? v.toFixed(1) : v.toFixed(0));
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!onHover) return;
    const r = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(((e.clientX - r.left) / r.width) * W) - pad;
    const row = Math.floor(((e.clientY - r.top) / r.height) * H) - pad;
    onHover(row >= 0 && row < h && col >= 0 && col < w ? { row, col } : null);
  };
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={`block h-auto w-full select-none rounded-md border border-white/[0.06] bg-black/30 ${onHover ? "cursor-crosshair touch-none" : ""} ${className ?? ""}`}
      role="img"
      aria-label={label}
      onPointerMove={onHover ? pick : undefined}
      onPointerDown={onHover ? pick : undefined}
      onPointerLeave={onHover ? () => onHover(null) : undefined}
    >
      {pad > 0 &&
        Array.from({ length: H }, (_, r) =>
          Array.from({ length: W }, (_, c) =>
            r < pad || r >= H - pad || c < pad || c >= W - pad ? (
              <rect key={`p${r}-${c}`} x={c + 0.06} y={r + 0.06} width={0.88} height={0.88} fill="none" stroke={C.grid} strokeWidth={0.04} strokeDasharray="0.12 0.1" />
            ) : null,
          ),
        )}
      {grid.map((row, r) =>
        row.map((v, c) => {
          if (v === null) return <rect key={`${r}-${c}`} x={c + pad + 0.06} y={r + pad + 0.06} width={0.88} height={0.88} fill="none" stroke={C.grid} strokeWidth={0.04} />;
          const a = Math.min(1, Math.abs(v) / top);
          return (
            <g key={`${r}-${c}`}>
              <rect x={c + pad} y={r + pad} width={1} height={1} fill={valueColor(v, mode)} fillOpacity={a < 0.01 ? 0 : 0.12 + 0.88 * a} />
              {numbers && (
                <text x={c + pad + 0.5} y={r + pad + 0.62} fontSize={0.36} textAnchor="middle" fill={a > 0.55 ? "hsl(var(--background))" : C.fg} fontFamily="ui-monospace, monospace">
                  {fmt(v)}
                </text>
              )}
            </g>
          );
        }),
      )}
      {numbers &&
        Array.from({ length: H + 1 }, (_, i) => <line key={`h${i}`} x1={0} x2={W} y1={i} y2={i} stroke={C.grid} strokeWidth={0.03} />)}
      {numbers &&
        Array.from({ length: W + 1 }, (_, i) => <line key={`v${i}`} y1={0} y2={H} x1={i} x2={i} stroke={C.grid} strokeWidth={0.03} />)}
      {selected && <rect x={selected.col + pad + 0.04} y={selected.row + pad + 0.04} width={0.92} height={0.92} fill="none" stroke={C.red} strokeWidth={0.12} />}
      {win && (
        <rect
          x={win.left + 0.04}
          y={win.top + 0.04}
          width={win.size - 0.08}
          height={win.size - 0.08}
          fill="none"
          stroke={win.color ?? C.red}
          strokeWidth={Math.max(0.1, W / 90)}
          rx={0.12}
        />
      )}
    </svg>
  );
};

// ---------------------------------------------------------------------------

/** A 3×3 grid of number inputs. */
export const KernelEditor: React.FC<{ kernel: Grid; onChange: (k: Grid) => void; label: string }> = ({ kernel, onChange, label }) => (
  <fieldset className="space-y-1.5">
    <legend className="text-sm font-medium text-muted-foreground">{label}</legend>
    <div className="grid w-fit grid-cols-3 gap-1">
      {kernel.map((row, r) =>
        row.map((v, c) => (
          <input
            key={`${r}-${c}`}
            type="number"
            inputMode="decimal"
            step={0.5}
            aria-label={`Kernel row ${r + 1}, column ${c + 1}`}
            value={Number.isInteger(v) ? v : +v.toFixed(3)}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n)) return;
              onChange(kernel.map((rr, i) => rr.map((x, j) => (i === r && j === c ? n : x))));
            }}
            className="h-11 w-16 rounded-lg border border-white/10 bg-black/30 text-center font-mono text-sm tabular-nums text-foreground focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/25"
            style={{ color: v > 0 ? C.teal : v < 0 ? C.amber : undefined }}
          />
        )),
      )}
    </div>
  </fieldset>
);

// ---------------------------------------------------------------------------

/** Train and test accuracy after each epoch. */
export const AccuracyChart: React.FC<{ train: number[]; test: number[]; epochs: number }> = ({ train, test, epochs }) => {
  const W = 320;
  const H = 150;
  const pad = { l: 30, r: 8, t: 8, b: 20 };
  const x = (i: number) => pad.l + (i / Math.max(1, epochs)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v) * (H - pad.t - pad.b);
  const line = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join("");
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Accuracy after each epoch. Training: ${train.map((v) => Math.round(v * 100)).join(", ")}%. Test: ${test.map((v) => Math.round(v * 100)).join(", ")}%.`}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={C.grid} strokeWidth={0.6} />
            <text x={pad.l - 4} y={y(t) + 3} fontSize={9} fill={C.muted} textAnchor="end">
              {t * 100}%
            </text>
          </g>
        ))}
        <line x1={pad.l} x2={W - pad.r} y1={y(0.1)} y2={y(0.1)} stroke={C.muted} strokeDasharray="3 3" strokeWidth={0.8} />
        <text x={W - pad.r} y={y(0.1) - 3} fontSize={8.5} fill={C.muted} textAnchor="end">
          guessing: 10%
        </text>
        {train.length > 0 && <path d={line(train)} fill="none" stroke={C.teal} strokeWidth={2} />}
        {test.length > 0 && <path d={line(test)} fill="none" stroke={C.amber} strokeWidth={2} />}
        {train.map((v, i) => (
          <circle key={`a${i}`} cx={x(i + 1)} cy={y(v)} r={2.4} fill={C.teal} />
        ))}
        {test.map((v, i) => (
          <circle key={`b${i}`} cx={x(i + 1)} cy={y(v)} r={2.4} fill={C.amber} />
        ))}
        <text x={pad.l} y={H - 5} fontSize={9} fill={C.muted}>
          epoch 0
        </text>
        <text x={W - pad.r} y={H - 5} fontSize={9} fill={C.muted} textAnchor="end">
          {epochs}
        </text>
      </svg>
    </figure>
  );
};

/** One bar per digit, the predicted one highlighted. */
export const ProbBars: React.FC<{ probs: number[]; truth: number }> = ({ probs, truth }) => {
  const best = probs.indexOf(Math.max(...probs));
  return (
    <ul className="space-y-1" aria-label="How likely the network thinks each digit is">
      {probs.map((p, d) => (
        <li key={d} className="flex items-center gap-2 font-mono text-xs tabular-nums">
          <span className="w-3 text-muted-foreground">{d}</span>
          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
            <span className="block h-full rounded-full" style={{ width: `${(p * 100).toFixed(1)}%`, background: d === best ? (d === truth ? C.green : C.red) : C.muted }} />
          </span>
          <span className="w-10 text-right text-muted-foreground">{Math.round(p * 100)}%</span>
        </li>
      ))}
    </ul>
  );
};
