// One word travelling through the layer, top to bottom: into the router, out to
// the chosen experts, and back together. Everything is drawn from the current
// step, so stepping back plays the same movement in reverse.

import { motion } from "framer-motion";
import * as React from "react";

import type { RouteStep } from "../../../lib/ml/moe";
import { C } from "../colors";
import { useMove } from "./motion";

const PHASES = ["score", "keep", "share", "mix"];
const ROUTER_Y = 92;
const EXPERT_Y = 212;
const JOIN_Y = 318;
const MIX = [C.teal, C.violet];
const expertX = (i: number) => 32 + i * 48;
/** Line thickness for a share, so 100% would be 12 wide. */
const thick = (share: number) => 2 + share * 10;

export const RouteScene: React.FC<{ word: string; scores: number[]; final: RouteStep; phase: RouteStep["phase"] | null }> = ({ word, scores, final, phase }) => {
  const at = phase ? PHASES.indexOf(phase) : -1;
  const move = useMove();
  const { chosen, shares } = final;
  const label =
    at < 0
      ? `The word ${word} waits above the router`
      : at === 0
        ? "The router sends a score to all 8 experts"
        : at < 3
          ? `Only experts ${chosen[0] + 1} and ${chosen[1] + 1} stay lit, and the word goes to both`
          : "The two answers flow down and join into one result";

  return (
    <svg viewBox="0 0 400 392" className="mx-auto block h-auto w-full max-w-xl" role="img" aria-label={label}>
      <line x1={200} x2={200} y1={34} y2={ROUTER_Y - 15} stroke={C.grid} strokeWidth={2} />

      {scores.map((score, i) => {
        const place = chosen.indexOf(i);
        const on = at < 1 || place >= 0;
        const tone = at >= 1 && place >= 0 ? MIX[place] : C.idle;
        return (
          <g key={i}>
            <motion.path
              d={`M200,${ROUTER_Y + 15} C200,${ROUTER_Y + 62} ${expertX(i)},${ROUTER_Y + 48} ${expertX(i)},${EXPERT_Y - 32}`}
              fill="none"
              initial={false}
              animate={{ pathLength: at >= 0 ? 1 : 0, opacity: at < 0 ? 0 : on ? 1 : 0.15, stroke: tone, strokeWidth: at >= 2 && place >= 0 ? thick(shares[place]) : 2 }}
              transition={move(0.7, at === 0 ? 0.6 : 0)}
            />
            <motion.g initial={false} animate={{ opacity: on ? 1 : 0.25 }} transition={move(0.5)}>
              <rect x={expertX(i) - 21} y={EXPERT_Y - 32} width={42} height={64} rx={9} fill="hsl(var(--background))" />
              <rect x={expertX(i) - 21} y={EXPERT_Y - 32} width={42} height={64} rx={9} fill={tone} fillOpacity={at >= 1 && place >= 0 ? 0.28 : 0.08} stroke={tone} strokeWidth={at >= 1 && place >= 0 ? 2.2 : 1} />
              <text x={expertX(i)} y={EXPERT_Y - 14} textAnchor="middle" fontSize={12} fill={C.muted}>
                {i + 1}
              </text>
              <motion.text initial={false} animate={{ opacity: at >= 0 ? 1 : 0 }} transition={move(0.4, at === 0 ? 1.2 : 0)} x={expertX(i)} y={EXPERT_Y + 5} textAnchor="middle" fontSize={14} fontWeight={600} fill={C.fg}>
                {score.toFixed(1).replace("-", "−")}
              </motion.text>
              {place >= 0 && (
                <motion.text initial={false} animate={{ opacity: at >= 2 ? 1 : 0 }} transition={move(0.4, 0.2)} x={expertX(i)} y={EXPERT_Y + 23} textAnchor="middle" fontSize={13} fontWeight={700} fill={tone}>
                  {Math.round(shares[place] * 100)}%
                </motion.text>
              )}
            </motion.g>
          </g>
        );
      })}

      {/* The two answers on their way back together */}
      {chosen.map((e, i) => (
        <motion.path
          key={i}
          d={`M${expertX(e)},${EXPERT_Y + 32} C${expertX(e)},${JOIN_Y - 32} 200,${JOIN_Y - 62} 200,${JOIN_Y - 14}`}
          fill="none"
          stroke={MIX[i]}
          strokeWidth={thick(shares[i])}
          initial={false}
          animate={{ pathLength: at === 3 ? 1 : 0, opacity: at === 3 ? 0.85 : 0 }}
          transition={move(0.8)}
        />
      ))}

      <rect x={150} y={ROUTER_Y - 16} width={100} height={32} rx={10} fill="hsl(var(--background))" />
      <motion.rect x={150} y={ROUTER_Y - 16} width={100} height={32} rx={10} fill={C.sky} stroke={C.sky} strokeWidth={2} initial={false} animate={{ fillOpacity: at === 0 ? 0.4 : 0.14 }} transition={move(0.4, at === 0 ? 0.5 : 0)} />
      <text x={200} y={ROUTER_Y + 5} textAnchor="middle" fontSize={14} fontWeight={600} fill={C.fg}>
        Router
      </text>

      {/* The result: one bar, split by the two shares */}
      <motion.g initial={false} animate={{ opacity: at === 3 ? 1 : 0.35 }} transition={move(0.4, at === 3 ? 0.7 : 0)}>
        <circle cx={200} cy={JOIN_Y} r={14} fill="hsl(var(--background))" stroke={C.green} strokeWidth={2} />
        <text x={200} y={JOIN_Y + 6} textAnchor="middle" fontSize={18} fontWeight={700} fill={C.fg}>
          +
        </text>
        <rect x={90} y={JOIN_Y + 24} width={220} height={18} rx={5} fill={C.card} stroke={C.grid} />
        {shares.map((s, i) => (
          <motion.rect
            key={i}
            y={JOIN_Y + 24}
            height={18}
            fill={MIX[i]}
            initial={false}
            animate={{ x: i ? 90 + 220 * shares[0] : 90, width: at === 3 ? 220 * s : 0 }}
            transition={move(0.6, at === 3 ? 0.9 : 0)}
          />
        ))}
        <text x={200} y={JOIN_Y + 62} textAnchor="middle" fontSize={13} fill={C.muted}>
          one answer, on to the next layer
        </text>
      </motion.g>

      {/* The word itself: one copy to the router, then one to each chosen expert */}
      {chosen.map((e, i) => (
        <motion.circle
          key={i}
          r={7}
          fill={C.amber}
          stroke="hsl(var(--background))"
          strokeWidth={2}
          initial={false}
          animate={{ cx: at >= 1 ? expertX(e) : 200, cy: at >= 3 ? EXPERT_Y + 32 : at >= 1 ? EXPERT_Y - 41 : ROUTER_Y + 16, opacity: at === 1 || at === 2 ? 1 : 0 }}
          transition={move(0.9)}
        />
      ))}
      <motion.g initial={false} animate={{ y: at < 0 ? 0 : ROUTER_Y - 34, opacity: at < 0 ? 1 : 0 }} transition={move(0.6)}>
        <rect x={160} y={6} width={80} height={28} rx={14} fill={C.amber} />
        <text x={200} y={25} textAnchor="middle" fontSize={14} fontWeight={700} fill="hsl(var(--background))">
          {word}
        </text>
      </motion.g>
    </svg>
  );
};
