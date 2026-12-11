// Users → load balancer → servers, for one half-second frame: how much
// traffic each server gets (arrow thickness), how busy its workers are, how
// many requests wait, and whether it is slow or down. Wide screens get a
// left-to-right layout; phones get the servers in a grid below.

import * as React from "react";

import { WORKERS, type LbFrame } from "../../../lib/sysdesign/loadBalancing";
import { C } from "../../ml/colors";
import { Arrowhead } from "../../ml/shared";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SERVER_H = 54;

function layout(servers: number, wide: boolean) {
  if (wide) {
    const gap = 10;
    const H = Math.max(170, servers * (SERVER_H + gap) + 10);
    const mid = H / 2;
    const top = (H - (servers * (SERVER_H + gap) - gap)) / 2;
    return {
      view: [640, H] as const,
      users: { x: 8, y: mid - 32, w: 110, h: 64 },
      lb: { x: 186, y: mid - 36, w: 130, h: 72 },
      servers: Array.from({ length: servers }, (_, i): Rect => ({ x: 424, y: top + i * (SERVER_H + gap), w: 208, h: SERVER_H })),
      wide,
    };
  }
  // Phones: one column of servers fed by a bus down the left, so no arrow crosses a box.
  const top = 168;
  const H = 46;
  const W = 340;
  return {
    view: [W, top + servers * (H + 8)] as const,
    users: { x: W / 2 - 60, y: 6, w: 120, h: 48 },
    lb: { x: W / 2 - 70, y: 84, w: 140, h: 52 },
    servers: Array.from({ length: servers }, (_, i): Rect => ({ x: 44, y: top + i * (H + 8), w: W - 50, h: H })),
    wide,
  };
}

export const LbDiagram: React.FC<{ frame: LbFrame | null; servers: number; rate: number; policyLabel: string; slow: boolean }> = (props) => (
  <>
    <div className="hidden sm:block">
      <Diagram {...props} wide />
    </div>
    <div className="mx-auto max-w-[24rem] sm:hidden">
      <Diagram {...props} wide={false} />
    </div>
  </>
);

