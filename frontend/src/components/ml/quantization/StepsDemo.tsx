// The same 16 steps, spread evenly or gathered where most numbers are.

import * as React from "react";

import { bellBlocks, EVEN, nearest, NF4 } from "../../../lib/ml/quantization";
import { C } from "../colors";
import { Segmented, Stat } from "../shared";

const NUMBERS = bellBlocks(60, 5);
const BINS = 48;
const COUNTS = NUMBERS.reduce((c, v) => {
  c[Math.min(BINS - 1, Math.floor(((v + 1) / 2) * BINS))]++;
  return c;
}, new Array<number>(BINS).fill(0));
const TOP = Math.max(...COUNTS);
const off = (steps: number[]) => NUMBERS.reduce((s, v) => s + Math.abs(nearest(v, steps) - v), 0) / NUMBERS.length;
const ERRORS = { even: off(EVEN), nf4: off(NF4) };
const W = 420;
const x = (v: number) => 12 + ((v + 1) / 2) * (W - 24);

export const StepsDemo: React.FC = () => {
  const [kind, setKind] = React.useState<"even" | "nf4">("even");
  const steps = kind === "even" ? EVEN : NF4;
  return (
    <div className="space-y-5">
      <Segmented
        label="Where the 16 steps go"
        value={kind}
        onChange={setKind}
        options={[
          { value: "even", label: "Evenly spaced" },
          { value: "nf4", label: "Where the numbers are" },
        ]}
      />
      <svg viewBox={`0 0 ${W} 150`} className="mx-auto block h-auto w-full max-w-xl" role="img" aria-label={`A bell-shaped pile of numbers with 16 steps ${kind === "even" ? "spread evenly" : "closer together in the middle"}`}>
        {COUNTS.map((c, i) => {
          const h = (c / TOP) * 104;
          return <rect key={i} x={12 + (i * (W - 24)) / BINS + 0.5} y={112 - h} width={(W - 24) / BINS - 1} height={h} fill={C.amber} opacity={0.55} />;
        })}
        <line x1={12} x2={W - 12} y1={112} y2={112} stroke={C.muted} />
        {steps.map((s, i) => (
          <line key={i} x1={x(s)} x2={x(s)} y1={112} y2={130} stroke={C.teal} strokeWidth={2.5} />
        ))}
        <text x={x(0)} y={146} textAnchor="middle" fontSize={13} fill={C.muted}>
          0
        </text>
        <text x={12} y={146} fontSize={13} fill={C.muted}>
          smallest
        </text>
        <text x={W - 12} y={146} textAnchor="end" fontSize={13} fill={C.muted}>
          largest
        </text>
      </svg>
      <dl className="grid gap-2 sm:grid-cols-2" aria-live="polite">
        <Stat label="Average mistake" value={ERRORS[kind].toFixed(4)} tone={kind === "nf4" ? C.teal : undefined} />
        <Stat label="Compared with even steps" value={kind === "even" ? "–" : `${Math.round((1 - ERRORS.nf4 / ERRORS.even) * 100)}% smaller`} />
      </dl>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        Most of a model's weights are close to zero, in a pile like this one. So it pays to put more steps in the middle and fewer at the edges. This set of steps is called <strong className="text-foreground">NF4</strong>,
        and it comes from the QLoRA paper. The numbers here are random ones with the same kind of shape.
      </p>
    </div>
  );
};
