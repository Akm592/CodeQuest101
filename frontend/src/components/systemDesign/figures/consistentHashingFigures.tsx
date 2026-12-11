// Illustrations for the Consistent Hashing page.

import type { FC } from "react";

import { C, CLUSTER } from "../../ml/colors";
import { Arrowhead, Art, type ConceptFigure } from "../../ml/shared";

const HASHES = [11, 5, 23, 8, 16, 30, 2, 19];
const SERVER = ["A", "B", "C", "D"];

/** A point on a small ring, angle as a fraction of a turn from the top. */
const on = (cx: number, cy: number, r: number, f: number) => [cx + r * Math.sin(f * 2 * Math.PI), cy - r * Math.cos(f * 2 * Math.PI)] as const;

const Arc: FC<{ cx: number; cy: number; r: number; from: number; to: number; color: string }> = ({ cx, cy, r, from, to, color }) => {
  const [x1, y1] = on(cx, cy, r, from);
  const [x2, y2] = on(cx, cy, r, to);
  const span = (to - from + 1) % 1;
  return <path d={`M${x1},${y1} A${r},${r} 0 ${span > 0.5 ? 1 : 0} 1 ${x2},${y2}`} fill="none" stroke={color} strokeWidth={6} strokeOpacity={0.6} />;
};

/** A ring with servers at the given spots (fractions of a turn), each owning the arc that ends at it. */
const MiniRing: FC<{ cx: number; cy: number; r: number; spots: [number, number][] }> = ({ cx, cy, r, spots }) => {
  const s = [...spots].sort((a, b) => a[0] - b[0]);
  return (
    <g>
      {s.map(([f, n], i) => (
        <Arc key={i} cx={cx} cy={cy} r={r} from={i ? s[i - 1][0] : s[s.length - 1][0]} to={f} color={CLUSTER[n]} />
      ))}
      {s.map(([f, n], i) => {
        const [x, y] = on(cx, cy, r, f);
        return <circle key={i} cx={x} cy={y} r={3.6} fill={CLUSTER[n]} stroke="hsl(var(--background))" strokeWidth={1} />;
      })}
    </g>
  );
};

export const consistentHashingFigures: ConceptFigure[] = [
  {
    title: "hash mod N reshuffles everything",
    caption: "Eight keys on 3 servers, then a 4th joins. With server = hash mod N, 7 of the 8 keys land on a different server: a cache misses on almost everything, a database has to move almost all its data.",
    art: (
      <Art label="Eight keys assigned by hash mod 3 and hash mod 4; seven of them change server">
        <text x={8} y={22} fontSize={9} fill={C.muted}>
          hash
        </text>
        <text x={8} y={52} fontSize={9} fill={C.muted}>
          mod 3
        </text>
        <text x={8} y={92} fontSize={9} fill={C.muted}>
          mod 4
        </text>
        {HASHES.map((h, i) => {
          const x = 46 + i * 24;
          const a = h % 3;
          const b = h % 4;
          return (
            <g key={i}>
              <text x={x + 10} y={22} textAnchor="middle" fontSize={10} fontFamily="monospace" fill={C.fg}>
                {h}
              </text>
              <rect x={x} y={36} width={20} height={22} rx={4} fill={CLUSTER[a]} fillOpacity={0.3} stroke={CLUSTER[a]} />
              <text x={x + 10} y={51} textAnchor="middle" fontSize={10} fontWeight={700} fill={C.fg}>
                {SERVER[a]}
              </text>
              <rect x={x} y={76} width={20} height={22} rx={4} fill={CLUSTER[b]} fillOpacity={0.3} stroke={a !== b ? C.red : CLUSTER[b]} strokeWidth={a !== b ? 2 : 1} />
              <text x={x + 10} y={91} textAnchor="middle" fontSize={10} fontWeight={700} fill={C.fg}>
                {SERVER[b]}
              </text>
            </g>
          );
        })}
        <text x={120} y={124} textAnchor="middle" fontSize={9.5} fill={C.redText}>
          red outline: the key moved (7 of 8)
        </text>
      </Art>
    ),
  },
  {
    title: "The ring: first server clockwise",
    caption: "Hash servers and keys onto the same circle. A key belongs to the first server clockwise from it. A new server only takes the keys just before it; every other key stays put.",
    art: (
      <Art label="A ring with three servers; a key's arrow runs clockwise to the next server; a new server takes only the arc before it">
        <Arrowhead id="chf-fg" color={C.fg} />
        <MiniRing cx={120} cy={75} r={52} spots={[[0.08, 0], [0.42, 1], [0.72, 2]]} />
        {(() => {
          const [kx, ky] = on(120, 75, 40, 0.3);
          const [nx, ny] = on(120, 75, 52, 0.58);
          return (
            <g>
              <circle cx={kx} cy={ky} r={3.5} fill={CLUSTER[1]} stroke={C.fg} strokeWidth={1.2} />
              <path d={`M${on(120, 75, 40, 0.31).join(",")} A40,40 0 0 1 ${on(120, 75, 40, 0.41).join(",")}`} fill="none" stroke={C.fg} strokeWidth={1.2} markerEnd="url(#chf-fg)" />
              <text x={kx - 26} y={ky + 2} fontSize={9} fill={C.fg}>
                key
              </text>
              <circle cx={nx} cy={ny} r={5} fill="none" stroke={CLUSTER[3]} strokeWidth={2} strokeDasharray="2 2" />
              <text x={nx - 6} y={ny + 18} fontSize={9} fill={C.fg}>
                new server
              </text>
            </g>
          );
        })()}
        {[
          [0.08, "A"],
          [0.42, "B"],
          [0.72, "C"],
        ].map(([f, n]) => {
          const [x, y] = on(120, 75, 66, f as number);
          return (
            <text key={n as string} x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={C.fg}>
              {n}
            </text>
          );
        })}
      </Art>
    ),
  },
  {
    title: "Virtual nodes even it out",
    caption: "With one spot each, arcs are uneven: here A owns half the ring. Put each server at many spots and its share is the sum of many small arcs, which comes out close to fair.",
    art: (
      <Art label="Left: three servers at one spot each with very uneven arcs. Right: the same servers at four spots each, evenly mixed">
        <MiniRing cx={62} cy={68} r={42} spots={[[0.05, 0], [0.15, 1], [0.55, 2]]} />
        <MiniRing
          cx={178}
          cy={68}
          r={42}
          spots={[
            [0.02, 0], [0.09, 1], [0.17, 2], [0.26, 1], [0.33, 0], [0.41, 2],
            [0.5, 0], [0.58, 2], [0.66, 1], [0.75, 0], [0.84, 2], [0.92, 1],
          ]}
        />
        <text x={62} y={130} textAnchor="middle" fontSize={9.5} fill={C.muted}>
          1 spot each
        </text>
        <text x={178} y={130} textAnchor="middle" fontSize={9.5} fill={C.muted}>
          4 spots each
        </text>
        <text x={62} y={142} textAnchor="middle" fontSize={8.5} fill={C.muted}>
          A owns half
        </text>
        <text x={178} y={142} textAnchor="middle" fontSize={8.5} fill={C.muted}>
          about a third each
        </text>
      </Art>
    ),
  },
];
