// Pieces shared by the LoRA demos: the map of what a network answers, and the
// score bars next to it.

import * as React from "react";

import { type Net, predict, TASKS, type TaskId } from "../../../lib/ml/lora";
import { C } from "../colors";

const CELLS = 32;
const SIZE = 160;

export const pct = (v: number) => `${Math.round(v * 100)}%`;

/** The task's true wavy line, as an SVG path. */
function linePath(task: TaskId): string {
  const a = (TASKS[task].degrees * Math.PI) / 180;
  return Array.from({ length: 81 }, (_, i) => {
    const u = -1.6 + i * 0.04;
    const v = 0.45 * Math.sin(3.2 * u);
    const x = u * Math.cos(a) - v * Math.sin(a);
    const y = u * Math.sin(a) + v * Math.cos(a);
    return `${i ? "L" : "M"}${(((x + 1) / 2) * SIZE).toFixed(1)},${(((1 - y) / 2) * SIZE).toFixed(1)}`;
  }).join(" ");
}

/** Shading is the network's answer everywhere. The dashed line is the right answer. */
export const TaskMap: React.FC<{ net: Net; task: TaskId; label: string }> = ({ net, task, label }) => {
  const clip = React.useId();
  const step = SIZE / CELLS;
  const paths = React.useMemo(() => {
    const out = ["", ""];
    const above = (col: number, row: number) => (predict(net, ((col + 0.5) / CELLS) * 2 - 1, 1 - ((row + 0.5) / CELLS) * 2) > 0.5 ? 1 : 0);
    for (let row = 0; row < CELLS; row++) {
      // One strip for each stretch of equal answers, a hair too big so no gaps show.
      let from = 0;
      let side = above(0, row);
      for (let col = 1; col <= CELLS; col++) {
        const next = col < CELLS ? above(col, row) : -1;
        if (next === side) continue;
        const width = (col - from) * step + 0.2;
        out[side] += `M${from * step},${row * step}h${width}v${step + 0.2}h${-width}z`;
        from = col;
        side = next;
      }
    }
    return out;
  }, [net, step]);
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="block h-auto w-full rounded-xl border border-ink/[0.08]" role="img" aria-label={label}>
      <clipPath id={clip}>
        <rect width={SIZE} height={SIZE} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d={paths[0]} fill={C.teal} opacity={0.55} />
        <path d={paths[1]} fill={C.amber} opacity={0.55} />
        <path d={linePath(task)} fill="none" stroke="hsl(var(--background))" strokeWidth={4} />
        <path d={linePath(task)} fill="none" stroke={C.fg} strokeWidth={1.8} strokeDasharray="5 4" />
      </g>
    </svg>
  );
};

/** One labelled bar from 0 to 100%. */
export const ScoreBar: React.FC<{ label: string; value: number; strong?: boolean }> = ({ label, value, strong }) => (
  <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_2.75rem] items-center gap-2 text-sm">
    <span className={strong ? "font-medium text-foreground" : "text-muted-foreground"}>{label}</span>
    <span className="h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden="true">
      <span className="block h-full rounded-full" style={{ width: pct(value), background: value >= 0.85 ? C.green : C.amber }} />
    </span>
    <span className="text-right font-mono tabular-nums text-foreground">{pct(value)}</span>
  </div>
);
