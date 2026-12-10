// Illustrations for the Caching page. The traffic share comes from the same
// Zipf model the simulator uses.

import type { FC } from "react";

import { CACHE_MS, DB_MS, KEYS, SKEW } from "../../../lib/sysdesign/caching";
import { Zipf } from "../../../lib/sysdesign/sim";
import { C } from "../../ml/colors";
import { Arrowhead, Art, type ConceptFigure } from "../../ml/shared";

const Box: FC<{ x: number; y: number; w: number; h: number; title: string; sub?: string; color: string }> = ({ x, y, w, h, title, sub, color }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={8} fill={color} fillOpacity={0.14} stroke={color} strokeWidth={1.5} />
    <text x={x + w / 2} y={y + (sub ? h / 2 - 2 : h / 2 + 4)} textAnchor="middle" fontSize={11} fontWeight={600} fill={C.fg}>
      {title}
    </text>
    {sub && (
      <text x={x + w / 2} y={y + h / 2 + 12} textAnchor="middle" fontSize={9} fill={C.muted}>
        {sub}
      </text>
    )}
  </g>
);

const zipf = new Zipf(KEYS, SKEW.strong.s);
const TOP = 100;
const topShare = zipf.topShare(TOP);
// Bars: the share of traffic in each tenth of the keys, most popular first.
const deciles = Array.from({ length: 10 }, (_, i) => zipf.topShare((i + 1) * 100) - zipf.topShare(i * 100));

export const cachingFigures: ConceptFigure[] = [
  {
    title: "Ask the cache first",
    caption: `A hit is answered from memory in about ${CACHE_MS} ms. A miss goes on to the database (about ${DB_MS} ms here), and the answer is stored in the cache for next time.`,
    art: (
      <Art label="An app asks the cache; on a hit it returns, on a miss it goes to the database and fills the cache">
        <Arrowhead id="cf-green" color={C.green} />
        <Arrowhead id="cf-amber" color={C.amber} />
        <Box x={8} y={52} w={52} h={40} title="App" color={C.sky} />
        <Box x={98} y={52} w={56} h={40} title="Cache" sub={`~${CACHE_MS} ms`} color={C.teal} />
        <Box x={184} y={52} w={50} h={40} title="DB" sub={`~${DB_MS} ms`} color={C.violet} />
        <line x1={62} y1={64} x2={95} y2={64} stroke={C.fg} strokeWidth={1.2} markerEnd="url(#cf-green)" />
        <path d="M96,82 C84,96 70,96 63,84" fill="none" stroke={C.green} strokeWidth={1.5} markerEnd="url(#cf-green)" />
        <text x={79} y={112} textAnchor="middle" fontSize={10} fill={C.green}>
          hit
        </text>
        <line x1={156} y1={64} x2={181} y2={64} stroke={C.amber} strokeWidth={1.5} markerEnd="url(#cf-amber)" />
        <text x={168} y={46} textAnchor="middle" fontSize={10} fill={C.amber}>
          miss
        </text>
        <path d="M200,94 C196,126 140,128 128,96" fill="none" stroke={C.amber} strokeWidth={1.2} strokeDasharray="4 3" markerEnd="url(#cf-amber)" />
        <text x={168} y={136} textAnchor="middle" fontSize={9} fill={C.muted}>
          store it for next time
        </text>
      </Art>
    ),
  },
  {
    title: "A few keys get most of the traffic",
    caption: `Real traffic is skewed. With Zipf popularity (s = ${SKEW.strong.s}), the top ${TOP} of ${KEYS.toLocaleString()} keys get ${Math.round(topShare * 100)}% of the requests, so a small cache goes a long way.`,
    art: (
      <Art label={`Bars of traffic share by tenth of the keys; the first tenth is tall and teal`}>
        {deciles.map((d, i) => {
          const h = (d / deciles[0]) * 96;
          return <rect key={i} x={16 + i * 21} y={118 - h} width={16} height={h} rx={3} fill={i === 0 ? C.teal : C.idle} fillOpacity={i === 0 ? 0.9 : 0.6} />;
        })}
        <line x1={12} y1={118} x2={228} y2={118} stroke={C.grid} />
        <text x={24} y={16} fontSize={10} fill={C.teal}>
          top 10% of keys: {Math.round(topShare * 100)}% of requests
        </text>
        <text x={120} y={136} textAnchor="middle" fontSize={9} fill={C.muted}>
          keys, most popular first, in tenths
        </text>
      </Art>
    ),
  },
  {
    title: "Full? Something has to go",
    caption: "A cache is small on purpose, so it is almost always full. The eviction policy picks what to drop: LRU throws out whatever was used least recently.",
    art: (
      <Art label="Three cache slots ordered from least to most recently used; the least recent is pushed out as a new key arrives">
        <Arrowhead id="cf-red" color={C.red} />
        <Arrowhead id="cf-teal" color={C.teal} />
        <text x={120} y={22} textAnchor="middle" fontSize={9} fill={C.muted}>
          least recent ← → most recent
        </text>
        {["C", "A", "B"].map((k, i) => (
          <g key={k}>
            <rect x={56 + i * 46} y={44} width={38} height={36} rx={7} fill={i === 0 ? C.red : C.teal} fillOpacity={0.16} stroke={i === 0 ? C.red : C.teal} strokeWidth={1.5} />
            <text x={75 + i * 46} y={67} textAnchor="middle" fontSize={13} fontWeight={600} fill={C.fg} textDecoration={i === 0 ? "line-through" : undefined}>
              {k}
            </text>
          </g>
        ))}
        <line x1={58} y1={96} x2={24} y2={122} stroke={C.red} strokeWidth={1.5} markerEnd="url(#cf-red)" />
        <text x={20} y={138} fontSize={10} fill={C.redText}>
          evicted
        </text>
        <rect x={196} y={104} width={32} height={30} rx={7} fill={C.green} fillOpacity={0.16} stroke={C.green} strokeWidth={1.5} />
        <text x={212} y={124} textAnchor="middle" fontSize={13} fontWeight={600} fill={C.fg}>
          D
        </text>
        <path d="M206,102 C204,92 196,88 190,84" fill="none" stroke={C.teal} strokeWidth={1.3} markerEnd="url(#cf-teal)" />
        <text x={150} y={124} textAnchor="end" fontSize={10} fill={C.green}>
          new key
        </text>
      </Art>
    ),
  },
];
