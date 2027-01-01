// Illustrations for the LoRA page.

import { C } from "../colors";
import { Art, type ConceptFigure } from "../shared";

export const loraFigures: ConceptFigure[] = [
  {
    title: "Freeze the big model",
    caption: "Training a large model again means updating billions of numbers. LoRA leaves every one of them alone.",
    art: (
      <Art label="A large block marked frozen, with a small block marked trained beside it">
        <rect x={26} y={24} width={110} height={102} rx={10} fill={C.idle} fillOpacity={0.2} stroke={C.idle} />
        <text x={81} y={74} textAnchor="middle" fontSize={13} fontWeight={600} fill={C.fg}>
          big model
        </text>
        <text x={81} y={91} textAnchor="middle" fontSize={11} fill={C.muted}>
          frozen
        </text>
        <rect x={166} y={60} width={48} height={30} rx={7} fill={C.teal} fillOpacity={0.3} stroke={C.teal} strokeWidth={1.5} />
        <path d="M137,75 H165" stroke={C.teal} strokeWidth={2} strokeDasharray="4 3" />
        <text x={190} y={79} textAnchor="middle" fontSize={11} fontWeight={600} fill={C.fg}>
          LoRA
        </text>
        <text x={190} y={107} textAnchor="middle" fontSize={11} fill={C.muted}>
          trained
        </text>
      </Art>
    ),
  },
  {
    title: "Two thin matrices make a big one",
    caption: "A tall thin matrix times a wide thin one fills a whole square. So a few numbers can nudge all the others.",
    art: (
      <Art label="A tall thin matrix B times a wide thin matrix A equals a full square change">
        <rect x={18} y={35} width={9} height={80} fill={C.teal} />
        <text x={22} y={27} textAnchor="middle" fontSize={12} fontWeight={600} fill={C.fg}>
          B
        </text>
        <text x={40} y={80} textAnchor="middle" fontSize={15} fill={C.fg}>
          ×
        </text>
        <rect x={54} y={70} width={72} height={9} fill={C.violet} />
        <text x={90} y={62} textAnchor="middle" fontSize={12} fontWeight={600} fill={C.fg}>
          A
        </text>
        <text x={140} y={80} textAnchor="middle" fontSize={15} fill={C.fg}>
          =
        </text>
        {Array.from({ length: 64 }, (_, i) => {
          const r = Math.floor(i / 8);
          const c = i % 8;
          const v = Math.sin(r * 1.3 + 0.6) * Math.cos(c * 0.9 + 0.3);
          return <rect key={i} x={154 + c * 9} y={39 + r * 9} width={9} height={9} fill={v > 0 ? C.amber : C.teal} opacity={0.15 + Math.abs(v) * 0.8} />;
        })}
        <text x={190} y={128} textAnchor="middle" fontSize={11} fill={C.muted}>
          the change to W
        </text>
      </Art>
    ),
  },
  {
    title: "Plug in, swap, unplug",
    caption: "Because the model itself never changes, one copy can serve many jobs. Each job is just a small adapter.",
    art: (
      <Art label="One big model with three small adapters. One is plugged in, two are waiting">
        <rect x={20} y={42} width={88} height={66} rx={9} fill={C.idle} fillOpacity={0.2} stroke={C.idle} />
        <text x={64} y={79} textAnchor="middle" fontSize={12} fontWeight={600} fill={C.fg}>
          one model
        </text>
        {["support chat", "legal text", "SQL"].map((name, i) => {
          const on = i === 0;
          const y = 22 + i * 38;
          return (
            <g key={name} opacity={on ? 1 : 0.6}>
              {on && <path d="M109,75 C124,75 118,36 134,36" fill="none" stroke={C.teal} strokeWidth={2} />}
              <rect x={136} y={y} width={88} height={28} rx={7} fill={on ? C.teal : C.card} fillOpacity={on ? 0.28 : 1} stroke={on ? C.teal : C.grid} strokeWidth={on ? 1.5 : 1} />
              <text x={180} y={y + 18} textAnchor="middle" fontSize={11} fill={C.fg}>
                {name}
              </text>
            </g>
          );
        })}
      </Art>
    ),
  },
];
