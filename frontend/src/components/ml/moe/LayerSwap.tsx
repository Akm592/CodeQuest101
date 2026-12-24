// Where the experts sit: one Transformer layer whose feed-forward block splits
// into eight experts and a router. The eight pieces are the same rectangles in
// both views, so the reader sees one block come apart.

import { motion } from "framer-motion";
import * as React from "react";

import { C } from "../colors";
import { Segmented } from "../shared";
import { useMove } from "./motion";

const LIT = [0, 3];

export const LayerSwap: React.FC = () => {
  const [split, setSplit] = React.useState(false);
  const move = useMove();
  const pieceX = (i: number) => (split ? 38 + i * 41 : 80 + i * 30);
  const pieceW = split ? 35 : 30;
  const centre = (i: number) => 38 + i * 41 + 17.5;
  // The word's way through the layer, bottom to top. With experts it splits in two.
  const up = split ? [308, 247, 197, 153, 114, 82, 47, 14] : [308, 247, 197, 150, 118, 84, 47, 14];

  const fixed = (y: number, label: string, tone: string) => (
    <g>
      <rect x={80} y={y} width={240} height={34} rx={9} fill="hsl(var(--background))" />
      <rect x={80} y={y} width={240} height={34} rx={9} fill={tone} fillOpacity={0.12} stroke={tone} />
      <text x={200} y={y + 21} textAnchor="middle" fontSize={13} fill={C.fg}>
        {label}
      </text>
    </g>
  );

  return (
    <div className="grid items-center gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <svg viewBox="0 0 400 322" className="mx-auto block h-auto w-full max-w-lg" role="img" aria-label={split ? "One Transformer layer. The feed-forward block is now a router and 8 experts, with 2 in use" : "One Transformer layer: attention, add and norm, one large feed-forward block, add and norm"}>
        <line x1={200} x2={200} y1={318} y2={6} stroke={C.muted} strokeWidth={1.5} />
        {fixed(230, "Attention", C.violet)}
        {fixed(180, "Add & Norm", C.idle)}
        {fixed(30, "Add & Norm", C.idle)}
        <rect x={30} y={78} width={340} height={92} rx={12} fill="hsl(var(--background))" stroke={C.grid} strokeDasharray="5 4" />
        <motion.path initial={false} animate={{ opacity: split ? 0 : 1 }} transition={move(0.3)} d="M200,170 V140 M200,96 V78" stroke={C.muted} strokeWidth={1.5} />
        {Array.from({ length: 8 }, (_, i) => {
          const on = !split || LIT.includes(i);
          return (
            <g key={i}>
              <motion.path
                initial={false}
                animate={{ opacity: split ? (on ? 1 : 0.25) : 0 }}
                transition={move(0.5, split ? 0.5 : 0)}
                d={`M200,146 L${centre(i)},130${on ? ` M${centre(i)},98 L200,80` : ""}`}
                fill="none"
                stroke={C.teal}
                strokeWidth={on ? 2 : 1}
              />
              <motion.rect
                initial={false}
                animate={{ x: pieceX(i), width: pieceW, y: split ? 98 : 96, height: split ? 32 : 44, opacity: on ? 1 : 0.35 }}
                transition={move(0.8)}
                rx={split ? 6 : 0}
                fill={C.teal}
                fillOpacity={on ? 0.35 : 0.12}
                stroke={split ? C.teal : "none"}
              />
            </g>
          );
        })}
        <motion.text initial={false} animate={{ opacity: split ? 0 : 1 }} transition={move(0.3)} x={200} y={123} textAnchor="middle" fontSize={13} fontWeight={600} fill={C.fg}>
          Feed-forward network
        </motion.text>
        {Array.from({ length: 8 }, (_, i) => (
          <motion.text key={i} initial={false} animate={{ opacity: split ? 1 : 0 }} transition={move(0.4, split ? 0.6 : 0)} x={centre(i)} y={119} textAnchor="middle" fontSize={13} fill={C.fg}>
            {i + 1}
          </motion.text>
        ))}
        <motion.g initial={false} animate={{ opacity: split ? 1 : 0 }} transition={move(0.4, split ? 0.4 : 0)}>
          <rect x={160} y={142} width={80} height={23} rx={7} fill="hsl(var(--background))" />
          <rect x={160} y={142} width={80} height={23} rx={7} fill={C.sky} fillOpacity={0.25} stroke={C.sky} />
          <text x={200} y={158} textAnchor="middle" fontSize={13} fill={C.fg}>
            Router
          </text>
        </motion.g>
        {LIT.map((e) => (
          <motion.circle
            key={`${split}-${e}`}
            r={6}
            initial={{ cx: 200, cy: up[0], opacity: 1 }}
            animate={{ cx: split ? [200, 200, 200, 200, centre(e), 200, 200, 200] : 200, cy: up, opacity: [1, 1, 1, 1, 1, 1, 1, 0] }}
            transition={move(4, 0.9)}
            fill={C.amber}
            stroke="hsl(var(--background))"
            strokeWidth={2}
          />
        ))}
      </svg>
      <div className="space-y-4">
        <Segmented
          label="The layer"
          value={split ? "moe" : "normal"}
          onChange={(v) => setSplit(v === "moe")}
          options={[
            { value: "normal", label: "Normal" },
            { value: "moe", label: "Mixture of experts" },
          ]}
        />
        <p className="min-h-[6.5rem] text-sm leading-relaxed text-muted-foreground" aria-live="polite">
          {split
            ? "The big block has come apart into 8 experts, with a router in front of them. The total size is the same, but now only 2 of the 8 pieces work on each word. Attention and everything else stay as they were."
            : "In a normal layer, each word goes through attention and then through one big feed-forward network. All of that network works on every word. Switch to “Mixture of experts” and watch the block come apart."}
        </p>
      </div>
    </div>
  );
};
