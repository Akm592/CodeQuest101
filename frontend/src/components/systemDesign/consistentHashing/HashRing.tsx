// The hash ring: each server's arcs in its colour, its spots (virtual nodes)
// as dots on the ring, keys as dots just inside it in their owner's colour.
// A selected key shows its walk clockwise to its server and where its copies go.

import * as React from "react";

import { angleOf, type Ring, RING_SIZE } from "../../../lib/sysdesign/consistentHashing";
import { C } from "../../ml/colors";
import { nodeColor } from "./nodeColor";

const SIZE = 300;
const CX = SIZE / 2;
const R = 112;
const KEY_R = R - 20;

const pt = (pos: number, r: number) => {
  const a = angleOf(pos);
  return [CX + r * Math.sin(a), CX - r * Math.cos(a)] as const;
};

/** Clockwise arc from `from` to `to` (ring positions) at radius r. */
function arcPath(from: number, to: number, r: number) {
  let span = to - from;
  if (span <= 0) span += RING_SIZE;
  if (span >= RING_SIZE - 1) {
    const [x, y] = pt(from, r);
    const [x2, y2] = pt(from + RING_SIZE / 2, r);
    return `M${x},${y} A${r},${r} 0 1 1 ${x2},${y2} A${r},${r} 0 1 1 ${x},${y}`;
  }
  const [x1, y1] = pt(from, r);
  const [x2, y2] = pt(from + span, r);
  return `M${x1.toFixed(2)},${y1.toFixed(2)} A${r},${r} 0 ${span > RING_SIZE / 2 ? 1 : 0} 1 ${x2.toFixed(2)},${y2.toFixed(2)}`;
}

export interface RingKey {
  key: string;
  h: number;
  owner: string;
}

export const HashRing: React.FC<{
  ring: Ring;
  keys: readonly RingKey[];
  label: string;
  moved?: ReadonlySet<string>;
  selected?: string | null;
  onSelect?: (key: string) => void;
  /** How many copies to show for the selected key. */
  copies?: number;
  /** A server to draw with a halo (the one that just joined). */
  highlight?: string | null;
  /** A key to ring (the one being checked in the walkthrough). */
  current?: string | null;
  centre?: React.ReactNode;
}> = ({ ring, keys, label, moved, selected, onSelect, copies = 1, highlight, current, centre }) => {
  const t = ring.tokens;
  const labelTokens = ring.vnodes <= 3;
  const sel = keys.find((k) => k.key === selected);
  // The walk from the selected key: the first spot of each new server is a copy.
  const copySpots: { pos: number; node: string; n: number }[] = [];
  if (sel) {
    const start = ring.tokenIndex(sel.h);
    for (let i = 0; i < t.length && copySpots.length < Math.min(copies, ring.nodes.length); i++) {
      const tok = t[(start + i) % t.length];
      if (!copySpots.some((c) => c.node === tok.node)) copySpots.push({ pos: tok.pos, node: tok.node, n: copySpots.length + 1 });
    }
  }

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="mx-auto block h-auto w-full max-w-[26rem]" role="img" aria-label={label}>
      <defs>
        <marker id="hr-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={C.fg} />
        </marker>
      </defs>
      <circle cx={CX} cy={CX} r={R} fill="none" stroke={C.grid} strokeWidth={8} />
      {/* Each spot owns the arc that ends at it. */}
      {t.map((tok, i) => (
        <path key={`a${i}`} d={arcPath(i ? t[i - 1].pos : t[t.length - 1].pos, tok.pos, R)} fill="none" stroke={nodeColor(tok.node)} strokeOpacity={0.55} strokeWidth={8} />
      ))}
      <text x={CX} y={CX - R - 12} textAnchor="middle" fontSize={9} fill={C.muted}>
        0 / 2³²
      </text>
      <line x1={CX} y1={CX - R - 6} x2={CX} y2={CX - R + 6} stroke={C.muted} strokeWidth={1} />

      {sel && (
        <path d={arcPath(sel.h, copySpots.length ? copySpots[0].pos : sel.h, KEY_R + 8)} fill="none" stroke={C.fg} strokeWidth={1.4} strokeDasharray="3 2" markerEnd="url(#hr-arrow)" />
      )}

      {keys.map((k) => {
        const [x, y] = pt(k.h, KEY_R);
        const isSel = k.key === selected;
        const isCur = k.key === current;
        const wasMoved = moved?.has(k.key);
        return (
          <g
            key={k.key}
            role={onSelect ? "button" : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-label={onSelect ? `Key ${k.key}, on server ${k.owner}` : undefined}
            aria-pressed={onSelect ? isSel : undefined}
            onClick={onSelect ? () => onSelect(k.key) : undefined}
            onKeyDown={onSelect ? (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(k.key)) : undefined}
            className={onSelect ? "cursor-pointer outline-none [&:focus-visible>circle:last-child]:stroke-[3]" : undefined}
          >
            {onSelect && <circle cx={x} cy={y} r={9} fill="transparent" />}
            {(wasMoved || isCur) && <circle cx={x} cy={y} r={7.5} fill="none" stroke={isCur ? C.fg : C.green} strokeWidth={2} />}
            <circle cx={x} cy={y} r={isSel ? 5.5 : 4} fill={nodeColor(k.owner)} stroke={isSel ? C.fg : "hsl(var(--background))"} strokeWidth={isSel ? 2 : 1} />
          </g>
        );
      })}

      {t.map((tok, i) => {
        const [x, y] = pt(tok.pos, R);
        const [lx, ly] = pt(tok.pos, R + 17);
        const halo = tok.node === highlight;
        return (
          <g key={`t${i}`}>
            {halo && <circle cx={x} cy={y} r={11} fill={nodeColor(tok.node)} fillOpacity={0.25} />}
            <circle cx={x} cy={y} r={labelTokens ? 6 : 3.5} fill={nodeColor(tok.node)} stroke="hsl(var(--background))" strokeWidth={1.5} />
            {labelTokens && (
              <text x={lx} y={ly + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={C.fg}>
                {ring.vnodes === 1 ? tok.node : `${tok.node}${tok.v + 1}`}
              </text>
            )}
          </g>
        );
      })}

      {copySpots.map((c) => {
        const [x, y] = pt(c.pos, R);
        return (
          <g key={c.node}>
            <circle cx={x} cy={y} r={9} fill="none" stroke={C.fg} strokeWidth={2} />
            {copies > 1 && (
              <g>
                <circle cx={x + 10} cy={y - 10} r={7} fill={C.fg} />
                <text x={x + 10} y={y - 6.5} textAnchor="middle" fontSize={9} fontWeight={700} fill="hsl(var(--background))">
                  {c.n}
                </text>
              </g>
            )}
          </g>
        );
      })}

      <foreignObject x={CX - 62} y={CX - 34} width={124} height={68}>
        <div className="grid h-full place-items-center text-center text-[11px] leading-snug text-muted-foreground">{centre}</div>
      </foreignObject>
    </svg>
  );
};
