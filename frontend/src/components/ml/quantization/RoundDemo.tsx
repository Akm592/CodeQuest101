// One number on a line, pulled to the nearest step.

import * as React from "react";

import { levels, snap } from "../../../lib/ml/quantization";
import { C } from "../colors";
import { Dial } from "../kvCache/controls";
import { Segmented, Stat } from "../shared";

const W = 420;
const PAD = 20;
const x = (v: number) => PAD + ((v + 1) / 2) * (W - PAD * 2);
const show = (v: number, digits = 4) => v.toFixed(digits).replace("-", "−");

export const RoundDemo: React.FC = () => {
  const [bits, setBits] = React.useState(3);
  const [value, setValue] = React.useState(0.37);
  const rounded = snap(value, -1, 1, bits);
  const gap = Math.abs(rounded - value);
  return (
    <div className="space-y-5">
      <Segmented label="Bits for each number" value={bits} onChange={setBits} options={[2, 3, 4, 5, 8].map((v) => ({ value: v, label: String(v) }))} />
      <Dial label="The number" value={value} min={-1} max={1} step={0.01} show={show(value, 2)} onChange={setValue} />
      <svg viewBox={`0 0 ${W} 96`} className="mx-auto block h-auto w-full max-w-xl" role="img" aria-label={`${show(value, 2)} is rounded to ${show(rounded)}, with ${2 ** bits} steps to choose from`}>
        <line x1={x(-1)} x2={x(1)} y1={58} y2={58} stroke={C.muted} strokeWidth={1.5} />
        {levels(-1, 1, bits).map((l) => (
          <line key={l} x1={x(l)} x2={x(l)} y1={bits > 5 ? 53 : 48} y2={bits > 5 ? 63 : 68} stroke={C.teal} strokeWidth={bits > 5 ? 0.8 : 2} />
        ))}
        {gap > 0.004 && <line x1={x(value)} x2={x(rounded)} y1={30} y2={30} stroke={C.redText} strokeWidth={3} />}
        <path d={`M${x(value)},30 V58`} stroke={C.amber} strokeWidth={1.5} strokeDasharray="3 3" />
        <circle cx={x(value)} cy={30} r={6} fill={C.amber} />
        <circle cx={x(rounded)} cy={58} r={7} fill={C.teal} />
        <text x={x(-1)} y={88} textAnchor="middle" fontSize={13} fill={C.muted}>
          −1
        </text>
        <text x={x(0)} y={88} textAnchor="middle" fontSize={13} fill={C.muted}>
          0
        </text>
        <text x={x(1)} y={88} textAnchor="middle" fontSize={13} fill={C.muted}>
          1
        </text>
      </svg>
      <dl className="grid gap-2 sm:grid-cols-3" aria-live="polite">
        <Stat label="Steps to choose from" value={2 ** bits} />
        <Stat label="Stored as" value={show(rounded)} tone={C.teal} />
        <Stat label="Off by" value={gap.toFixed(4)} tone={gap > 0.05 ? C.redText : undefined} />
      </dl>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        Every bit you take away halves the number of steps, so they end up about twice as far apart. Models are usually trained and shared with 16 bits for each number.
      </p>
    </div>
  );
};
