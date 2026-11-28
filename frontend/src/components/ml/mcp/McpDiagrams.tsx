// The diagrams on the MCP page: the integration count, the three roles, and
// the message sequence for one tool call.

import * as React from "react";

import { integrations, LANES, type Lane, MCP_STEPS } from "../../../lib/ml/mcp";
import { C } from "../colors";

// ---------------------------------------------------------------------------
// m apps × n tools, with and without a shared protocol.

export const IntegrationsDiagram: React.FC<{ apps: number; tools: number }> = ({ apps, tools }) => {
  const W = 300;
  const H = 190;
  const ay = (i: number) => 24 + (i + 0.5) * ((H - 40) / apps);
  const ty = (j: number) => 24 + (j + 0.5) * ((H - 40) / tools);
  const n = integrations(apps, tools);
  const Panel: React.FC<{ hub: boolean }> = ({ hub }) => (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={hub ? `${apps} apps and ${tools} tools through one protocol: ${n.with} connections` : `${apps} apps each wired to ${tools} tools: ${n.without} connections`}>
      <text x={40} y={14} textAnchor="middle" fontSize={10} fill={C.muted}>AI apps</text>
      <text x={260} y={14} textAnchor="middle" fontSize={10} fill={C.muted}>tools & data</text>
      {hub ? (
        <>
          {Array.from({ length: apps }, (_, i) => <line key={`a${i}`} x1={62} y1={ay(i)} x2={136} y2={H / 2 + 6} stroke={C.teal} strokeOpacity={0.75} />)}
          {Array.from({ length: tools }, (_, j) => <line key={`t${j}`} x1={164} y1={H / 2 + 6} x2={238} y2={ty(j)} stroke={C.teal} strokeOpacity={0.75} />)}
          <rect x={128} y={H / 2 - 10} width={44} height={32} rx={8} fill={C.teal} fillOpacity={0.25} stroke={C.teal} />
          <text x={150} y={H / 2 + 10} textAnchor="middle" fontSize={11} fontWeight={600} fill={C.fg}>MCP</text>
        </>
      ) : (
        Array.from({ length: apps }, (_, i) =>
          Array.from({ length: tools }, (_, j) => <line key={`${i}-${j}`} x1={62} y1={ay(i)} x2={238} y2={ty(j)} stroke={C.red} strokeOpacity={0.55} />),
        )
      )}
      {Array.from({ length: apps }, (_, i) => (
        <g key={`app${i}`}>
          <rect x={18} y={ay(i) - 9} width={44} height={18} rx={5} fill={C.card} stroke={C.violet} />
          <text x={40} y={ay(i) + 4} textAnchor="middle" fontSize={9} fill={C.fg}>app {i + 1}</text>
        </g>
      ))}
      {Array.from({ length: tools }, (_, j) => (
        <g key={`tool${j}`}>
          <rect x={238} y={ty(j) - 9} width={44} height={18} rx={5} fill={C.card} stroke={C.amber} />
          <text x={260} y={ty(j) + 4} textAnchor="middle" fontSize={9} fill={C.fg}>tool {j + 1}</text>
        </g>
      ))}
      <text x={150} y={H - 4} textAnchor="middle" fontSize={11} fill={hub ? C.teal : C.redText}>
        {hub ? `${apps} + ${tools} = ${n.with} connectors` : `${apps} × ${tools} = ${n.without} custom integrations`}
      </text>
    </svg>
  );
  return (
    <div className="mx-auto grid max-w-4xl gap-4 sm:grid-cols-2">
      <div className="space-y-1">
        <p className="text-xs font-semibold text-muted-foreground">Without a shared protocol</p>
        <Panel hub={false} />
      </div>
      <div className="space-y-1">
        <p className="text-xs font-semibold text-muted-foreground">With MCP</p>
        <Panel hub />
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Host, clients and servers.

export const RolesDiagram: React.FC = () => (
  <svg viewBox="0 0 560 230" className="block h-auto w-full" role="img" aria-label="A host application containing a model and two MCP clients. One client talks to a local server over stdio, the other to a remote server over Streamable HTTP.">
    <defs>
      <marker id="mcp-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill={C.muted} />
      </marker>
    </defs>
    <rect x={10} y={14} width={250} height={204} rx={14} fill={C.violet} fillOpacity={0.07} stroke={C.violet} />
    <text x={24} y={36} fontSize={12} fontWeight={600} fill={C.fg}>Host</text>
    <text x={24} y={52} fontSize={10} fill={C.muted}>the AI app: a chat app, an IDE, an agent</text>
    <rect x={28} y={70} width={92} height={56} rx={9} fill={C.card} stroke={C.violet} />
    <text x={74} y={95} textAnchor="middle" fontSize={11} fill={C.fg}>model</text>
    <text x={74} y={111} textAnchor="middle" fontSize={9} fill={C.muted}>decides, writes</text>
    {[0, 1].map((i) => (
      <g key={i}>
        <rect x={146} y={70 + i * 78} width={96} height={44} rx={9} fill={C.sky} fillOpacity={0.15} stroke={C.sky} />
        <text x={194} y={89 + i * 78} textAnchor="middle" fontSize={11} fill={C.fg}>MCP client {i + 1}</text>
        <text x={194} y={104 + i * 78} textAnchor="middle" fontSize={9} fill={C.muted}>one per server</text>
        <line x1={120} y1={98} x2={144} y2={92 + i * 78} stroke={C.muted} strokeOpacity={0.6} />
      </g>
    ))}
    <rect x={360} y={60} width={186} height={56} rx={10} fill={C.amber} fillOpacity={0.14} stroke={C.amber} />
    <text x={453} y={83} textAnchor="middle" fontSize={11} fill={C.fg}>MCP server A (local)</text>
    <text x={453} y={100} textAnchor="middle" fontSize={9} fill={C.muted}>files on your machine</text>
    <rect x={360} y={142} width={186} height={56} rx={10} fill={C.amber} fillOpacity={0.14} stroke={C.amber} />
    <text x={453} y={165} textAnchor="middle" fontSize={11} fill={C.fg}>MCP server B (remote)</text>
    <text x={453} y={182} textAnchor="middle" fontSize={9} fill={C.muted}>a company's API, over the internet</text>
    <line x1={242} y1={92} x2={358} y2={88} stroke={C.muted} markerStart="url(#mcp-r)" markerEnd="url(#mcp-r)" />
    <text x={300} y={82} textAnchor="middle" fontSize={9.5} fill={C.teal}>stdio</text>
    <line x1={242} y1={170} x2={358} y2={170} stroke={C.muted} markerStart="url(#mcp-r)" markerEnd="url(#mcp-r)" />
    <text x={300} y={163} textAnchor="middle" fontSize={9.5} fill={C.teal}>Streamable HTTP</text>
  </svg>
);

// ---------------------------------------------------------------------------
// The sequence of one tool call. Earlier steps stay, faded, so the whole
// conversation builds up as you step.

export const SequenceDiagram: React.FC<{ upTo: number }> = ({ upTo }) => {
  const W = 560;
  const laneX = (l: Lane) => 70 + LANES.findIndex((x) => x.id === l) * 140;
  const rowH = 30;
  const rows = MCP_STEPS.flatMap((s, si) => s.messages.map((m) => ({ ...m, step: si })));
  const H = 64 + rows.length * rowH + 10;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Messages between you, the host, the MCP client and the MCP server for one tool call">
      <defs>
        {[C.teal, C.muted].map((c, i) => (
          <marker key={i} id={`seq-${i}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={c} />
          </marker>
        ))}
      </defs>
      {LANES.map((l) => (
        <g key={l.id}>
          <rect x={laneX(l.id) - 58} y={6} width={116} height={40} rx={9} fill={C.card} stroke={l.id === "client" || l.id === "server" ? C.teal : C.grid} />
          <text x={laneX(l.id)} y={24} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={C.fg}>{l.label}</text>
          <text x={laneX(l.id)} y={38} textAnchor="middle" fontSize={9} fill={C.muted}>{l.sub}</text>
          <line x1={laneX(l.id)} x2={laneX(l.id)} y1={46} y2={H - 6} stroke={C.grid} strokeDasharray="3 4" />
        </g>
      ))}
      {rows.map((m, i) => {
        const y = 66 + i * rowH;
        const shown = m.step <= upTo;
        const current = m.step === upTo;
        const color = m.mcp ? C.teal : C.muted;
        const x1 = laneX(m.from);
        const x2 = laneX(m.to);
        const self = m.from === m.to;
        return (
          <g key={i} opacity={!shown ? 0.08 : current ? 1 : 0.4}>
            {self ? (
              <path d={`M${x1},${y - 6} h34 v12 h-30`} fill="none" stroke={color} strokeWidth={current ? 2 : 1.3} markerEnd={`url(#seq-${m.mcp ? 0 : 1})`} />
            ) : (
              <line x1={x1} x2={x2 + (x2 > x1 ? -4 : 4)} y1={y} y2={y} stroke={color} strokeWidth={current ? 2 : 1.3} strokeDasharray={m.mcp ? undefined : "5 3"} markerEnd={`url(#seq-${m.mcp ? 0 : 1})`} />
            )}
            <text x={self ? x1 + 40 : (x1 + x2) / 2} y={y - 5} textAnchor={self ? "start" : "middle"} fontSize={10} fontFamily={m.mcp ? "ui-monospace, monospace" : undefined} fill={current ? C.fg : C.muted}>
              {m.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
