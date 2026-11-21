// Illustrations for the Tokenization page, on the shared 240×150 canvas.
// The ids and splits are computed by the page's own tokenizer, not typed in.

import type { FC } from "react";

import { CORPORA, encodeText, trainBpe } from "../../../lib/ml/bpe";
import { C } from "../colors";
import { Art, Arrowhead, type ConceptFigure } from "../shared";

const model = trainBpe(CORPORA.animals.words, CORPORA.animals.defaultMerges).model;
const pieces = encodeText("the cats sat", model).flatMap((p) => p.tokens);

/** A token chip whose width follows its text. */
const Chip: FC<{ x: number; y: number; text: string; color: string; size?: number }> = ({ x, y, text, color, size = 11 }) => {
  const w = Math.max(14, text.length * size * 0.62 + 10);
  return (
    <g>
      <rect x={x} y={y} width={w} height={20} rx={5} fill={color} fillOpacity={0.18} stroke={color} />
      <text x={x + w / 2} y={y + 14} textAnchor="middle" fontSize={size} fill={C.fg}>
        {text}
      </text>
    </g>
  );
};

/** Chips laid out left to right with a small gap. */
const Row: FC<{ x: number; y: number; items: string[]; color: string; size?: number }> = ({ x, y, items, color, size = 11 }) => {
  let cx = x;
  return (
    <g>
      {items.map((t, i) => {
        const el = <Chip key={i} x={cx} y={y} text={t} color={color} size={size} />;
        cx += Math.max(14, t.length * size * 0.62 + 10) + 3;
        return el;
      })}
    </g>
  );
};

const TOKEN_COLORS = [C.teal, C.violet, C.amber, C.sky, C.green];

export const tokenFigures: ConceptFigure[] = [
  {
    title: "Models read numbers, not letters",
    caption: "Before a language model sees your text, a tokenizer cuts it into pieces called tokens and swaps each one for its number in a fixed vocabulary. The ids here come from this page's own tokenizer.",
    art: (
      <Art label={`The text “the cats sat” cut into tokens ${pieces.map((p) => p.text).join(", ")} with ids ${pieces.map((p) => p.id).join(", ")}`}>
        <Arrowhead id="tok-a" color={C.muted} />
        <text x={120} y={26} textAnchor="middle" fontSize={14} fill={C.fg}>“the cats sat”</text>
        <line x1={120} y1={34} x2={120} y2={50} stroke={C.muted} markerEnd="url(#tok-a)" />
        {(() => {
          let x = 120 - (pieces.reduce((s, p) => s + p.text.length * 7 + 13, 0) - 3) / 2;
          return pieces.map((p, i) => {
            const w = p.text.length * 7 + 10;
            const el = (
              <g key={i}>
                <rect x={x} y={56} width={w} height={22} rx={5} fill={TOKEN_COLORS[i % TOKEN_COLORS.length]} fillOpacity={0.2} stroke={TOKEN_COLORS[i % TOKEN_COLORS.length]} />
                <text x={x + w / 2} y={71} textAnchor="middle" fontSize={11} fill={C.fg}>{p.text}</text>
                <text x={x + w / 2} y={102} textAnchor="middle" fontSize={12} fontFamily="ui-monospace, monospace" fill={TOKEN_COLORS[i % TOKEN_COLORS.length]}>{p.id}</text>
              </g>
            );
            x += w + 3;
            return el;
          });
        })()}
        <text x={120} y={128} textAnchor="middle" fontSize={9} fill={C.muted}>tokens ↑ · ids ↓ · what the model actually gets</text>
      </Art>
    ),
  },
  {
    title: "Three ways to cut text",
    caption: "Letters need only a tiny vocabulary but make text very long. Whole words make it short but need a huge vocabulary, and any new word is unknown. Subwords sit in between: common words stay whole, rare ones split into familiar parts.",
    art: (
      <Art label="The same text as letters (10 tokens), whole words (3 tokens) and subwords (4 tokens)">
        <text x={8} y={22} fontSize={9} fill={C.muted}>letters · 10</text>
        <Row x={8} y={28} items={"thecatssat".split("")} color={C.idle} size={10} />
        <text x={8} y={68} fontSize={9} fill={C.muted}>words · 3 (but “cats” needs its own entry)</text>
        <Row x={8} y={74} items={["the", "cats", "sat"]} color={C.violet} />
        <text x={8} y={114} fontSize={9} fill={C.muted}>subwords · {pieces.length}</text>
        <Row x={8} y={120} items={pieces.map((p) => p.text)} color={C.teal} />
      </Art>
    ),
  },
  {
    title: "Merge the commonest pair",
    caption: "Byte-pair encoding learns the pieces from data. Count every pair of neighbouring tokens, glue the commonest pair into one new token, and repeat. Each merge is one new vocabulary entry.",
    art: (
      <Art label="In newest and widest, the pair e s appears 9 times, the most, so it is merged into es">
        <Arrowhead id="tok-b" color={C.amber} />
        <text x={8} y={20} fontSize={9} fill={C.muted}>pair counts</text>
        {(
          [
            ["e s", 9, true],
            ["s t", 9, false],
            ["l o", 7, false],
          ] as const
        ).map(([p, n, win], i) => (
          <g key={p}>
            <text x={8} y={38 + i * 16} fontSize={11} fontFamily="ui-monospace, monospace" fill={win ? C.amber : C.fg}>{p}</text>
            <rect x={40} y={29 + i * 16} width={n * 9} height={10} rx={3} fill={win ? C.amber : C.idle} opacity={0.8} />
            <text x={46 + n * 9} y={38 + i * 16} fontSize={10} fill={C.muted}>{n}</text>
          </g>
        ))}
        <text x={8} y={100} fontSize={9} fill={C.muted}>newest</text>
        <Row x={46} y={88} items={["n", "e", "w", "e", "s", "t"]} color={C.idle} size={10} />
        <line x1={120} y1={112} x2={120} y2={122} stroke={C.amber} markerEnd="url(#tok-b)" />
        <Row x={46} y={126} items={["n", "e", "w", "es", "t"]} color={C.idle} size={10} />
        <rect x={46 + 3 * 19} y={126} width={22} height={20} rx={5} fill="none" stroke={C.amber} strokeWidth={1.5} />
      </Art>
    ),
  },
];
