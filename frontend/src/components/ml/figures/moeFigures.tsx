// Illustrations for Mixture of Experts. The scores and shares are the page's
// own example word; the busiest-expert numbers are from Shazeer et al. (2017).

import type { FC } from "react";

import { routeSteps, WORDS } from "../../../lib/ml/moe";
import { C } from "../colors";
import { Arrowhead, Art, type ConceptFigure } from "../shared";

const example = WORDS[1];
const last = routeSteps(example)[3];
const [first, second] = last.chosen;
const f2 = (v: number) => v.toFixed(2);

const Box: FC<{ x: number; y: number; w: number; h: number; text?: string; on?: boolean; color?: string }> = ({ x, y, w, h, text, on, color = C.teal }) => (
  <g opacity={on ? 1 : 0.55}>
    <rect x={x} y={y} width={w} height={h} rx={5} fill={on ? color : C.card} fillOpacity={on ? 0.22 : 1} stroke={on ? color : C.grid} strokeWidth={on ? 1.5 : 1} />
    {text && (
      <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize={10} fill={C.fg}>
        {text}
      </text>
    )}
  </g>
);

export const moeFigures: ConceptFigure[] = [
  {
    title: "One big network becomes many small ones",
    caption: "A normal layer uses its whole feed-forward network for every word. Here it is split into experts, and only 2 of the 8 wake up.",
    art: (
      <Art label="On the left one large block, fully used. On the right eight small blocks, two of them in use">
        <Box x={14} y={32} w={84} h={84} text="all of it" on color={C.amber} />
        <text x={56} y={134} textAnchor="middle" fontSize={10} fill={C.muted}>
          normal layer
        </text>
        {last.scores.map((_, i) => (
          <Box key={i} x={132 + (i % 4) * 24} y={50 + Math.floor(i / 4) * 24} w={20} h={20} text={String(i + 1)} on={last.chosen.includes(i)} />
        ))}
        <text x={178} y={134} textAnchor="middle" fontSize={10} fill={C.muted}>
          mixture of experts
        </text>
      </Art>
    ),
  },
  {
    title: "A router picks, then mixes",
    caption: `For “${example.word}”, the router's two best scores go to experts ${first + 1} and ${second + 1}. Their answers are added, ${f2(last.shares[0])} of one and ${f2(last.shares[1])} of the other.`,
    art: (
      <Art label={`The word ${example.word} goes to the router, on to experts ${first + 1} and ${second + 1}, and their answers are added`}>
        <Arrowhead id="moe-fig-arrow" color={C.teal} />
        <Box x={4} y={64} w={40} h={22} text={example.word} on color={C.sky} />
        <Box x={64} y={64} w={44} h={22} text="router" on color={C.violet} />
        <line x1={44} y1={75} x2={61} y2={75} stroke={C.teal} strokeWidth={1.5} markerEnd="url(#moe-fig-arrow)" />
        {[first, second].map((e, i) => {
          const y = i ? 118 : 32;
          return (
            <g key={e}>
              <line x1={108} y1={75} x2={131} y2={y} stroke={C.teal} strokeWidth={1.5} markerEnd="url(#moe-fig-arrow)" />
              <Box x={134} y={y - 11} w={50} h={22} text={`expert ${e + 1}`} on />
              <line x1={184} y1={y} x2={209} y2={i ? 86 : 64} stroke={C.teal} strokeWidth={1.5} markerEnd="url(#moe-fig-arrow)" />
              <text x={204} y={i ? 114 : 42} fontSize={10} fill={C.teal}>
                ×{f2(last.shares[i])}
              </text>
            </g>
          );
        })}
        <Box x={206} y={64} w={28} h={22} text="+" on color={C.green} />
      </Art>
    ),
  },
  {
    title: "Left alone, the router has favourites",
    caption: "An expert that is picked more learns more, so it is picked even more. In the 2017 paper the busiest expert got about 18 times the average load, until a small extra penalty fixed it.",
    art: (
      <Art label="Bars for the busiest expert's load: 17.8 times the average without a push to share, 1.14 times with it">
        <text x={10} y={22} fontSize={10} fill={C.muted}>
          busiest expert, compared with the average
        </text>
        {[
          { name: "no push to share", v: 17.8, color: C.amber, y: 40 },
          { name: "with a push", v: 1.14, color: C.teal, y: 92 },
        ].map((b) => (
          <g key={b.name}>
            <text x={10} y={b.y + 8} fontSize={11} fill={C.fg}>
              {b.name}
            </text>
            <rect x={10} y={b.y + 15} width={(b.v / 17.8) * 170} height={16} rx={3} fill={b.color} />
            <text x={16 + (b.v / 17.8) * 170} y={b.y + 27} fontSize={11} fontWeight={600} fill={C.fg}>
              {b.v}×
            </text>
          </g>
        ))}
      </Art>
    ),
  },
];
