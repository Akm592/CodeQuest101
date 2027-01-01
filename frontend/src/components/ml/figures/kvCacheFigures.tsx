// Illustrations for the KV cache page.

import { C } from "../colors";
import { Arrowhead, Art, type ConceptFigure } from "../shared";

const Cell = ({ x, y, color, text }: { x: number; y: number; color: string; text: string }) => (
  <g>
    <rect x={x} y={y} width={26} height={22} rx={5} fill={color} fillOpacity={0.3} stroke={color} strokeWidth={1.3} />
    <text x={x + 13} y={y + 15} textAnchor="middle" fontSize={11} fontWeight={600} fill={C.fg}>
      {text}
    </text>
  </g>
);

export const kvCacheFigures: ConceptFigure[] = [
  {
    title: "A reply is written one word at a time",
    caption: "For each new word, the model looks back at all the text so far. It does that through two notes on each word: a key and a value.",
    art: (
      <Art label="Four words, each with a key and a value. The next word looks back at all of them">
        <Arrowhead id="kv-fig-arrow" color={C.sky} />
        {["I", "like", "warm", "tea"].map((w, i) => (
          <g key={w}>
            <text x={30 + i * 42} y={74} textAnchor="middle" fontSize={12} fontWeight={600} fill={C.fg}>
              {w}
            </text>
            <Cell x={17 + i * 42} y={84} color={C.amber} text="K" />
            <Cell x={17 + i * 42} y={110} color={C.amber} text="V" />
            <path d={`M210,62 C205,${18 + i * 7} ${40 + i * 42},${18 + i * 7} ${32 + i * 42},58`} fill="none" stroke={C.sky} strokeWidth={1.4} markerEnd="url(#kv-fig-arrow)" />
          </g>
        ))}
        <rect x={194} y={64} width={34} height={24} rx={6} fill="none" stroke={C.sky} strokeWidth={1.5} strokeDasharray="4 3" />
        <text x={211} y={80} textAnchor="middle" fontSize={12} fill={C.fg}>
          ?
        </text>
      </Art>
    ),
  },
  {
    title: "Those notes never change",
    caption: "Each word only looks back, never ahead. So adding a word can't alter the keys and values before it, and making them again is wasted work.",
    art: (
      <Art label="Row by row: each round makes one new pair, and the earlier ones are kept">
        {[1, 2, 3, 4].map((n, row) => (
          <g key={n}>
            <text x={12} y={33 + row * 30} fontSize={11} fill={C.muted}>
              word {n}
            </text>
            {Array.from({ length: n }, (_, i) => (
              <Cell key={i} x={62 + i * 42} y={18 + row * 30} color={i === n - 1 ? C.amber : C.teal} text="KV" />
            ))}
          </g>
        ))}
      </Art>
    ),
  },
  {
    title: "The price is memory",
    caption: "The notes have to stay on the graphics card for as long as the chat goes on, and every user needs their own.",
    art: (
      <Art label="A graphics card's memory: a large part for the model, and a growing stack of caches, one for each user">
        <rect x={22} y={22} width={196} height={92} rx={10} fill="none" stroke={C.muted} strokeWidth={1.5} />
        <rect x={30} y={30} width={76} height={76} rx={6} fill={C.idle} fillOpacity={0.3} stroke={C.idle} />
        <text x={68} y={72} textAnchor="middle" fontSize={12} fontWeight={600} fill={C.fg}>
          model
        </text>
        {[88, 54, 70, 30].map((w, i) => (
          <rect key={i} x={114} y={31 + i * 19.5} width={w} height={15} rx={4} fill={C.teal} fillOpacity={0.45} stroke={C.teal} />
        ))}
        <text x={120} y={133} textAnchor="middle" fontSize={11} fill={C.muted}>
          graphics memory
        </text>
      </Art>
    ),
  },
];
