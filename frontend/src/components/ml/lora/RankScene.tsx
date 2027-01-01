// One big square matrix next to the two thin ones LoRA trains instead.

import { motion } from "framer-motion";
import * as React from "react";

import { loraSize } from "../../../lib/ml/lora";
import { Slider } from "../../ui/slider";
import { C } from "../colors";
import { useMove } from "../moe/motion";
import { Segmented, Stat } from "../shared";

const WIDTHS = [
  { value: 768, label: "768 (GPT-2 small)" },
  { value: 4096, label: "4,096 (a 7B model)" },
];
const SIDE = 130;
const TOP = 34;
const whole = (n: number) => n.toLocaleString("en-US");

export const RankScene: React.FC = () => {
  const [width, setWidth] = React.useState(4096);
  const [rank, setRank] = React.useState(8);
  const move = useMove();
  const size = loraSize(width, rank);
  // To scale would be invisible at small ranks, so never thinner than 3.
  const thin = Math.max(3, (rank / width) * SIDE);
  const exact = thin > 3;
  return (
    <div className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Segmented label="Width of the matrix" value={width} onChange={setWidth} options={WIDTHS} />
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="font-medium text-muted-foreground">Rank (r)</span>
            <span className="font-mono tabular-nums text-foreground">{rank}</span>
          </div>
          <Slider value={[rank]} min={1} max={64} step={1} onValueChange={([v]) => setRank(v)} aria-label="Rank" />
        </div>
      </div>
      <svg viewBox="0 0 400 196" className="mx-auto block h-auto w-full max-w-xl" role="img" aria-label={`A frozen square matrix W, ${whole(width)} by ${whole(width)}, plus B, ${whole(width)} by ${rank}, times A, ${rank} by ${whole(width)}`}>
        <rect x={10} y={TOP} width={SIDE} height={SIDE} rx={6} fill={C.idle} fillOpacity={0.18} stroke={C.idle} />
        <text x={10 + SIDE / 2} y={TOP + 62} textAnchor="middle" fontSize={22} fontWeight={700} fill={C.fg}>
          W
        </text>
        <text x={10 + SIDE / 2} y={TOP + 82} textAnchor="middle" fontSize={13} fill={C.muted}>
          frozen
        </text>
        <text x={168} y={TOP + SIDE / 2 + 8} textAnchor="middle" fontSize={24} fill={C.fg}>
          +
        </text>
        <motion.rect initial={false} animate={{ width: thin }} transition={move(0.25)} x={206} y={TOP} height={SIDE} fill={C.teal} />
        <text x={207} y={TOP - 11} textAnchor="middle" fontSize={16} fontWeight={700} fill={C.fg}>
          B
        </text>
        <text x={238} y={TOP + SIDE / 2 + 7} textAnchor="middle" fontSize={20} fill={C.fg}>
          ×
        </text>
        <motion.rect initial={false} animate={{ height: thin, y: TOP + SIDE / 2 - thin / 2 }} transition={move(0.25)} x={256} width={SIDE} fill={C.violet} />
        <text x={256 + SIDE / 2} y={TOP + SIDE / 2 - 18} textAnchor="middle" fontSize={16} fontWeight={700} fill={C.fg}>
          A
        </text>
        <text x={296} y={188} textAnchor="middle" fontSize={13} fill={C.muted}>
          only these two are trained
        </text>
      </svg>
      <dl className="grid gap-2 sm:grid-cols-3" aria-live="polite">
        <Stat label="Train the whole matrix" value={whole(size.full)} />
        <Stat label="Train only B and A" value={whole(size.lora)} tone={C.teal} />
        <Stat label="Share of the numbers" value={`${(size.share * 100).toFixed(size.share < 0.01 ? 2 : 1)}%`} />
      </dl>
      <p className="text-sm leading-relaxed text-muted-foreground">
        A square matrix has width × width numbers. B and A together have 2 × width × rank. {exact ? "Everything here is drawn to scale." : "At this rank, B and A are really thinner than drawn. To scale, you couldn't see them."}
      </p>
    </div>
  );
};
