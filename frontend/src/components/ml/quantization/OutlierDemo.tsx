// One big number stretches the steps for everything that shares them.

import * as React from "react";

import { bitsEach, ODD_ONE, ordinaryError, quantize, rowWith } from "../../../lib/ml/quantization";
import { C } from "../colors";
import { Dial } from "../kvCache/controls";
import { Segmented, Stat } from "../shared";

const BITS = 4;
const W = 420;
const H = 170;
const MID = 118;
const col = (i: number) => 10 + (i + 0.5) * ((W - 20) / 32);
const BLOCKS = [
  { value: 32, label: "All 32 together" },
  { value: 8, label: "Blocks of 8" },
];

export const OutlierDemo: React.FC = () => {
  const [odd, setOdd] = React.useState(2);
  const [block, setBlock] = React.useState(32);
  const row = React.useMemo(() => rowWith(odd), [odd]);
  const rounded = quantize(row, BITS, block);
  const error = ordinaryError(row, rounded);
  const calm = ordinaryError(rowWith(0.2), quantize(rowWith(0.2), BITS, 32));
  const y = (v: number) => MID - Math.max(-0.45, Math.min(0.62, v)) * 160;
  const width = (W - 20) / 32;
  return (
    <div className="space-y-5">
      <div className="grid items-end gap-5 sm:grid-cols-2">
        <Dial label="Size of the odd one out" value={odd} min={0.2} max={3} step={0.1} show={odd.toFixed(1)} onChange={setOdd} />
        <Segmented label="Numbers that share a scale" value={block} onChange={setBlock} options={BLOCKS} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block h-auto w-full max-w-xl" role="img" aria-label={`32 numbers stored in 4 bits. The ordinary ones are off by ${error.toFixed(3)} on average`}>
        {Array.from({ length: 32 / block }, (_, b) => (
          <rect key={b} x={10 + b * block * width + 1} y={6} width={block * width - 2} height={H - 12} rx={8} fill={C.fg} fillOpacity={b % 2 ? 0.02 : 0.05} stroke={C.grid} />
        ))}
        <line x1={10} x2={W - 10} y1={MID} y2={MID} stroke={C.grid} />
        {row.map((v, i) => (
          <g key={i}>
            <line x1={col(i)} x2={col(i)} y1={y(v)} y2={y(rounded[i])} stroke={C.redText} strokeWidth={2} />
            <circle cx={col(i)} cy={y(v)} r={3.6} fill={C.amber} />
            <rect x={col(i) - 3.6} y={y(rounded[i]) - 1.6} width={7.2} height={3.2} rx={1} fill={C.teal} />
          </g>
        ))}
        {odd > 0.62 && (
          <text x={col(ODD_ONE) + 9} y={23} fontSize={13} fill={C.fg}>
            ↑ {odd.toFixed(1)}, off the chart
          </text>
        )}
      </svg>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground" aria-label="Colour key">
        {[
          ["The real number", C.amber],
          ["What gets stored", C.teal],
          ["The mistake", C.redText],
        ].map(([label, color]) => (
          <li key={label} className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm" style={{ background: color }} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
      <dl className="grid gap-2 sm:grid-cols-3" aria-live="polite">
        <Stat label="Ordinary numbers are off by" value={error.toFixed(4)} tone={error > calm * 2 ? C.redText : C.teal} />
        <Stat label="Compared with no odd one out" value={error > calm * 1.05 ? `${(error / calm).toFixed(1)}× worse` : "No worse"} />
        <Stat label="Real cost for each number" value={`${bitsEach(BITS, block)} bits`} />
      </dl>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        The steps must stretch to reach the biggest number, so the ordinary ones are left with only a few to share. In small blocks, one odd number spoils only its own block. The price: every block
        stores two extra 16-bit numbers of its own. That's one reason a “4-bit” file takes more than 4 bits for each number.
      </p>
    </div>
  );
};
