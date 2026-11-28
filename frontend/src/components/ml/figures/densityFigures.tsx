// Illustrations for the DBSCAN & Hierarchical Clustering page, on the shared 240×150 canvas.

import { C } from "../colors";
import { Art, type ConceptFigure } from "../shared";

const MOON = Array.from({ length: 10 }, (_, i) => (Math.PI * (i + 0.5)) / 10);
const UPPER = MOON.map((t) => [95 + 52 * Math.cos(t), 88 - 52 * Math.sin(t)] as const);
const LOWER = MOON.map((t) => [147 - 52 * Math.cos(t), 62 + 52 * Math.sin(t)] as const);

const CORE = [80, 75] as const;
const NEAR = [
  [62, 68],
  [92, 58],
  [70, 95],
  [98, 86],
  [56, 88],
] as const;
const BORDER = [106, 84] as const;
const NOISE = [204, 40] as const;
const EPS = 28;

// A six-leaf dendrogram: [left x, right x, child heights, merge height].
const LEAVES = [36, 66, 96, 144, 174, 204];
const LINKS: [number, number, number, number, number][] = [
  [36, 66, 130, 130, 112],
  [51, 96, 112, 130, 92],
  [144, 174, 130, 130, 116],
  [159, 204, 116, 130, 98],
  [73.5, 181.5, 92, 98, 30],
];

export const densityFigures: ConceptFigure[] = [
  {
    title: "K-Means can only cut straight",
    caption: "K-Means gives every point to its nearest centre, so its clusters are always round-ish blobs split by straight lines. Two interlocking moons get cut in half, the wrong way.",
    art: (
      <Art label="Two interlocking crescent moons. A straight vertical line splits them into left and right halves, so each colour mixes both moons.">
        <line x1={121} y1={8} x2={121} y2={142} stroke={C.red} strokeWidth={1.6} strokeDasharray="5 4" />
        {[...UPPER, ...LOWER].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={4.5} fill={x < 121 ? C.teal : C.amber} />
        ))}
        <text x={121} y={146} fontSize={9.5} fill={C.redText} textAnchor="middle">
          K-Means' split
        </text>
      </Art>
    ),
  },
  {
    title: "Core, border and noise",
    caption: "DBSCAN draws a circle of radius ε round every point. With at least minPts points inside (4 here, counting itself), it is a core point. Core points that reach each other form a cluster; points near a core point join as border points; the rest are noise.",
    art: (
      <Art label="A dense group of points with an epsilon circle around a core point, a border point at its edge, and a lone noise point far away">
        <circle cx={CORE[0]} cy={CORE[1]} r={EPS} fill={C.teal} fillOpacity={0.1} stroke={C.teal} strokeWidth={1.5} />
        <circle cx={BORDER[0]} cy={BORDER[1]} r={EPS} fill="none" stroke={C.muted} strokeDasharray="4 3" />
        <circle cx={NOISE[0]} cy={NOISE[1]} r={EPS} fill="none" stroke={C.muted} strokeDasharray="4 3" />
        {NEAR.map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r={4.5} fill={C.teal} />
        ))}
        <circle cx={CORE[0]} cy={CORE[1]} r={5.5} fill={C.teal} stroke={C.fg} strokeWidth={1.5} />
        <circle cx={BORDER[0]} cy={BORDER[1]} r={4} fill="hsl(var(--background))" stroke={C.teal} strokeWidth={2} />
        <path d={`M${NOISE[0] - 4},${NOISE[1] - 4} L${NOISE[0] + 4},${NOISE[1] + 4} M${NOISE[0] + 4},${NOISE[1] - 4} L${NOISE[0] - 4},${NOISE[1] + 4}`} stroke={C.muted} strokeWidth={2} />
        <text x={CORE[0]} y={124} fontSize={10} fill={C.teal} textAnchor="middle">
          core: 7 inside ε
        </text>
        <text x={150} y={122} fontSize={10} fill={C.fg} textAnchor="middle">
          border: 3
        </text>
        <text x={NOISE[0]} y={84} fontSize={10} fill={C.muted} textAnchor="middle">
          noise: 1
        </text>
      </Art>
    ),
  },
  {
    title: "Merge, merge, merge, then cut",
    caption: "Hierarchical clustering starts with every point alone and keeps merging the two closest clusters. The dendrogram records each merge at its height. Cut it with a horizontal line: the branches it crosses are your clusters.",
    art: (
      <Art label="A dendrogram over six points. A dashed red cut line crosses two branches, giving two clusters coloured teal and amber.">
        {LINKS.map(([xa, xb, ha, hb, h], i) => (
          <path key={i} d={`M${xa},${ha} V${h} H${xb} V${hb}`} fill="none" stroke={i < 2 ? C.teal : i < 4 ? C.amber : C.muted} strokeWidth={2} />
        ))}
        {LEAVES.map((x, i) => (
          <circle key={x} cx={x} cy={132} r={4.5} fill={i < 3 ? C.teal : C.amber} />
        ))}
        <line x1={14} y1={64} x2={226} y2={64} stroke={C.red} strokeWidth={1.6} strokeDasharray="6 4" />
        <text x={127} y={79} fontSize={9.5} fill={C.redText} textAnchor="middle">
          cut → 2 clusters
        </text>
        <text x={10} y={18} fontSize={9.5} fill={C.muted}>
          height = merge distance
        </text>
      </Art>
    ),
  },
];
