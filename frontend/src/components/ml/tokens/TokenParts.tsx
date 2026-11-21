// Token chips for the Tokenization page. A token keeps the same colour
// everywhere on the page, so you can follow "at" from the training run into
// the encoder.

import * as React from "react";

import type { Pair } from "../../../lib/ml/bpe";
import { cn } from "../../../lib/utils";
import { C } from "../colors";
import { pairPositions, tokenColor } from "./tokenColor";

export const TokenChip: React.FC<{ text: string; id?: number; ring?: boolean; glow?: boolean; dim?: boolean; title?: string }> = ({ text, id, ring, glow, dim, title }) => {
  const color = text === "[UNK]" ? C.red : tokenColor(text);
  return (
    <span
      title={title}
      className={cn(
        "inline-flex min-w-[1.6rem] flex-col items-center rounded-md border px-1.5 py-0.5 font-mono text-[13px] leading-tight text-foreground transition-all duration-300",
        ring && "ring-2 ring-viz-compare ring-offset-1 ring-offset-background",
        glow && "scale-110 shadow-[0_0_12px_hsl(var(--viz-compare)/0.6)]",
        dim && "opacity-40",
      )}
      style={{ borderColor: color, background: `color-mix(in srgb, ${color} 18%, transparent)` }}
    >
      <span className="whitespace-pre">{text}</span>
      {id !== undefined && <span className="text-[10px] text-muted-foreground">{id}</span>}
    </span>
  );
};

/** One training word: its tokens and how many times it occurs. */
export const WordTokens: React.FC<{ word: string; count: number; tokens: string[]; ringPair?: Pair; glowToken?: string }> = ({ word, count, tokens, ringPair, glowToken }) => {
  const ringAt = pairPositions(tokens, ringPair);
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-black/20 px-2.5 py-1.5" aria-label={`${word}, ${count} times: ${tokens.join(" ")}`}>
      <div className="flex flex-wrap gap-1">
        {tokens.map((t, i) => (
          <TokenChip key={i} text={t} ring={ringAt.has(i)} glow={glowToken !== undefined && t === glowToken} />
        ))}
      </div>
      <span className="font-mono text-xs text-muted-foreground">×{count}</span>
    </div>
  );
};
