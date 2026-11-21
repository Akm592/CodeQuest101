// A stable colour per token string, so a token looks the same wherever it appears.

import type { Pair } from "../../../lib/ml/bpe";
import { C } from "../colors";

const PALETTE = [C.teal, C.violet, C.amber, C.sky, C.green];

export function tokenColor(token: string): string {
  if (token.length === 1) return C.idle; // single letters stay quiet; learned tokens get colour
  let h = 0;
  for (const ch of token) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** Positions in a token list that belong to an occurrence of the pair, left to right without overlap. */
export function pairPositions(tokens: readonly string[], pair: Pair | undefined): Set<number> {
  const out = new Set<number>();
  if (!pair) return out;
  for (let i = 0; i < tokens.length - 1; i++) {
    if (tokens[i] === pair[0] && tokens[i + 1] === pair[1]) {
      out.add(i);
      out.add(i + 1);
      i++;
    }
  }
  return out;
}