const Diagram: React.FC<{ frame: LbFrame | null; servers: number; rate: number; policyLabel: string; slow: boolean; wide: boolean }> = ({ frame, servers, rate, policyLabel, slow, wide }) => {
  const L = layout(servers, wide);
  const id = wide ? "w" : "t";
  const { users: U, lb: B } = L;
  const BUS_X = 20;
  const maxRps = Math.max(1, ...(frame?.servers.map((s) => s.rps) ?? [1]));
  return (
    <svg viewBox={`0 0 ${L.view[0]} ${L.view[1]}`} className="block h-auto w-full" role="img" aria-label={`Users send ${rate} requests a second to a load balancer, which spreads them over ${servers} servers`}>
      <Arrowhead id={`lb-fg-${id}`} color={C.fg} />
      <Arrowhead id={`lb-teal-${id}`} color={C.teal} />
      <Arrowhead id={`lb-red-${id}`} color={C.red} />

      <rect x={U.x} y={U.y} width={U.w} height={U.h} rx={12} fill={C.sky} fillOpacity={0.12} stroke={C.sky} strokeWidth={1.5} />
      <text x={U.x + U.w / 2} y={U.y + U.h / 2 - 3} textAnchor="middle" fontSize={14} fontWeight={600} fill={C.fg}>
        Users
      </text>
      <text x={U.x + U.w / 2} y={U.y + U.h / 2 + 14} textAnchor="middle" fontSize={12} fill={C.muted}>
        {rate} req/s
      </text>

      {wide ? (
        <line x1={U.x + U.w + 2} y1={U.y + U.h / 2} x2={B.x - 4} y2={B.y + B.h / 2} stroke={C.fg} strokeWidth={1.4} markerEnd={`url(#lb-fg-${id})`} />
      ) : (
        <line x1={U.x + U.w / 2} y1={U.y + U.h + 2} x2={B.x + B.w / 2} y2={B.y - 4} stroke={C.fg} strokeWidth={1.4} markerEnd={`url(#lb-fg-${id})`} />
      )}

      <rect x={B.x} y={B.y} width={B.w} height={B.h} rx={12} fill={C.teal} fillOpacity={0.12} stroke={C.teal} strokeWidth={1.5} />
      <text x={B.x + B.w / 2} y={B.y + B.h / 2 - 4} textAnchor="middle" fontSize={13} fontWeight={600} fill={C.fg}>
        Load balancer
      </text>
      <text x={B.x + B.w / 2} y={B.y + B.h / 2 + 14} textAnchor="middle" fontSize={11} fill={C.muted}>
        {policyLabel}
      </text>

      {L.servers.map((S, i) => {
        const s = frame?.servers[i];
        const isSlow = slow && i === 0;
        const down = s?.down ?? false;
        const queue = s?.queue ?? 0;
        const hot = queue > 10;
        const color = down ? C.muted : hot ? C.red : C.violet;
        const share = s ? s.rps / maxRps : 0.5;
        const from = { x: B.x + B.w + 2, y: B.y + B.h / 2 };
        const to = { x: S.x - 4, y: S.y + S.h / 2 };
        const mx = (from.x + to.x) / 2;
        const dots = Math.min(Math.round(queue), wide ? 10 : 8);
        const workersX = S.x + S.w - WORKERS * 18 - 6;
        return (
          <g key={i}>
            <path
              d={
                wide
                  ? `M${from.x},${from.y} C${mx},${from.y} ${mx},${to.y} ${to.x},${to.y}`
                  : `M${B.x + B.w / 2},${B.y + B.h} L${B.x + B.w / 2},${B.y + B.h + 14} L${BUS_X},${B.y + B.h + 14} L${BUS_X},${S.y + S.h / 2} L${S.x - 4},${S.y + S.h / 2}`
              }
              fill="none"
              stroke={down ? C.red : C.teal}
              strokeOpacity={s ? 0.35 + 0.65 * share : 0.4}
              strokeWidth={s ? 0.8 + 3.2 * share : 1.2}
              strokeDasharray={down ? "4 3" : undefined}
              strokeLinejoin="round"
              markerEnd={`url(#lb-${down ? "red" : "teal"}-${id})`}
            />
            <rect x={S.x} y={S.y} width={S.w} height={S.h} rx={10} fill={color} fillOpacity={down ? 0.05 : 0.1} stroke={color} strokeWidth={1.4} strokeDasharray={down ? "5 4" : undefined} />
            <text x={S.x + 10} y={S.y + 18} fontSize={12} fontWeight={600} fill={C.fg}>
              Server {i + 1}
              {isSlow && (
                <tspan fill={C.amber} fontWeight={500} fontSize={10}>
                  {" "}
                  slow ×4
                </tspan>
              )}
            </text>
            {down ? (
              <text x={S.x + 10} y={S.y + S.h - 8} fontSize={11} fill={C.redText}>
                down
              </text>
            ) : (
              <>
                {Array.from({ length: WORKERS }, (_, w) => (
                  <rect key={w} x={workersX + w * 18} y={S.y + 7} width={14} height={14} rx={3} fill={s && w < Math.round(s.busy) ? C.violet : "none"} fillOpacity={0.75} stroke={C.violet} />
                ))}
                {Array.from({ length: dots }, (_, d) => (
                  <circle key={d} cx={S.x + 13 + d * 8} cy={S.y + S.h - 12} r={2.8} fill={hot ? C.red : C.amber} />
                ))}
                <text x={S.x + S.w - 8} y={S.y + S.h - 8} textAnchor="end" fontSize={10.5} fill={hot ? C.redText : C.muted}>
                  {s ? `${Math.round(s.rps)}/s${queue >= 1 ? ` · ${Math.round(queue)} waiting` : ""}` : "~100/s max"}
                </text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
};
