// Illustrations for Decoding: Greedy vs Beam Search. Every probability comes
// from the page's hand-written model in lib/ml/decoding.

import type { FC } from "react";

import { allSentences, buildDecodeSteps, keyOf, MODEL, pathText } from "../../../lib/ml/decoding";
import { C } from "../colors";
import { Arrowhead, Art, type ConceptFigure } from "../shared";

const p = (key: string, word: string) => MODEL[key].find(([w]) => w === word)![1];
const sentence = (text: string) => allSentences().find((s) => pathText(s) === text)!;
const f2 = (v: number) => v.toFixed(2).replace(/^0/, "");
const f3 = (v: number) => v.toFixed(3).replace(/^0/, "");

const Node: FC<{ x: number; y: number; w: number; text: string; color?: string; strong?: boolean; faded?: boolean }> = ({ x, y, w, text, color = C.grid, strong, faded }) => (
  <g opacity={faded ? 0.45 : 1}>
    <rect x={x} y={y - 10} width={w} height={20} rx={6} fill={strong ? color : C.card} fillOpacity={strong ? 0.22 : 1} stroke={color} strokeWidth={strong ? 1.5 : 1} />
    <text x={x + w / 2} y={y + 4} textAnchor="middle" fontSize={11} fill={C.fg}>
      {text}
    </text>
  </g>
);

const Edge: FC<{ x1: number; y1: number; x2: number; y2: number; label?: string; color?: string; width?: number }> = ({ x1, y1, x2, y2, label, color = C.grid, width = 1.2 }) => (
  <g>
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} />
    {label && (
      <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 3} textAnchor="middle" fontSize={9} fill={color === C.grid ? C.muted : color}>
        {label}
      </text>
    )}
  </g>
);

const warm = sentence("sunny and warm");
const nice = sentence("very nice.");
const beam2 = buildDecodeSteps(2, 0).filter((s) => s.phase === "prune");

export const decodingFigures: ConceptFigure[] = [
  {
    title: "A sentence is a path through a tree",
    caption: `The model only scores the next word. Chain its choices and you get a path; multiply along it for the sentence's probability: ${f2(p("", "sunny"))} × ${f2(p("sunny", "and"))} × ${f2(p("sunny and", "warm"))} = ${f3(warm.prob)}.`,
    art: (
      <Art label="A tree from the prompt to very, sunny and cold, with the path sunny, and, warm highlighted">
        <Node x={6} y={75} w={44} text="The…is" />
        {(["very", "sunny", "cold"] as const).map((w, i) => {
          const y = 30 + i * 45;
          const on = w === "sunny";
          return (
            <g key={w}>
              <Edge x1={50} y1={75} x2={78} y2={y} label={f2(p("", w))} color={on ? C.teal : C.grid} width={on ? 2 : 1.2} />
              <Node x={78} y={y} w={44} text={w} color={on ? C.teal : C.grid} strong={on} />
            </g>
          );
        })}
        <Edge x1={122} y1={75} x2={146} y2={75} label={f2(p("sunny", "and"))} color={C.teal} width={2} />
        <Node x={146} y={75} w={36} text="and" color={C.teal} strong />
        <Edge x1={182} y1={75} x2={198} y2={75} color={C.teal} width={2} />
        <text x={190} y={68} textAnchor="middle" fontSize={9} fill={C.teal}>
          {f2(p("sunny and", "warm"))}
        </text>
        <Node x={198} y={75} w={38} text="warm" color={C.teal} strong />
        <text x={120} y={142} textAnchor="middle" fontSize={10} fill={C.teal}>
          P(sunny and warm) = {f3(warm.prob)}
        </text>
      </Art>
    ),
  },
  {
    title: "Greedy only looks one step ahead",
    caption: `Greedy takes the likeliest next word every time. “very” (${f2(p("", "very"))}) beats “sunny” (${f2(p("", "sunny"))}), but every sentence after “very” is weak, so it ends on ${f3(nice.prob)} instead of ${f3(warm.prob)}.`,
    art: (
      <Art label="Two paths: the greedy one through very, nice ends low; the one through sunny, and, warm ends higher">
        <Arrowhead id="dec-fig-amber" color={C.amber} />
        <Arrowhead id="dec-fig-green" color={C.green} />
        <text x={8} y={18} fontSize={10} fill={C.amber}>
          greedy
        </text>
        {[
          ["very", f2(p("", "very"))],
          ["nice", f2(p("very", "nice"))],
          [".", f2(p("very nice", "."))],
        ].map(([w, pr], i) => (
          <g key={w}>
            <Node x={8 + i * 62} y={40} w={44} text={w} color={C.amber} strong />
            <text x={30 + i * 62} y={64} textAnchor="middle" fontSize={9} fill={C.muted}>
              {pr}
            </text>
            {i < 2 && <line x1={54 + i * 62} y1={40} x2={68 + i * 62} y2={40} stroke={C.amber} strokeWidth={1.5} markerEnd="url(#dec-fig-amber)" />}
          </g>
        ))}
        <text x={198} y={44} fontSize={11} fill={C.amber}>
          {f3(nice.prob)}
        </text>
        <text x={8} y={88} fontSize={10} fill={C.green}>
          better overall
        </text>
        {[
          ["sunny", f2(p("", "sunny"))],
          ["and", f2(p("sunny", "and"))],
          ["warm", f2(p("sunny and", "warm"))],
        ].map(([w, pr], i) => (
          <g key={w}>
            <Node x={8 + i * 62} y={110} w={44} text={w} color={C.green} strong />
            <text x={30 + i * 62} y={134} textAnchor="middle" fontSize={9} fill={C.muted}>
              {pr}
            </text>
            {i < 2 && <line x1={54 + i * 62} y1={110} x2={68 + i * 62} y2={110} stroke={C.green} strokeWidth={1.5} markerEnd="url(#dec-fig-green)" />}
          </g>
        ))}
        <text x={198} y={114} fontSize={11} fontWeight={600} fill={C.green}>
          {f3(warm.prob)}
        </text>
      </Art>
    ),
  },
  {
    title: "Beam search keeps the k best",
    caption: "Instead of one path, keep the best k (here k = 2). At each step extend them all, rank every candidate, keep the top k and drop the rest for good.",
    art: (
      <Art label="Three columns of candidates; in each, the top two are kept in teal and the rest are greyed out">
        {beam2.map((s, col) => (
          <g key={col}>
            <text x={40 + col * 80} y={14} textAnchor="middle" fontSize={9} fill={C.muted}>
              step {col + 1}
            </text>
            {s.candidates.slice(0, 5).map((c, i) => {
              const kept = s.beam.some((b) => keyOf(b.tokens) === keyOf(c.tokens));
              return <Node key={keyOf(c.tokens)} x={4 + col * 80} y={30 + i * 24} w={72} text={c.tokens.slice(-2).join(" ")} color={kept ? C.teal : C.grid} strong={kept} faded={!kept} />;
            })}
            {s.candidates.length > 5 && (
              <text x={40 + col * 80} y={146} textAnchor="middle" fontSize={9} fill={C.muted}>
                +{s.candidates.length - 5} more
              </text>
            )}
          </g>
        ))}
      </Art>
    ),
  },
];
