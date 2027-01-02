// Illustrations for the Quantization page.

import { C } from "../colors";
import { Arrowhead, Art, type ConceptFigure } from "../shared";

export const quantizationFigures: ConceptFigure[] = [
  {
    title: "A model is a pile of numbers",
    caption: "An “8B” model has about 8 billion of them. At 16 bits each, that's 16 GB, which is too big for most home graphics cards.",
    art: (
      <Art label="A grid of numbers that doesn't fit inside a smaller graphics card">
        {["0.1274", "−0.3381", "0.0846", "0.4512", "−0.2190", "0.0327"].map((n, i) => (
          <g key={n}>
            <rect x={14 + (i % 2) * 66} y={24 + Math.floor(i / 2) * 34} width={62} height={28} rx={6} fill={C.amber} fillOpacity={0.25} stroke={C.amber} />
            <text x={45 + (i % 2) * 66} y={42 + Math.floor(i / 2) * 34} textAnchor="middle" fontSize={12} fill={C.fg}>
              {n}
            </text>
          </g>
        ))}
        <rect x={164} y={46} width={62} height={50} rx={8} fill="none" stroke={C.muted} strokeWidth={1.8} strokeDasharray="5 4" />
        <text x={195} y={68} textAnchor="middle" fontSize={12} fill={C.fg}>
          your
        </text>
        <text x={195} y={84} textAnchor="middle" fontSize={12} fill={C.fg}>
          memory
        </text>
      </Art>
    ),
  },
  {
    title: "Round each one to a nearby step",
    caption: "Instead of the exact number, keep only which step it's closest to. Choosing from 8 steps takes 3 bits, and from 16 steps, 4.",
    art: (
      <Art label="A number on a line being pulled to the nearest of several evenly spaced steps">
        <Arrowhead id="quant-fig-arrow" color={C.redText} />
        <line x1={18} x2={222} y1={92} y2={92} stroke={C.muted} strokeWidth={1.5} />
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i}>
            <line x1={25 + i * 27} x2={25 + i * 27} y1={82} y2={102} stroke={C.teal} strokeWidth={i === 5 ? 5 : 2.5} />
            <text x={25 + i * 27} y={119} textAnchor="middle" fontSize={12} fontWeight={i === 5 ? 700 : 400} fill={C.fg}>
              {i}
            </text>
          </g>
        ))}
        <circle cx={148} cy={52} r={7} fill={C.amber} />
        <text x={148} y={36} textAnchor="middle" fontSize={12} fill={C.fg}>
          0.1274
        </text>
        <path d="M149,61 L158,77" stroke={C.redText} strokeWidth={2} markerEnd="url(#quant-fig-arrow)" />
      </Art>
    ),
  },
  {
    title: "Smaller, a bit rougher",
    caption: "The file shrinks to less than a third, and the answers change only a little. Go too far, and they fall apart.",
    art: (
      <Art label="Three bars, for 16, 4 and 2 bits, getting smaller. The first two are fine and the last is broken">
        {[
          { h: 80, bits: "16 bits", mark: "✓", color: C.amber },
          { h: 25, bits: "4 bits", mark: "✓", color: C.teal },
          { h: 13, bits: "2 bits", mark: "✗", color: C.red },
        ].map((b, i) => (
          <g key={b.bits}>
            <rect x={26 + i * 70} y={112 - b.h} width={48} height={b.h} rx={5} fill={b.color} fillOpacity={0.4} stroke={b.color} strokeWidth={1.5} />
            <text x={50 + i * 70} y={104 - b.h} textAnchor="middle" fontSize={16} fontWeight={700} fill={C.fg}>
              {b.mark}
            </text>
            <text x={50 + i * 70} y={130} textAnchor="middle" fontSize={12} fill={C.fg}>
              {b.bits}
            </text>
          </g>
        ))}
      </Art>
    ),
  },
];
