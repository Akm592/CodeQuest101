// Illustrations for the YouTube case study.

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

const Note: FC<{ x: number; y: number; children: string; color?: string }> = ({ x, y, children, color = C.muted }) => (
  <text x={x} y={y} textAnchor="middle" fontSize={9.5} fill={color}>
    {children}
  </text>
);

export const youtubeFigures: ConceptFigure[] = [
  {
    title: "Written once, read millions of times",
    caption: "One upload is encoded once, then the same chunks are sent to viewer after viewer. Reading is the side to design for.",
    art: (
      <Art label="One upload on the left fans out to many viewers on the right">
        <Arrowhead id="yf-1" color={C.fg} />
        <Box x={8} y={56} w={60} title="1 upload" color={C.sky} />
        {[18, 52, 86, 120].map((y, i) => (
          <g key={y}>
            <line x1={69} x2={170} y1={73} y2={y + 4} stroke={C.fg} strokeWidth={1.2} markerEnd="url(#yf-1)" />
            {i < 3 && <circle cx={182} cy={y + 4} r={6} fill={C.green} fillOpacity={0.7} />}
          </g>
        ))}
        <Note x={196} y={128}>…millions</Note>
      </Art>
    ),
  },
  {
    title: "Every size, in pieces",
    caption: "Each version is cut into chunks a few seconds long, so the player can switch quality between any two of them.",
    art: (
      <Art label="A grid of chunks: rows for 1080p, 720p and 360p, columns for time">
        {(["1080p", "720p", "360p"] as const).map((name, r) => (
          <g key={name}>
            <text x={34} y={36 + r * 34} textAnchor="end" fontSize={9.5} fill={C.fg}>
              {name}
            </text>
            {[0, 1, 2, 3, 4].map((c) => {
              const on = (r === 2 && c === 0) || (r === 1 && c === 1) || (r === 0 && c > 1);
              return <rect key={c} x={42 + c * 38} y={22 + r * 34} width={34} height={22} rx={4} fill={on ? C.green : C.muted} fillOpacity={on ? 0.75 : 0.18} />;
            })}
          </g>
        ))}
        <Note x={136} y={132}>the player's path, chunk by chunk</Note>
      </Art>
    ),
  },
  {
    title: "Served from next door",
    caption: "Popular chunks sit in caches inside viewers' own internet providers. Only a miss goes all the way to Google's network.",
    art: (
      <Art label="A viewer gets video from a cache in their internet provider; only a miss goes on to Google">
        <Arrowhead id="yf-3" color={C.fg} />
        <Box x={8} y={56} w={54} title="Viewer" color={C.green} />
        <Box x={92} y={56} w={60} title="ISP cache" color={C.teal} />
        <Box x={182} y={56} w={52} title="Google" color={C.amber} />
        <line x1={91} x2={65} y1={73} y2={73} stroke={C.fg} strokeWidth={1.4} markerEnd="url(#yf-3)" />
        <line x1={153} x2={179} y1={73} y2={73} stroke={C.fg} strokeWidth={1.2} strokeDasharray="3 3" />
        <Note x={77} y={110}>most plays</Note>
        <Note x={166} y={110}>misses only</Note>
      </Art>
    ),
  },
];
