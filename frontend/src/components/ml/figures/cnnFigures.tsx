// Illustrations for the CNN page, on the shared 240×150 canvas.

import { conv2d, KERNELS } from "../../../lib/ml/cnn";
import { C } from "../colors";
import { Arrowhead, Art, type ConceptFigure } from "../shared";

// A 6×6 picture of a vertical bar, and the 4×4 map the vertical-edge kernel really makes from it.
const BAR = [0, 0, 1, 1, 0, 0];
const CELL = 15;
const FIG_MAP = conv2d(BAR.map(() => BAR), KERNELS.vertical.grid);
const POOL_IN = [
  [1, 3, 0, 2],
  [4, 2, 1, 0],
  [0, 1, 5, 2],
  [2, 0, 3, 1],
];
const POOL_OUT = [
  [4, 2],
  [2, 5],
];

export const cnnFigures: ConceptFigure[] = [
  {
    title: "Slide one small filter everywhere",
    caption: "A 3×3 grid of weights, the kernel, slides across the picture. At each spot it multiplies the 9 pixels under it by its 9 weights and adds them up: one number of the output, the feature map. The same 9 weights are used at every spot.",
    art: (
      <Art label="A 6 by 6 picture of a vertical bar with a 3 by 3 window outlined, an arrow, and the 4 by 4 output with the matching cell outlined">
        <Arrowhead id="cnn-f1" color={C.muted} />
        {BAR.map((_, r) =>
          BAR.map((v, c) => <rect key={`${r}${c}`} x={14 + c * CELL} y={30 + r * CELL} width={CELL - 1} height={CELL - 1} fill={C.fg} fillOpacity={v ? 0.85 : 0.08} />),
        )}
        <rect x={14 + CELL} y={30 + CELL} width={3 * CELL - 1} height={3 * CELL - 1} fill="none" stroke={C.red} strokeWidth={2} />
        <line x1={112} y1={75} x2={138} y2={75} stroke={C.muted} strokeWidth={1.5} markerEnd="url(#cnn-f1)" />
        {FIG_MAP.map((row, r) =>
          row.map((v, c) => (
            <rect key={`m${r}${c}`} x={150 + c * CELL} y={45 + r * CELL} width={CELL - 1} height={CELL - 1} fill={v > 0 ? C.teal : v < 0 ? C.amber : C.fg} fillOpacity={v ? 0.85 : 0.08} />
          )),
        )}
        <rect x={150 + CELL} y={45 + CELL} width={CELL - 1} height={CELL - 1} fill="none" stroke={C.red} strokeWidth={2} />
        <text x={59} y={140} fontSize={9.5} fill={C.muted} textAnchor="middle">
          picture
        </text>
        <text x={180} y={124} fontSize={9.5} fill={C.muted} textAnchor="middle">
          feature map
        </text>
      </Art>
    ),
  },
  {
    title: "Pool to keep the strongest",
    caption: "Max pooling splits the feature map into 2×2 blocks and keeps only the biggest number in each. The map gets 4 times smaller, and a feature that moves a pixel often stays in the same block.",
    art: (
      <Art label="A 4 by 4 grid of numbers split into four 2 by 2 blocks, and the 2 by 2 result holding each block's maximum">
        <Arrowhead id="cnn-f2" color={C.muted} />
        {POOL_IN.map((row, r) =>
          row.map((v, c) => {
            const best = POOL_OUT[r >> 1][c >> 1] === v && POOL_IN.slice((r >> 1) * 2, (r >> 1) * 2 + 2).flatMap((rr) => rr.slice((c >> 1) * 2, (c >> 1) * 2 + 2)).indexOf(v) === (r % 2) * 2 + (c % 2);
            return (
              <g key={`${r}${c}`}>
                <rect x={16 + c * 22} y={30 + r * 22} width={21} height={21} fill={best ? C.teal : C.fg} fillOpacity={best ? 0.75 : 0.07} />
                <text x={26.5 + c * 22} y={45 + r * 22} fontSize={11} textAnchor="middle" fill={best ? "hsl(var(--background))" : C.fg}>
                  {v}
                </text>
              </g>
            );
          }),
        )}
        <line x1={16 + 44} y1={28} x2={16 + 44} y2={120} stroke={C.fg} strokeWidth={1.5} />
        <line x1={14} y1={30 + 44} x2={106} y2={30 + 44} stroke={C.fg} strokeWidth={1.5} />
        <line x1={118} y1={75} x2={144} y2={75} stroke={C.muted} strokeWidth={1.5} markerEnd="url(#cnn-f2)" />
        {POOL_OUT.map((row, r) =>
          row.map((v, c) => (
            <g key={`o${r}${c}`}>
              <rect x={160 + c * 30} y={45 + r * 30} width={29} height={29} fill={C.teal} fillOpacity={0.75} />
              <text x={174.5 + c * 30} y={64 + r * 30} fontSize={13} textAnchor="middle" fill="hsl(var(--background))" fontWeight={600}>
                {v}
              </text>
            </g>
          )),
        )}
        <text x={190} y={124} fontSize={9.5} fill={C.muted} textAnchor="middle">
          max of each block
        </text>
      </Art>
    ),
  },
  {
    title: "Stack layers: edges, then parts, then things",
    caption: "The first layer's kernels find simple edges. The next layer runs its kernels over those edge maps, so it finds combinations: corners and curves. Deeper still, whole parts and objects. Nobody designs these filters: training learns them.",
    art: (
      <Art label="Three panels: short edge strokes, then corners combined from them, then a whole digit seven">
        <Arrowhead id="cnn-f3" color={C.muted} />
        <rect x={8} y={30} width={62} height={80} rx={8} fill="none" stroke={C.grid} />
        <rect x={89} y={30} width={62} height={80} rx={8} fill="none" stroke={C.grid} />
        <rect x={170} y={30} width={62} height={80} rx={8} fill="none" stroke={C.grid} />
        {[
          [18, 45, 38, 45],
          [50, 42, 50, 62],
          [20, 90, 34, 74],
          [44, 96, 60, 96],
          [58, 74, 48, 88],
        ].map(([a, b, c, d], i) => (
          <line key={i} x1={a} y1={b} x2={c} y2={d} stroke={C.teal} strokeWidth={3} strokeLinecap="round" />
        ))}
        <path d="M100,48 H128 L120,64" fill="none" stroke={C.violet} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M104,96 Q112,78 128,84" fill="none" stroke={C.violet} strokeWidth={3} strokeLinecap="round" />
        <path d="M182,46 H220 L196,100" fill="none" stroke={C.amber} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        <line x1={72} y1={70} x2={86} y2={70} stroke={C.muted} strokeWidth={1.5} markerEnd="url(#cnn-f3)" />
        <line x1={153} y1={70} x2={167} y2={70} stroke={C.muted} strokeWidth={1.5} markerEnd="url(#cnn-f3)" />
        <text x={39} y={126} fontSize={9.5} fill={C.teal} textAnchor="middle">
          edges
        </text>
        <text x={120} y={126} fontSize={9.5} fill={C.violet} textAnchor="middle">
          parts
        </text>
        <text x={201} y={126} fontSize={9.5} fill={C.amber} textAnchor="middle">
          “a 7”
        </text>
      </Art>
    ),
  },
];
