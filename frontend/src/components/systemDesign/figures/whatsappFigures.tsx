// Illustrations for the WhatsApp case study.

import type { FC } from "react";

import { C } from "../../ml/colors";
import { Arrowhead, Art, type ConceptFigure } from "../../ml/shared";

const Box: FC<{ x: number; y: number; w: number; title: string; color: string; h?: number }> = ({ x, y, w, title, color, h = 34 }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={7} fill={color} fillOpacity={0.14} stroke={color} strokeWidth={1.5} />
    <text x={x + w / 2} y={y + h / 2 + 3.5} textAnchor="middle" fontSize={9.5} fontWeight={600} fill={C.fg}>
      {title}
    </text>
  </g>
);

const Note: FC<{ x: number; y: number; children: string; color?: string; bold?: boolean }> = ({ x, y, children, color = C.muted, bold }) => (
  <text x={x} y={y} textAnchor="middle" fontSize={9.5} fontWeight={bold ? 700 : 400} fill={color}>
    {children}
  </text>
);

/** A small padlock, centred on (x, y). */
const Lock: FC<{ x: number; y: number; color: string }> = ({ x, y, color }) => (
  <g>
    <path d={`M${x - 4} ${y - 1}v-3a4 4 0 0 1 8 0v3`} fill="none" stroke={color} strokeWidth={1.4} />
    <rect x={x - 6} y={y - 1} width={12} height={9} rx={2} fill={color} />
  </g>
);

export const whatsappFigures: ConceptFigure[] = [
  {
    title: "A post office that can't read",
    caption: "The message is locked on Asha's phone and opened only on Ravi's devices. The server passes along bytes it can't read.",
    art: (
      <Art label="A locked message travels from Asha's phone through the server to Ravi's phone">
        <Arrowhead id="wf-1" color={C.fg} />
        <Box x={8} y={56} w={56} title="Asha" color={C.sky} />
        <Box x={92} y={56} w={56} title="Server" color={C.teal} />
        <Box x={176} y={56} w={56} title="Ravi" color={C.green} />
        <line x1={65} x2={89} y1={73} y2={73} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#wf-1)" />
        <line x1={149} x2={173} y1={73} y2={73} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#wf-1)" />
        <Lock x={77} y={46} color={C.amber} />
        <Lock x={161} y={46} color={C.amber} />
        <Note x={120} y={118}>locked the whole way</Note>
      </Art>
    ),
  },
  {
    title: "One copy per device",
    caption: "Ravi's phone and laptop each have their own keys, so Asha's phone sends each one its own locked copy.",
    art: (
      <Art label="Asha's phone sends two separate copies, one to Ravi's phone and one to his laptop">
        <Arrowhead id="wf-2" color={C.fg} />
        <Box x={8} y={56} w={56} title="Asha" color={C.sky} />
        <Box x={164} y={28} w={68} title="Ravi's phone" color={C.green} />
        <Box x={164} y={86} w={68} title="Ravi's laptop" color={C.green} />
        <line x1={65} x2={161} y1={68} y2={46} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#wf-2)" />
        <line x1={65} x2={161} y1={78} y2={102} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#wf-2)" />
        <Note x={112} y={46}>copy 1</Note>
        <Note x={112} y={112}>copy 2</Note>
      </Art>
    ),
  },
  {
    title: "Each tick is a promise",
    caption: "One tick: the server has it. Two: a device of Ravi's has it. Blue: Ravi read it. A tick is only shown once it is true.",
    art: (
      <Art label="Three rows: one grey tick for the server, two grey ticks for delivered, two blue ticks for read">
        {(
          [
            [34, false, false, "the server has it"],
            [72, true, false, "on a device of Ravi's"],
            [110, true, true, "Ravi read it"],
          ] as const
        ).map(([y, two, blue, text]) => (
          <g key={y}>
            <path d={`M40 ${y}l5 5 11-12`} fill="none" stroke={blue ? C.sky : C.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            {two && <path d={`M49 ${y + 5}l12-12`} fill="none" stroke={blue ? C.sky : C.muted} strokeWidth={2} strokeLinecap="round" />}
            <text x={78} y={y + 3} fontSize={10} fill={C.fg}>
              {text}
            </text>
          </g>
        ))}
      </Art>
    ),
  },
];
