// Illustrations for the P vs NP page, on the shared 240×150 canvas.

import { C } from "../colors";
import { Art, type ConceptFigure } from "../shared";

const PTS: [number, number][] = [
  [40, 40],
  [110, 22],
  [190, 44],
  [200, 108],
  [120, 126],
  [48, 100],
];

export const pnpFigures: ConceptFigure[] = [
  {
    title: "Finding is the hard part",
    caption: "To find a short round trip you may have to try a huge number of routes. Every extra town multiplies the work.",
    art: (
      <Art label="Six towns joined by many criss-crossing candidate routes">
        {PTS.flatMap((a, i) => PTS.slice(i + 1).map((b, j) => <line key={`${i}-${j}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={C.muted} strokeOpacity={0.4} />))}
        {PTS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={6} fill={C.fg} />)}
        <text x={120} y={76} textAnchor="middle" fontSize={22} fontWeight={700} fill={C.amber}>?</text>
      </Art>
    ),
  },
  {
    title: "Checking is quick",
    caption: "Hand someone one finished route and they can add up its legs in a few steps and say yes or no.",
    art: (
      <Art label="Six towns joined by one route with a tick">
        <polygon points={PTS.map((p) => p.join(",")).join(" ")} fill="none" stroke={C.green} strokeWidth={2.5} strokeLinejoin="round" />
        {PTS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={6} fill={C.fg} />)}
        <path d="M104 78 L116 90 L138 64" fill="none" stroke={C.green} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      </Art>
    ),
  },
  {
    title: "The big question",
    caption: "Problems that are quick to solve (P) sit inside problems that are quick to check (NP). Is that inner circle the whole circle?",
    art: (
      <Art label="A small circle P inside a larger circle NP">
        <ellipse cx={120} cy={76} rx={100} ry={62} fill={C.violet} fillOpacity={0.12} stroke={C.violet} strokeWidth={1.5} />
        <ellipse cx={82} cy={88} rx={44} ry={34} fill={C.teal} fillOpacity={0.2} stroke={C.teal} strokeWidth={1.5} />
        <text x={82} y={92} textAnchor="middle" fontSize={14} fontWeight={700} fill={C.fg}>P</text>
        <text x={170} y={52} textAnchor="middle" fontSize={14} fontWeight={700} fill={C.fg}>NP</text>
        <text x={170} y={110} textAnchor="middle" fontSize={22} fontWeight={700} fill={C.amber}>=?</text>
      </Art>
    ),
  },
];
