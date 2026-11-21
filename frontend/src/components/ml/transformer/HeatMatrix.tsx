// A matrix as a grid of coloured cells: teal for positive, red for negative,
// stronger for bigger. Attention weights (0–1) use one colour instead. The
// shape is always printed, since following shapes is half the lesson.

import * as React from "react";

import type { Matrix } from "../../../lib/ml/transformer";
import { cn } from "../../../lib/utils";
import { C } from "../colors";

interface Props {
  name: React.ReactNode;
  m: Matrix;
  rows?: readonly string[];
  /** "signed" for activations, "weights" for 0–1 attention shares. */
  kind?: "signed" | "weights";
  /** Print the number in each cell (only for small matrices). */
  values?: boolean;
  /** Cell size in px. */
  cell?: number;
  /** Scale colours to this absolute value instead of the matrix's own maximum. */
  maxAbs?: number;
  highlightRow?: number;
  /** Space between cells in px; 0 draws a solid image (for big matrices). */
  gap?: number;
  className?: string;
}

const fmt = (v: number) => (v === -Infinity ? "−∞" : Math.abs(v) < 0.005 ? "0" : v.toFixed(2).replace("-", "−").replace(/^(−?)0\./, "$1."));

export const HeatMatrix: React.FC<Props> = ({ name, m, rows, kind = "signed", values = false, cell = 30, maxAbs, highlightRow, gap = 2, className }) => {
  const finite = m.flat().filter(Number.isFinite);
  const max = maxAbs ?? Math.max(1e-9, ...finite.map(Math.abs));
  const c = m[0]?.length ?? 0;
  const color = (v: number) => {
    if (v === -Infinity) return "transparent";
    if (kind === "weights") return `color-mix(in srgb, ${C.violet} ${Math.round(Math.min(1, v) * 85)}%, transparent)`;
    const t = Math.min(1, Math.abs(v) / max);
    return `color-mix(in srgb, ${v >= 0 ? C.teal : C.red} ${Math.round(t * 80)}%, transparent)`;
  };
  return (
    <figure className={cn("m-0 inline-block min-w-0 align-top", className)}>
      <figcaption className="mb-1 flex items-baseline gap-2 text-xs">
        <span className="font-semibold text-foreground">{name}</span>
        <span className="font-mono text-muted-foreground">
          {m.length} × {c}
        </span>
      </figcaption>
      <div className="flex">
        {rows && (
          <div className="mr-1 flex flex-col" style={{ gap }}>
            {rows.map((r, i) => (
              <span
                key={i}
                className={cn("flex items-center justify-end pr-0.5 text-[11px] text-muted-foreground", highlightRow === i && "font-semibold text-foreground")}
                style={{ height: cell }}
              >
                {r}
              </span>
            ))}
          </div>
        )}
        <div className="grid" style={{ gridTemplateColumns: `repeat(${c}, ${cell}px)`, gap }} role="img" aria-label={`${typeof name === "string" ? name : "matrix"}, ${m.length} by ${c}`}>
          {m.flatMap((r, i) =>
            r.map((v, j) => (
              <span
                key={`${i}-${j}`}
                title={`row ${i + 1}, column ${j + 1}: ${v === -Infinity ? "−∞ (masked)" : v.toFixed(4)}`}
                className={cn(
                  "flex items-center justify-center font-mono text-[10px] tabular-nums text-foreground",
                  gap > 0 && "rounded-[3px]",
                  v === -Infinity && "border border-dashed border-white/15 text-muted-foreground",
                  highlightRow !== undefined && highlightRow !== i && "opacity-35",
                )}
                style={{ height: cell, background: v === -Infinity ? undefined : color(v), outline: v === -Infinity || gap === 0 ? undefined : "1px solid hsl(var(--border) / 0.5)" }}
              >
                {values ? fmt(v) : null}
              </span>
            )),
          )}
        </div>
      </div>
    </figure>
  );
};

/** An operator between matrices: +, ×, =, →. */
export const Op: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="self-center px-1 font-mono text-lg text-muted-foreground" aria-hidden>
    {children}
  </span>
);
