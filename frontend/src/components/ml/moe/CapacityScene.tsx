// Words dropping into their expert's places. When an expert is full, the next
// word turns away and joins the lane that goes around the experts.

import { motion } from "framer-motion";
import * as React from "react";

import { fillExperts, placeWords } from "../../../lib/ml/moe";
import { C } from "../colors";
import { useMove } from "./motion";

const TOKEN = 20;
const colX = (e: number) => 52 + e * 98.7;
const placeAt = (e: number, p: number) => ({ x: colX(e) - 37 + (p % 3) * 27, y: 88 + Math.floor(p / 3) * 27 });
const queueX = (i: number) => 5 + i * 24.6;
const LANE_Y = 222;

/** `run` changes each time the words are sent; 0 means they are still waiting. */
export const CapacityScene: React.FC<{ load: number[]; factor: number; run: number }> = ({ load, factor, run }) => {
  const move = useMove();
  const { capacity, skipped } = fillExperts(load, factor);
  const words = placeWords(load, factor);
  return (
    <svg
      viewBox="0 0 400 262"
      className="mx-auto block h-auto w-full max-w-2xl"
      role="img"
      aria-label={run ? `${words.length - skipped} words have a place and ${skipped} ${skipped === 1 ? "goes" : "go"} around the experts` : `${words.length} words wait above 4 experts with ${capacity} places each`}
    >
      {load.map((_, e) => (
        <g key={e}>
          <text x={colX(e)} y={74} textAnchor="middle" fontSize={13} fontWeight={600} fill={C.fg}>
            Expert {e + 1}
          </text>
          <rect x={colX(e) - 45} y={80} width={90} height={92} rx={10} fill={C.card} fillOpacity={0.5} stroke={C.grid} />
          {Array.from({ length: capacity }, (_, p) => {
            const { x, y } = placeAt(e, p);
            return <rect key={p} x={x + 1} y={y + 1} width={TOKEN - 2} height={TOKEN - 2} rx={4} fill="none" stroke={C.muted} strokeDasharray="3 3" opacity={0.7} />;
          })}
        </g>
      ))}
      <rect x={3} y={LANE_Y - 26} width={394} height={58} rx={10} fill={C.red} fillOpacity={0.07} stroke={C.red} strokeOpacity={0.5} strokeDasharray="5 4" />
      <text x={12} y={LANE_Y - 9} fontSize={12} fill={C.muted}>
        No room: skip the experts, carry on unchanged →
      </text>
      <g key={run}>
        {words.map((w, i) => {
          const start = { x: queueX(i), y: 12 };
          const full = w.place === null;
          const end = full ? { x: 14 + w.skip! * 27, y: LANE_Y + 3 } : placeAt(w.expert, w.place!);
          // A turned-away word first tries its expert, then leaves through the gap beside it.
          const gap = colX(w.expert) + (w.expert === 3 ? -49 : 49) - TOKEN / 2;
          const to = !run ? start : full ? { x: [start.x, colX(w.expert) - 10, gap, gap, end.x], y: [start.y, 48, 48, 176, end.y] } : { x: [start.x, colX(w.expert) - 10, end.x], y: [start.y, 48, end.y] };
          return (
            <motion.g key={i} initial={run ? start : false} animate={to} transition={move(full ? 1.8 : 0.9, i * 0.16)}>
              <rect width={TOKEN} height={TOKEN} rx={5} fill={C.teal} />
              {/* Turns red only once it has found its expert full. */}
              {run > 0 && full && <motion.rect width={TOKEN} height={TOKEN} rx={5} fill={C.red} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={move(0.2, i * 0.16 + 0.45)} />}
              <text x={TOKEN / 2} y={14.5} textAnchor="middle" fontSize={12} fontWeight={700} fill="hsl(var(--background))">
                {w.expert + 1}
              </text>
            </motion.g>
          );
        })}
      </g>
    </svg>
  );
};
