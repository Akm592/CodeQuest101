// The layer drawn as a column of boxes, bottom to top like the paper's figure,
// with the box for the current step lit. It's the page's "you are here" map.

import * as React from "react";

import type { LayerPhase } from "../../../lib/ml/transformer";
import { C } from "../colors";

interface Box {
  id: string;
  label: string;
  sub?: string;
  phases: LayerPhase[];
  tone: string;
}

const BOXES: Box[] = [
  { id: "tokens", label: "Input tokens", phases: ["tokens"], tone: C.muted },
  { id: "embed", label: "Embedding × √d_model", phases: ["embed"], tone: C.sky },
  { id: "pos", label: "+ Positional encoding", phases: ["position"], tone: C.sky },
  { id: "attn", label: "Multi-head attention", sub: "Q K V → scores → softmax → mix → W_O", phases: ["qkv", "scores", "softmax", "mix", "concat"], tone: C.violet },
  { id: "an1", label: "Add & Norm", phases: ["addnorm1"], tone: C.amber },
  { id: "ffn", label: "Feed-forward", phases: ["ffn"], tone: C.teal },
  { id: "an2", label: "Add & Norm", phases: ["addnorm2"], tone: C.amber },
];

const SUBSTEPS: { phase: LayerPhase; label: string }[] = [
  { phase: "qkv", label: "Q K V" },
  { phase: "scores", label: "scores" },
  { phase: "softmax", label: "softmax" },
  { phase: "mix", label: "mix" },
  { phase: "concat", label: "W_O" },
];

export const LayerMap: React.FC<{ phase: LayerPhase | null; causal: boolean }> = ({ phase, causal }) => {
  const W = 230;
  const boxH = 34;
  const gap = 16;
  const tall = 58;
  const heights = BOXES.map((b) => (b.id === "attn" ? tall : boxH));
  const total = heights.reduce((s, h) => s + h + gap, 0) + 26;
  // Bottom to top, as in the paper's figure.
  let y = total - 6;
  const placed = BOXES.map((b, i) => {
    y -= heights[i];
    const at = { ...b, y, h: heights[i] };
    y -= gap;
    return at;
  });
  const find = (id: string) => placed.find((p) => p.id === id)!;
  const attn = find("attn");
  const an1 = find("an1");
  const an2 = find("an2");
  const pos = find("pos");

  return (
    <svg viewBox={`0 0 ${W} ${total}`} className="block h-auto w-full max-w-[16rem]" role="img" aria-label="One Transformer layer, bottom to top, with the current step highlighted">
      <defs>
        <marker id="lm-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={C.muted} />
        </marker>
      </defs>
      {placed.slice(0, -1).map((b, i) => (
        <line key={b.id} x1={110} x2={110} y1={b.y} y2={placed[i + 1].y + placed[i + 1].h + 2} stroke={C.muted} markerEnd="url(#lm-arrow)" />
      ))}
      {/* Residual shortcuts around each sub-layer */}
      <path d={`M110,${pos.y - 6} H210 V${an1.y + an1.h / 2} H${190}`} fill="none" stroke={C.amber} strokeDasharray="4 3" markerEnd="url(#lm-arrow)" opacity={0.8} />
      <path d={`M110,${an1.y - 6} H210 V${an2.y + an2.h / 2} H${190}`} fill="none" stroke={C.amber} strokeDasharray="4 3" markerEnd="url(#lm-arrow)" opacity={0.8} />
      <text x={214} y={(pos.y + an1.y) / 2 + 20} fontSize={9} fill={C.amber} transform={`rotate(-90 214 ${(pos.y + an1.y) / 2 + 20})`} textAnchor="middle">
        residual
      </text>
      {placed.map((b) => {
        const lit = phase !== null && b.phases.includes(phase);
        return (
          <g key={b.id}>
            <rect x={30} y={b.y} width={160} height={b.h} rx={9} fill={b.tone} fillOpacity={lit ? 0.32 : 0.08} stroke={b.tone} strokeWidth={lit ? 2.2 : 1} />
            <text x={110} y={b.y + (b.id === "attn" ? 18 : b.h / 2 + 4)} textAnchor="middle" fontSize={11.5} fontWeight={lit ? 600 : 400} fill={C.fg}>
              {b.label}
              {b.id === "attn" && causal ? " (masked)" : ""}
            </text>
          </g>
        );
      })}
      {/* Attention's own sub-steps, as pills inside its box */}
      {SUBSTEPS.map((s, i) => {
        const x = 36 + i * 30.5;
        const lit = phase === s.phase;
        return (
          <g key={s.phase}>
            <rect x={x} y={attn.y + 30} width={28} height={18} rx={5} fill={lit ? C.violet : "transparent"} fillOpacity={lit ? 0.55 : 0} stroke={C.violet} strokeOpacity={0.6} />
            <text x={x + 14} y={attn.y + 42} textAnchor="middle" fontSize={7.5} fill={C.fg}>
              {s.label}
            </text>
          </g>
        );
      })}
      <line x1={110} x2={110} y1={an2.y} y2={an2.y - 10} stroke={C.muted} markerEnd="url(#lm-arrow)" />
    </svg>
  );
};
