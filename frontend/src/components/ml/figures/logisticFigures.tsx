// Illustrations for the Logistic Regression page, on the shared 240×150 canvas.

import { C } from "../colors";
import { Art, type ConceptFigure } from "../shared";

// The page's students: hours studied, passed or not. Plotted x = 20 + 22·hours, y: 0 → 120, 1 → 30.
const FAILS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5.5];
const PASSES = [3.5, 4.5, 5, 6, 6.5, 7, 8, 9];
const px = (h: number) => 20 + 22 * h;
const py = (p: number) => 120 - 90 * p;
const sig = (z: number) => 1 / (1 + Math.exp(-z));

const curve = (f: (h: number) => number) =>
  Array.from({ length: 61 }, (_, i) => {
    const h = (i / 60) * 9.8;
    return `${i ? "L" : "M"}${px(h).toFixed(1)},${py(f(h)).toFixed(1)}`;
  }).join(" ");

const dots = (
  <>
    {FAILS.map((h) => (
      <circle key={`f${h}`} cx={px(h)} cy={py(0)} r={4} fill={C.amber} />
    ))}
    {PASSES.map((h) => (
      <circle key={`p${h}`} cx={px(h)} cy={py(1)} r={4} fill={C.teal} />
    ))}
  </>
);

const rails = (
  <>
    <line x1={14} x2={232} y1={py(0)} y2={py(0)} stroke={C.grid} strokeDasharray="3 3" />
    <line x1={14} x2={232} y1={py(1)} y2={py(1)} stroke={C.grid} strokeDasharray="3 3" />
    <text x={8} y={py(1) + 3} fontSize={9} fill={C.muted} textAnchor="middle">1</text>
    <text x={8} y={py(0) + 3} fontSize={9} fill={C.muted} textAnchor="middle">0</text>
  </>
);

export const logisticFigures: ConceptFigure[] = [
  {
    title: "A straight line is the wrong shape",
    caption: "Pass or fail is 1 or 0. A straight line fitted to that runs below 0 and above 1, so it can't be a probability, and a few extreme points drag it about.",
    art: (
      <Art label="Students plotted at 0 (failed) or 1 (passed) against hours studied, with a straight line that runs below 0 on the left and above 1 on the right">
        {rails}
        {dots}
        {/* The least-squares line through these points: −0.16 + 0.152·hours. */}
        <line x1={px(0)} y1={py(-0.16)} x2={px(9.8)} y2={py(-0.16 + 0.152 * 9.8)} stroke={C.red} strokeWidth={2} />
        <text x={150} y={14} fontSize={9.5} fill={C.redText}>above 1?</text>
        <text x={26} y={146} fontSize={9.5} fill={C.redText}>below 0?</text>
      </Art>
    ),
  },
  {
    title: "The sigmoid bends it into a probability",
    caption: "Logistic regression still computes a straight-line score, z = w·x + b, then squashes it with the sigmoid σ(z) into a number between 0 and 1: the chance of passing.",
    art: (
      <Art label="The same students with an S-shaped curve that stays between 0 and 1 and rises through 0.5 at about four hours">
        {rails}
        {dots}
        <path d={curve((h) => sig(1.24 * h - 5.28))} fill="none" stroke={C.violet} strokeWidth={2.5} />
        <line x1={px(4.26)} x2={px(4.26)} y1={py(0)} y2={py(1)} stroke={C.muted} strokeDasharray="2 3" />
        <text x={px(4.26) + 4} y={py(0.5) + 3} fontSize={9.5} fill={C.fg}>p = 0.5</text>
      </Art>
    ),
  },
  {
    title: "With two features, the boundary is a line",
    caption: "Where the score is 0 the probability is exactly 0.5. With two features those points form a straight line: one side is predicted 1, the other 0, and the shading shows how sure the model is.",
    art: (
      <Art label="Two groups of points on a plane, split by a straight line, with shading that fades near the line">
        <defs>
          <linearGradient id="lf-shade" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor={C.amber} stopOpacity={0.35} />
            <stop offset="0.45" stopColor={C.amber} stopOpacity={0.04} />
            <stop offset="0.55" stopColor={C.teal} stopOpacity={0.04} />
            <stop offset="1" stopColor={C.teal} stopOpacity={0.35} />
          </linearGradient>
        </defs>
        <rect x={12} y={8} width={216} height={134} rx={6} fill="url(#lf-shade)" />
        <line x1={40} y1={8} x2={200} y2={142} stroke={C.fg} strokeWidth={1.6} />
        {[
          [40, 40], [62, 70], [34, 96], [80, 110], [96, 128], [56, 124], [110, 96],
        ].map(([x, y]) => (
          <circle key={`a${x}${y}`} cx={x} cy={y} r={4} fill={C.amber} />
        ))}
        {[
          [170, 30], [196, 58], [150, 64], [206, 104], [190, 120], [138, 40], [140, 70],
        ].map(([x, y]) => (
          <circle key={`b${x}${y}`} cx={x} cy={y} r={4} fill={C.teal} />
        ))}
        <text x={60} y={16} fontSize={9.5} fill={C.fg}>p = 0.5</text>
      </Art>
    ),
  },
];
