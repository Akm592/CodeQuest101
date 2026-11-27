// Illustrations for the PCA page, on the shared 240×150 canvas.

import { C } from "../colors";
import { CLOUD, dir, onLine, perp, SCREE } from "../pca/pcaShapes";
import { Arrowhead, Art, type ConceptFigure } from "../shared";

export const pcaFigures: ConceptFigure[] = [
  {
    title: "Find the direction of most spread",
    caption: "PCA looks for the line through the middle of the data along which the points spread out the most. That's the first principal component. The second is at right angles to it.",
    art: (
      <Art label="A tilted cloud of points with a long arrow along it (PC1) and a short arrow across it (PC2)">
        <Arrowhead id="pca-f1-a" color={C.teal} />
        <Arrowhead id="pca-f1-b" color={C.violet} />
        {CLOUD.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={4} fill={C.fg} fillOpacity={0.55} />
        ))}
        <line x1={120} y1={72} x2={120 + 92 * dir[0]} y2={72 + 92 * dir[1]} stroke={C.teal} strokeWidth={3} markerEnd="url(#pca-f1-a)" />
        <line x1={120} y1={72} x2={120 + 26 * perp[0]} y2={72 + 26 * perp[1]} stroke={C.violet} strokeWidth={3} markerEnd="url(#pca-f1-b)" />
        <text x={206} y={50} fontSize={11} fontWeight={600} fill={C.teal}>PC1</text>
        <text x={140} y={104} fontSize={11} fontWeight={600} fill={C.violet}>PC2</text>
      </Art>
    ),
  },
  {
    title: "Drop every point onto it",
    caption: "Projecting onto PC1 turns each point (two numbers) into one: how far along the line it lands. The short drops are what you lose, and PC1 is the line that makes them smallest.",
    art: (
      <Art label="Points with short dashed drops onto a line; their shadows on the line are marked">
        <line x1={120 - 110 * dir[0]} y1={72 - 110 * dir[1]} x2={120 + 110 * dir[0]} y2={72 + 110 * dir[1]} stroke={C.teal} strokeWidth={2} />
        {CLOUD.map((p, i) => {
          const q = onLine(p);
          return <line key={`d${i}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={C.red} strokeDasharray="2 2" />;
        })}
        {CLOUD.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={3.5} fill={C.fg} fillOpacity={0.4} />
        ))}
        {CLOUD.map((p, i) => {
          const q = onLine(p);
          return <circle key={`p${i}`} cx={q[0]} cy={q[1]} r={3.5} fill={C.amber} />;
        })}
        <text x={16} y={140} fontSize={9.5} fill={C.muted}>2 numbers → 1, little lost</text>
      </Art>
    ),
  },
  {
    title: "Keep the few that matter",
    caption: "Real data has many features, but often a handful of components hold most of the variation. Sort them by variance and keep the top few: smaller data, less noise, and something you can plot.",
    art: (
      <Art label="Bars for nine components, shrinking from left to right; a rising line shows the running total passing 85% at three">
        {SCREE.map((v, i) => (
          <rect key={i} x={22 + i * 23} y={124 - v * 200} width={17} height={v * 200} rx={2} fill={i < 3 ? C.teal : C.muted} fillOpacity={i < 3 ? 0.9 : 0.4} />
        ))}
        <path
          d={SCREE.map((_, i) => {
            const cum = SCREE.slice(0, i + 1).reduce((a, b) => a + b, 0);
            return `${i ? "L" : "M"}${30.5 + i * 23},${124 - cum * 108}`;
          }).join(" ")}
          fill="none"
          stroke={C.amber}
          strokeWidth={2}
        />
        <line x1={18} x2={230} y1={124} y2={124} stroke={C.grid} />
        <text x={22} y={140} fontSize={9.5} fill={C.muted}>PC1 … PC9</text>
        <text x={228} y={140} fontSize={9.5} fill={C.amber} textAnchor="end">running total</text>
        <text x={102} y={44} fontSize={9.5} fill={C.fg}>3 components keep 87%</text>
      </Art>
    ),
  },
];
