// Illustrations for the Load Balancing page.

import type { FC } from "react";

import { PER_SERVER } from "../../../lib/sysdesign/loadBalancing";
import { C } from "../../ml/colors";
import { Arrowhead, Art, type ConceptFigure } from "../../ml/shared";

const Box: FC<{ x: number; y: number; w: number; h: number; title: string; color: string; dashed?: boolean }> = ({ x, y, w, h, title, color, dashed }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={7} fill={color} fillOpacity={0.14} stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? "4 3" : undefined} />
    <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={C.fg}>
      {title}
    </text>
  </g>
);

const Dots: FC<{ x: number; y: number; n: number; color: string }> = ({ x, y, n, color }) => (
  <g>
    {Array.from({ length: n }, (_, i) => (
      <circle key={i} cx={x + i * 7} cy={y} r={2.6} fill={color} />
    ))}
  </g>
);

export const loadBalancingFigures: ConceptFigure[] = [
  {
    title: "One server runs out",
    caption: `A server handles about ${PER_SERVER} requests a second here. Send it more and a queue builds that never drains. Put a load balancer in front of several copies and they share the work.`,
    art: (
      <Art label="Top: users send to one server with a long queue. Bottom: users send to a load balancer that spreads requests over three servers">
        <Arrowhead id="lf-fg" color={C.fg} />
        <Arrowhead id="lf-teal" color={C.teal} />
        <Box x={8} y={14} w={44} h={30} title="Users" color={C.sky} />
        <line x1={54} y1={29} x2={146} y2={29} stroke={C.fg} strokeWidth={1.2} markerEnd="url(#lf-fg)" />
        <Dots x={70} y={22} n={10} color={C.red} />
        <Box x={150} y={14} w={60} h={30} title="Server" color={C.red} />
        <line x1={8} y1={62} x2={232} y2={62} stroke={C.grid} strokeDasharray="3 3" />
        <Box x={8} y={92} w={44} h={30} title="Users" color={C.sky} />
        <line x1={54} y1={107} x2={78} y2={107} stroke={C.fg} strokeWidth={1.2} markerEnd="url(#lf-fg)" />
        <Box x={82} y={92} w={40} h={30} title="LB" color={C.teal} />
        {[74, 107, 140].map((y) => (
          <g key={y}>
            <path d={`M124,107 C140,107 140,${y} 156,${y}`} fill="none" stroke={C.teal} strokeWidth={1.3} markerEnd="url(#lf-teal)" />
            <Box x={160} y={y - 11} w={56} h={22} title="Server" color={C.violet} />
          </g>
        ))}
      </Art>
    ),
  },
  {
    title: "Taking turns ignores who is busy",
    caption: "Round robin gives Server A its turn even while A is stuck on a slow request, so the next request waits behind it while B and C sit idle. Least busy would have sent it to B or C.",
    art: (
      <Art label="Server A has a long request and one waiting; servers B and C are idle">
        <Arrowhead id="lf2-amber" color={C.amber} />
        <Box x={8} y={58} w={40} h={30} title="LB" color={C.teal} />
        {[
          ["A", 22, true],
          ["B", 66, false],
          ["C", 110, false],
        ].map(([name, y, busy]) => (
          <g key={name as string}>
            <path d={`M50,73 C70,73 70,${(y as number) + 13} 92,${(y as number) + 13}`} fill="none" stroke={busy ? C.amber : C.grid} strokeWidth={busy ? 1.6 : 1} markerEnd={busy ? "url(#lf2-amber)" : undefined} />
            <Box x={96} y={y as number} w={34} h={26} title={name as string} color={busy ? C.red : C.violet} />
            {busy ? (
              <>
                <rect x={136} y={(y as number) + 7} width={70} height={12} rx={3} fill={C.violet} fillOpacity={0.7} />
                <text x={171} y={(y as number) + 16} textAnchor="middle" fontSize={8} fill="#fff">
                  slow request
                </text>
                <rect x={210} y={(y as number) + 7} width={14} height={12} rx={3} fill={C.amber} />
                <text x={176} y={(y as number) + 36} textAnchor="middle" fontSize={8.5} fill={C.amber}>
                  next one waits
                </text>
              </>
            ) : (
              <text x={138} y={(y as number) + 17} fontSize={9} fill={C.muted}>
                idle
              </text>
            )}
          </g>
        ))}
      </Art>
    ),
  },
  {
    title: "Health checks find dead servers, eventually",
    caption: "The balancer pings each server every few seconds and stops sending to one that doesn't answer. Until the check notices, the requests it sends there fail.",
    art: (
      <Art label="A load balancer pings three servers; the middle one is down and marked with a cross">
        <Box x={10} y={58} w={44} h={32} title="LB" color={C.teal} />
        {[24, 64, 104].map((y, i) => {
          const down = i === 1;
          return (
            <g key={y}>
              <line x1={56} y1={74} x2={150} y2={y + 12} stroke={down ? C.red : C.teal} strokeWidth={1.2} strokeDasharray="3 3" />
              <text x={100} y={(74 + y + 12) / 2 - 4} textAnchor="middle" fontSize={8.5} fill={down ? C.redText : C.muted}>
                {down ? "no answer" : "ok?  ok"}
              </text>
              <Box x={154} y={y} w={62} h={24} title={down ? "Server ✕" : "Server"} color={down ? C.red : C.violet} dashed={down} />
            </g>
          );
        })}
        <text x={120} y={145} textAnchor="middle" fontSize={9} fill={C.muted}>
          removed after a few missed checks
        </text>
      </Art>
    ),
  },
];
