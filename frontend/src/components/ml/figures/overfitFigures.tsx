// Illustrations for the Overfitting page, on the shared 240×150 canvas.

import { C } from "../colors";
import { Art, type ConceptFigure } from "../shared";

// Eight noisy points on the page's curve, cos(1.5πu), drawn at x = 20 + 200u.
const U = [0.04, 0.17, 0.3, 0.42, 0.55, 0.68, 0.81, 0.95];
const NOISE = [0.12, -0.2, 0.18, -0.15, 0.2, -0.22, 0.16, -0.1];
const truth = (u: number) => Math.cos(1.5 * Math.PI * u);
const PTS = U.map((u, i) => [u, truth(u) + NOISE[i]]);
const px = (u: number) => 20 + 200 * u;
const py = (v: number) => 75 - 42 * v;

/** The polynomial through all eight points (Lagrange form): the overfit. */
const through = (u: number) =>
  PTS.reduce((s, [ui, vi], i) => s + vi * PTS.reduce((p, [uj], j) => (j === i ? p : (p * (u - uj)) / (ui - uj)), 1), 0);

const path = (f: (u: number) => number, from = 0, to = 1) =>
  Array.from({ length: 121 }, (_, i) => {
    const u = from + ((to - from) * i) / 120;
    const v = Math.max(-1.8, Math.min(1.8, f(u)));
    return `${i ? "L" : "M"}${px(u).toFixed(1)},${py(v).toFixed(1)}`;
  }).join(" ");

const dots = PTS.map(([u, v]) => <circle key={u} cx={px(u)} cy={py(v)} r={4} fill={C.teal} />);

export const overfitFigures: ConceptFigure[] = [
  {
    title: "Memorising isn't learning",
    caption: "A flexible enough model can pass through every training point, noise and all. It scores perfectly on what it has seen and wildly wrong in between and beyond.",
    art: (
      <Art label="Eight points near a smooth dashed curve. A wiggly curve passes exactly through every point and swings far away between them.">
        <path d={path(truth)} fill="none" stroke={C.muted} strokeWidth={1.5} strokeDasharray="5 4" />
        <path d={path(through, 0.01, 0.99)} fill="none" stroke={C.red} strokeWidth={2} />
        {dots}
        <text x={150} y={18} fontSize={9.5} fill={C.redText}>fits every point</text>
        <text x={22} y={146} fontSize={9.5} fill={C.muted}>the real pattern (dashed)</text>
      </Art>
    ),
  },
  {
    title: "Training error lies",
    caption: "As a model gets more flexible, its error on the training data only goes down. Its error on new data falls, then rises again. The sweet spot is at the bottom of that U.",
    art: (
      <Art label="Two curves against model complexity: training error falls steadily, validation error falls then rises, with its lowest point marked">
        <line x1={24} y1={128} x2={226} y2={128} stroke={C.grid} />
        <line x1={24} y1={14} x2={24} y2={128} stroke={C.grid} />
        <path d="M28,40 C70,96 120,112 222,122" fill="none" stroke={C.teal} strokeWidth={2.2} />
        <path d="M28,34 C66,96 96,100 118,98 S180,76 222,20" fill="none" stroke={C.amber} strokeWidth={2.2} />
        <circle cx={112} cy={98.5} r={4} fill={C.green} />
        <text x={112} y={88} fontSize={9.5} fill={C.green} textAnchor="middle">sweet spot</text>
        <text x={160} y={138} fontSize={9.5} fill={C.teal}>training</text>
        <text x={170} y={24} fontSize={9.5} fill={C.amber} textAnchor="end">new data</text>
        <text x={125} y={148} fontSize={9} fill={C.muted} textAnchor="middle">more flexible →</text>
        <text x={14} y={72} fontSize={9} fill={C.muted} textAnchor="middle" transform="rotate(-90 14 72)">error</text>
      </Art>
    ),
  },
  {
    title: "Regularisation calms it down",
    caption: "Charge the model for large weights and the wild swings cost too much to keep. The curve smooths out toward the real pattern, even though it is just as flexible as before.",
    art: (
      <Art label="The wiggly curve faded, a smooth curve close to the real pattern, and two small bar charts of the weights: tall before, short after">
        <path d={path(through, 0.01, 0.99)} fill="none" stroke={C.red} strokeOpacity={0.3} strokeWidth={1.5} />
        <path d={path((u) => 0.92 * truth(u) + 0.02)} fill="none" stroke={C.violet} strokeWidth={2.5} />
        {dots}
        {[14, -18, 20, -10, 16].map((h, i) => (
          <rect key={`a${i}`} x={160 + i * 7} y={h > 0 ? 34 - h : 34} width={5} height={Math.abs(h)} rx={1} fill={C.red} fillOpacity={0.6} />
        ))}
        {[6, -4, 3, -1, 1].map((h, i) => (
          <rect key={`b${i}`} x={202 + i * 6} y={h > 0 ? 34 - h : 34} width={4} height={Math.abs(h)} rx={1} fill={C.violet} />
        ))}
        <text x={176} y={64} fontSize={8.5} fill={C.muted} textAnchor="middle">before</text>
        <text x={214} y={64} fontSize={8.5} fill={C.muted} textAnchor="middle">after</text>
      </Art>
    ),
  },
];
