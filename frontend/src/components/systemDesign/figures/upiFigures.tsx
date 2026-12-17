// Illustrations for the UPI case study.

import type { FC } from "react";

import { C } from "../../ml/colors";
import { Arrowhead, Art, type ConceptFigure } from "../../ml/shared";

const Box: FC<{ x: number; y: number; w: number; title: string; color: string }> = ({ x, y, w, title, color }) => (
  <g>
    <rect x={x} y={y} width={w} height={34} rx={7} fill={color} fillOpacity={0.14} stroke={color} strokeWidth={1.5} />
    <text x={x + w / 2} y={y + 20.5} textAnchor="middle" fontSize={9.5} fontWeight={600} fill={C.fg}>
      {title}
    </text>
  </g>
);

const Note: FC<{ x: number; y: number; children: string; color?: string; bold?: boolean }> = ({ x, y, children, color = C.muted, bold }) => (
  <text x={x} y={y} textAnchor="middle" fontSize={9.5} fontWeight={bold ? 700 : 400} fill={color}>
    {children}
  </text>
);

export const upiFigures: ConceptFigure[] = [
  {
    title: "Two banks, two databases",
    caption: "No single transaction can cover both accounts. UPI sits in the middle, debits one bank, then credits the other.",
    art: (
      <Art label="UPI sends a debit to Asha's bank, then a credit to Ravi's bank">
        <Arrowhead id="uf-1" color={C.fg} />
        <Box x={8} y={56} w={64} title="Asha's bank" color={C.sky} />
        <Box x={98} y={56} w={44} title="UPI" color={C.teal} />
        <Box x={168} y={56} w={64} title="Ravi's bank" color={C.green} />
        <line x1={97} x2={75} y1={73} y2={73} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#uf-1)" />
        <line x1={143} x2={165} y1={73} y2={73} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#uf-1)" />
        <Note x={84} y={46}>1. debit</Note>
        <Note x={156} y={46}>2. credit</Note>
        <Note x={120} y={118}>no shared database</Note>
      </Art>
    ),
  },
  {
    title: "Silence is not failure",
    caption: "If a bank doesn't reply in time, the money may or may not have moved. A wrong guess creates money or loses it.",
    art: (
      <Art label="A credit request gets no reply in 15 seconds, which leaves two possibilities: credited or not credited">
        <Arrowhead id="uf-2" color={C.fg} />
        <Box x={8} y={24} w={48} title="UPI" color={C.teal} />
        <Box x={168} y={24} w={64} title="Ravi's bank" color={C.green} />
        <line x1={57} x2={165} y1={41} y2={41} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#uf-2)" />
        <Note x={111} y={34}>credit ₹500</Note>
        <Note x={120} y={86} color={C.amber} bold>
          15 seconds, no reply
        </Note>
        <line x1={120} x2={120} y1={98} y2={128} stroke={C.grid} strokeDasharray="3 3" />
        <Note x={66} y={117} color={C.fg}>credited?</Note>
        <Note x={174} y={117} color={C.fg}>not credited?</Note>
      </Art>
    ),
  },
  {
    title: "People now, banks later",
    caption: "Ravi sees ₹500 at once. The banks add everything up and settle only the difference, several times a day.",
    art: (
      <Art label="Many payments on the left become one net transfer between banks on the right">
        <Arrowhead id="uf-3" color={C.sky} />
        <Arrowhead id="uf-4" color={C.green} />
        {Array.from({ length: 8 }, (_, i) => (
          <line key={i} x1={18} x2={104} y1={28 + i * 10} y2={28 + i * 10} stroke={C.sky} strokeWidth={1.3} markerEnd="url(#uf-3)" />
        ))}
        <line x1={140} x2={218} y1={63} y2={63} stroke={C.green} strokeWidth={4} markerEnd="url(#uf-4)" />
        <Note x={61} y={128}>many payments, now</Note>
        <Note x={180} y={128}>one net transfer, later</Note>
      </Art>
    ),
  },
];
