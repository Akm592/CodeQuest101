// Illustrations for the K-Nearest Neighbours page, on the shared 240×150 canvas.

import { C } from "../colors";
import { Art, type ConceptFigure } from "../shared";

const TEAL: [number, number][] = [[40, 40], [62, 64], [30, 92], [78, 104], [100, 62], [128, 70]];
const AMBER: [number, number][] = [[176, 38], [204, 70], [150, 108], [196, 118], [214, 30], [160, 84]];
const Q: [number, number] = [134, 92];
const dist = (p: [number, number]) => Math.hypot(p[0] - Q[0], p[1] - Q[1]);
const NEAR = [...TEAL.map((p) => ({ p, c: C.teal })), ...AMBER.map((p) => ({ p, c: C.amber }))].sort((a, b) => dist(a.p) - dist(b.p)).slice(0, 3);
const R = dist(NEAR[2].p) + 6;

export const knnFigures: ConceptFigure[] = [
  {
    title: "Ask the neighbours",
    caption: "To label a new point, find the k training points closest to it and let them vote. Here k = 3: two amber, one teal, so the new point is amber.",
    art: (
      <Art label="A new point with a circle around its three nearest neighbours: two amber and one teal">
        <circle cx={Q[0]} cy={Q[1]} r={R} fill={C.amber} fillOpacity={0.08} stroke={C.fg} strokeDasharray="4 4" />
        {NEAR.map(({ p, c }) => (
          <line key={`${p}`} x1={Q[0]} y1={Q[1]} x2={p[0]} y2={p[1]} stroke={c} strokeWidth={1.5} />
        ))}
        {TEAL.map(([x, y]) => (
          <circle key={`t${x}`} cx={x} cy={y} r={5} fill={C.teal} />
        ))}
        {AMBER.map(([x, y]) => (
          <circle key={`a${x}`} cx={x} cy={y} r={5} fill={C.amber} />
        ))}
        <circle cx={Q[0]} cy={Q[1]} r={6} fill={C.card} stroke={C.fg} strokeWidth={2} />
        <text x={Q[0]} y={Q[1] + 3.5} fontSize={9} fill={C.fg} textAnchor="middle">?</text>
        <text x={16} y={142} fontSize={9.5} fill={C.muted}>k = 3 → amber wins 2 to 1</text>
      </Art>
    ),
  },
  {
    title: "Small k is jumpy, big k is smooth",
    caption: "With k = 1 every point gets its own little territory, mislabelled ones included. A larger k averages over more neighbours, and the boundary smooths out.",
    art: (
      <Art label="Two panels: a jagged boundary with islands for k = 1, a smooth boundary for k = 15">
        <rect x={10} y={10} width={106} height={118} rx={6} fill={C.teal} fillOpacity={0.14} />
        <path d="M60,10 L66,30 L52,44 L70,58 L62,74 L80,86 L68,104 L74,128 L116,128 L116,10 Z" fill={C.amber} fillOpacity={0.22} />
        <circle cx={34} cy={60} r={9} fill={C.amber} fillOpacity={0.3} />
        <circle cx={96} cy={40} r={8} fill={C.teal} fillOpacity={0.3} />
        <rect x={124} y={10} width={106} height={118} rx={6} fill={C.teal} fillOpacity={0.14} />
        <path d="M178,10 C172,50 186,90 180,128 L230,128 L230,10 Z" fill={C.amber} fillOpacity={0.22} />
        <text x={63} y={144} fontSize={10} fill={C.fg} textAnchor="middle">k = 1</text>
        <text x={177} y={144} fontSize={10} fill={C.fg} textAnchor="middle">k = 15</text>
      </Art>
    ),
  },
  {
    title: "Distance only means something at the same scale",
    caption: "Income in dollars swamps age in years: a $1,000 difference outweighs 40 years. Rescale the features first, or the nearest neighbours are just the people with the closest income.",
    art: (
      <Art label="Two scales side by side: age differences of tens, income differences of tens of thousands">
        <text x={20} y={30} fontSize={10} fill={C.muted}>age</text>
        <rect x={70} y={20} width={8} height={14} rx={2} fill={C.teal} />
        <text x={84} y={31} fontSize={10} fill={C.fg}>40 years apart</text>
        <text x={20} y={66} fontSize={10} fill={C.muted}>income</text>
        <rect x={70} y={56} width={150} height={14} rx={2} fill={C.amber} />
        <text x={150} y={84} fontSize={10} fill={C.fg} textAnchor="middle">$1,000 apart</text>
        <line x1={20} x2={220} y1={100} y2={100} stroke={C.grid} />
        <text x={120} y={122} fontSize={10} fill={C.fg} textAnchor="middle">after scaling: both count</text>
        <rect x={70} y={130} width={50} height={10} rx={2} fill={C.teal} />
        <rect x={124} y={130} width={30} height={10} rx={2} fill={C.amber} />
      </Art>
    ),
  },
];
