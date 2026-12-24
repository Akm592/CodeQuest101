// The whole sentence at once: every word flies to its own two experts, and the
// stacks show who is busy and who got nothing.

import { motion } from "framer-motion";
import * as React from "react";

import { routeSentence, WORDS } from "../../../lib/ml/moe";
import { Button } from "../../ui/button";
import { C, CLUSTER } from "../colors";
import { useMove } from "./motion";

const { picks, load } = routeSentence();
const wordX = (w: number) => 40 + w * 80;
const expertX = (e: number) => 32 + e * 48;
const FLOOR = 206;
/** How many earlier words already sit on this expert. */
const height = (w: number, e: number) => picks.slice(0, w).filter((p) => p.includes(e)).length;

export const SentenceScene: React.FC = () => {
  const [sent, setSent] = React.useState(false);
  const move = useMove();
  return (
    <div className="space-y-4">
      <svg
        viewBox="0 0 400 244"
        className="mx-auto block h-auto w-full max-w-xl"
        role="img"
        aria-label={sent ? `Words at each expert: ${load.map((n, e) => `expert ${e + 1} has ${n}`).join(", ")}` : "The five words of the sentence wait above the 8 experts"}
      >
        {WORDS.map((w, i) => (
          <g key={w.word}>
            {picks[i].map((e) => (
              <motion.path
                key={e}
                d={`M${wordX(i)},36 C${wordX(i)},90 ${expertX(e)},80 ${expertX(e)},${FLOOR - 58}`}
                fill="none"
                stroke={CLUSTER[i]}
                strokeWidth={2}
                initial={false}
                animate={{ pathLength: sent ? 1 : 0, opacity: sent ? 0.55 : 0 }}
                transition={move(0.6, sent ? i * 0.5 : 0)}
              />
            ))}
            <rect x={wordX(i) - 33} y={8} width={66} height={28} rx={14} fill={CLUSTER[i]} />
            <text x={wordX(i)} y={27} textAnchor="middle" fontSize={14} fontWeight={700} fill="hsl(var(--background))">
              {w.word}
            </text>
          </g>
        ))}
        {load.map((n, e) => (
          <g key={e}>
            <motion.rect
              x={expertX(e) - 20}
              y={FLOOR - 56}
              width={40}
              height={60}
              rx={8}
              fill={C.card}
              initial={false}
              animate={{ fillOpacity: sent && n === 0 ? 0.2 : 0.8 }}
              transition={move(0.4, sent ? 2.6 : 0)}
              stroke={C.grid}
              strokeDasharray={sent && n === 0 ? "4 3" : undefined}
            />
            <text x={expertX(e)} y={FLOOR + 22} textAnchor="middle" fontSize={13} fill={C.muted}>
              {e + 1}
            </text>
          </g>
        ))}
        {WORDS.map((_, i) =>
          picks[i].map((e) => (
            <motion.rect
              key={`${i}-${e}`}
              width={30}
              height={20}
              rx={5}
              fill={CLUSTER[i]}
              initial={false}
              animate={{ x: sent ? expertX(e) - 15 : wordX(i) - 15, y: sent ? FLOOR - 21 - height(i, e) * 25 : 12, opacity: sent ? 1 : 0 }}
              transition={move(0.8, sent ? i * 0.5 : 0)}
            />
          )),
        )}
      </svg>
      <div className="flex flex-wrap items-center gap-3">
        <Button className="min-h-11 rounded-full px-5" onClick={() => setSent(!sent)}>
          {sent ? "Bring them back" : "Send the whole sentence"}
        </Button>
        <p className="min-w-0 flex-1 basis-60 text-sm leading-relaxed text-muted-foreground" aria-live="polite">
          {sent
            ? "Each word picked its own two experts, all at the same time. Four experts got 2 words, two got 1, and experts 7 and 8 got none. Uneven work like this is the big problem in the next section."
            : "Every word gets its own scores, so every word can choose different experts."}
        </p>
      </div>
    </div>
  );
};
