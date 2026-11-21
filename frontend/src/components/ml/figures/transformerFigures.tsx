// Illustrations for the Transformer page, on the shared 240×150 canvas.

import { C } from "../colors";
import { Art, Arrowhead, type ConceptFigure } from "../shared";

export const transformerFigures: ConceptFigure[] = [
  {
    title: "Every word at once",
    caption: "Older translation models read a sentence one word at a time. The Transformer reads every word at once, and attention lets any word use information from any other word in a single step.",
    art: (
      <Art label="Top: a chain of words processed one after another. Bottom: every word connected to every other word at once">
        <Arrowhead id="tf-chain" color={C.muted} />
        <text x={10} y={16} fontSize={9} fill={C.muted}>one after another</text>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <circle cx={30 + i * 45} cy={36} r={10} fill={C.card} stroke={C.muted} />
            {i < 4 && <line x1={41 + i * 45} x2={64 + i * 45} y1={36} y2={36} stroke={C.muted} markerEnd="url(#tf-chain)" />}
          </g>
        ))}
        <text x={10} y={74} fontSize={9} fill={C.muted}>all at once, with attention</text>
        {[0, 1, 2, 3, 4].flatMap((i) =>
          [0, 1, 2, 3, 4]
            .filter((j) => j > i)
            .map((j) => (
              <path
                key={`${i}${j}`}
                d={`M${30 + i * 45},120 Q${30 + ((i + j) / 2) * 45},${120 - (j - i) * 11} ${30 + j * 45},120`}
                fill="none"
                stroke={C.violet}
                strokeOpacity={0.55}
              />
            )),
        )}
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={i} cx={30 + i * 45} cy={124} r={10} fill={C.violet} fillOpacity={0.3} stroke={C.violet} />
        ))}
      </Art>
    ),
  },
  {
    title: "One layer: two sub-layers",
    caption: "Each layer does two things: attention (words exchange information) and a feed-forward network (each word thinks on its own). Around both: a shortcut that adds the input back, then a normalisation.",
    art: (
      <Art label="A layer: input, attention, add and norm, feed-forward, add and norm, output, with dashed shortcut lines around each sub-layer">
        <Arrowhead id="tf-l" color={C.muted} />
        <Arrowhead id="tf-r" color={C.amber} />
        {(
          [
            [118, "input", C.sky],
            [92, "attention", C.violet],
            [68, "add & norm", C.amber],
            [44, "feed-forward", C.teal],
            [20, "add & norm", C.amber],
          ] as const
        ).map(([y, label, tone]) => (
          <g key={`${y}`}>
            <rect x={60} y={y} width={110} height={18} rx={6} fill={tone} fillOpacity={0.2} stroke={tone} />
            <text x={115} y={y + 13} textAnchor="middle" fontSize={10} fill={C.fg}>{label}</text>
          </g>
        ))}
        {[118, 92, 68, 44].map((y) => (
          <line key={y} x1={115} x2={115} y1={y} y2={y - 6} stroke={C.muted} markerEnd="url(#tf-l)" />
        ))}
        <path d="M170,127 H196 V77 H174" fill="none" stroke={C.amber} strokeDasharray="4 3" markerEnd="url(#tf-r)" />
        <path d="M170,77 H210 V29 H174" fill="none" stroke={C.amber} strokeDasharray="4 3" markerEnd="url(#tf-r)" />
        <text x={8} y={80} fontSize={9} fill={C.amber}>x +</text>
        <text x={8} y={92} fontSize={9} fill={C.amber}>sub(x)</text>
      </Art>
    ),
  },
  {
    title: "No peeking ahead",
    caption: "When the decoder writes a translation, each position may only attend to the positions before it. A mask sets the future scores to −∞, so softmax gives them exactly zero weight.",
    art: (
      <Art label="A 5 by 5 attention grid: cells on or below the diagonal are open, cells above are masked">
        <text x={24} y={16} fontSize={9} fill={C.muted}>looks at →</text>
        {["I", "am", "very", "tired", "."].map((w, j) => (
          <text key={`c${j}`} x={70 + j * 24 + 10} y={30} textAnchor="middle" fontSize={8.5} fill={C.muted}>{w}</text>
        ))}
        {["I", "am", "very", "tired", "."].map((w, i) => (
          <g key={`r${i}`}>
            <text x={64} y={48 + i * 22} textAnchor="end" fontSize={8.5} fill={C.muted}>{w}</text>
            {[0, 1, 2, 3, 4].map((j) => (
              <rect
                key={j}
                x={70 + j * 24}
                y={36 + i * 22}
                width={20}
                height={18}
                rx={3}
                fill={j <= i ? C.violet : "none"}
                fillOpacity={j <= i ? 0.55 : 0}
                stroke={j <= i ? C.violet : C.grid}
                strokeDasharray={j <= i ? undefined : "3 2"}
              />
            ))}
          </g>
        ))}
        <text x={200} y={70} fontSize={9} fill={C.muted}>−∞</text>
        <text x={200} y={82} fontSize={9} fill={C.muted}>hidden</text>
      </Art>
    ),
  },
];
