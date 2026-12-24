// Illustrations for the Google Docs case study.

import type { FC } from "react";

import { C } from "../../ml/colors";
import { Arrowhead, Art, type ConceptFigure } from "../../ml/shared";

const Box: FC<{ x: number; y: number; w: number; title: string; color: string; h?: number }> = ({ x, y, w, title, color, h = 28 }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={7} fill={color} fillOpacity={0.14} stroke={color} strokeWidth={1.5} />
    <text x={x + w / 2} y={y + h / 2 + 3.5} textAnchor="middle" fontSize={9.5} fontWeight={600} fill={C.fg}>
      {title}
    </text>
  </g>
);

/** Letters in a row of cells, each with its position. `mark` is the cell a change points at. */
const Letters: FC<{ y: number; text: string; mark: number; color: string }> = ({ y, text, mark, color }) => (
  <g>
    {Array.from(text).map((ch, i) => (
      <g key={i}>
        <rect x={14 + i * 24} y={y} width={22} height={24} rx={4} fill={i === mark ? color : C.muted} fillOpacity={i === mark ? 0.35 : 0.12} stroke={i === mark ? color : "none"} strokeWidth={1.5} />
        <text x={25 + i * 24} y={y + 16} textAnchor="middle" fontSize={12} fontWeight={600} fill={C.fg}>
          {ch}
        </text>
        <text x={25 + i * 24} y={y + 35} textAnchor="middle" fontSize={8.5} fill={C.muted}>
          {i + 1}
        </text>
      </g>
    ))}
  </g>
);

export const googleDocsFigures: ConceptFigure[] = [
  {
    title: "A document is a list of changes",
    caption: "What is saved is not the text but what everyone did, in order. Play the list, and you get the text.",
    art: (
      <Art label="Three changes on the left are played to give the text on the right">
        <Arrowhead id="gf-1" color={C.fg} />
        <Box x={8} y={20} w={112} title="1. add “Hello” at 1" color={C.sky} />
        <Box x={8} y={56} w={112} title="2. add “ world” at 6" color={C.sky} />
        <Box x={8} y={92} w={112} title="3. add “!” at 12" color={C.amber} />
        <line x1={124} x2={148} y1={70} y2={70} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#gf-1)" />
        <Box x={154} y={56} w={80} title="Hello world!" color={C.green} />
      </Art>
    ),
  },
  {
    title: "Positions move",
    caption: "Arjun wants to delete the B, at 2. Meera has typed “Hi” in front, so the B is now at 4. The change must move too.",
    art: (
      <Art label="The letters A B C, then the letters H i A B C: the B moves from position 2 to 4">
        <Letters y={16} text="ABC" mark={1} color={C.amber} />
        <Letters y={84} text="HiABC" mark={3} color={C.amber} />
        <text x={150} y={32} fontSize={9.5} fill={C.muted}>
          delete at 2
        </text>
        <text x={150} y={100} fontSize={9.5} fill={C.fg}>
          delete at 4
        </text>
      </Art>
    ),
  },
  {
    title: "One order for everyone",
    caption: "Two changes can leave at the same moment. The server numbers them, and every copy follows its numbers.",
    art: (
      <Art label="Meera and Arjun both send to the server, which numbers their changes 2 and 3">
        <Arrowhead id="gf-3" color={C.fg} />
        <Box x={8} y={24} w={54} title="Meera" color={C.sky} />
        <Box x={8} y={90} w={54} title="Arjun" color={C.amber} />
        <Box x={104} y={57} w={54} title="Server" color={C.teal} />
        <line x1={64} x2={101} y1={40} y2={62} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#gf-3)" />
        <line x1={64} x2={101} y1={102} y2={80} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#gf-3)" />
        <line x1={160} x2={181} y1={71} y2={71} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#gf-3)" />
        <Box x={186} y={40} w={48} title="2. Meera" color={C.sky} />
        <Box x={186} y={76} w={48} title="3. Arjun" color={C.amber} />
      </Art>
    ),
  },
];
