// Eight numbers, the 16 steps between their ends, and the codes that get stored.

import * as React from "react";

import { BLOCK, BLOCK_BITS, type BlockStep, levels, valueOf } from "../../../lib/ml/quantization";
import { C } from "../colors";

const W = 420;
const LO = Math.min(...BLOCK);
const HI = Math.max(...BLOCK);
const STEPS = levels(LO, HI, BLOCK_BITS);
const x = (v: number) => 24 + ((v - LO) / (HI - LO)) * (W - 48);
const two = (v: number) => v.toFixed(2).replace("-", "−");
const COL = (W - 8) / 8;

export const BlockScene: React.FC<{ step: BlockStep | null }> = ({ step }) => {
  const stepsShown = step !== null && step.phase !== "range";
  const codes = step?.codes ?? BLOCK.map(() => null);
  const back = step?.restored;
  const only = step?.phase === "store";
  return (
    <svg viewBox={`0 0 ${W} 176`} className="mx-auto block h-auto w-full max-w-2xl" role="img" aria-label={back ? `Restored: ${codes.map((c) => two(valueOf(c ?? 0, LO, HI, BLOCK_BITS))).join(", ")}` : `The numbers ${BLOCK.map(two).join(", ")}. Codes so far: ${codes.filter((c) => c !== null).join(", ") || "none"}`}>
      <line x1={x(LO)} x2={x(HI)} y1={40} y2={40} stroke={C.muted} strokeWidth={1.5} />
      {stepsShown &&
        STEPS.map((s, i) => (
          <g key={i}>
            <line x1={x(s)} x2={x(s)} y1={32} y2={48} stroke={C.teal} strokeWidth={step?.active !== null && step?.active !== undefined && codes[step.active] === i ? 4 : 1.8} />
            <text x={x(s)} y={63} textAnchor="middle" fontSize={11} fill={C.muted}>
              {i}
            </text>
          </g>
        ))}
      {BLOCK.map((v, i) => {
        const c = codes[i];
        const at = back && c !== null ? valueOf(c, LO, HI, BLOCK_BITS) : v;
        const on = step?.active === i || (step?.phase === "range" && (v === LO || v === HI));
        return <circle key={i} cx={x(at)} cy={back ? 40 : 18} r={on ? 6.5 : 4.5} fill={back ? C.teal : on ? C.amber : C.idle} />;
      })}
      {BLOCK.map((v, i) => {
        const c = codes[i];
        const on = step?.active === i;
        const left = 4 + i * COL;
        return (
          <g key={i}>
            <rect x={left + 2} y={82} width={COL - 4} height={34} rx={7} fill={C.amber} fillOpacity={only || back ? 0.05 : 0.2} stroke={on ? C.amber : C.grid} strokeWidth={on ? 2.5 : 1.2} />
            <text x={left + COL / 2} y={104} textAnchor="middle" fontSize={13.5} fill={only || back ? C.muted : C.fg}>
              {two(v)}
            </text>
            <rect x={left + 2} y={128} width={COL - 4} height={40} rx={7} fill={C.teal} fillOpacity={c === null ? 0 : 0.25} stroke={c === null ? C.grid : C.teal} strokeWidth={1.5} />
            <text x={left + COL / 2} y={153} textAnchor="middle" fontSize={back ? 13.5 : 16} fontWeight={600} fill={C.fg}>
              {c === null ? "" : back ? two(valueOf(c, LO, HI, BLOCK_BITS)) : c}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
