// The whole encoder–decoder model as a clickable diagram. Each part explains
// itself when selected. Drawn for this page; the layout follows the paper's
// description (§3.1), encoder on the left, decoder on the right.

import * as React from "react";

import { cn } from "../../../lib/utils";
import { C } from "../colors";

type PartId = "src" | "encSelf" | "encFfn" | "tgt" | "decSelf" | "cross" | "decFfn" | "out";

const PARTS: Record<PartId, { title: string; body: string }> = {
  src: {
    title: "Source embedding + positions",
    body: "The sentence to translate (for example, English) is tokenized, embedded, scaled by √d_model and given its positional encoding. Everything happens to all its tokens at once.",
  },
  encSelf: {
    title: "Encoder self-attention",
    body: "Every source word can look at every other source word, in both directions. No mask: the whole input is known in advance.",
  },
  encFfn: {
    title: "Encoder feed-forward",
    body: "The same two-layer network on every word separately. The paper stacks 6 encoder layers; the last one's output is a rich vector per source word, handed to every decoder layer.",
  },
  tgt: {
    title: "Target embedding, shifted right",
    body: "The translation so far (for example, German), starting from a start token. During training the whole correct translation is fed in at once, shifted one place right, so each position must predict the next word.",
  },
  decSelf: {
    title: "Masked decoder self-attention",
    body: "The causal mask stops each position looking at words after it. Without it, during training a position could simply read the word it is meant to predict.",
  },
  cross: {
    title: "Encoder–decoder attention",
    body: "Queries come from the decoder; keys and values come from the encoder's output. This is where each word being written looks back at the source sentence: the translation step.",
  },
  decFfn: {
    title: "Decoder feed-forward",
    body: "As in the encoder. Each of the 6 decoder layers has three sub-layers (masked self-attention, cross-attention, feed-forward), each wrapped in Add & Norm.",
  },
  out: {
    title: "Linear + softmax",
    body: "A final linear layer turns each decoder vector into a score for every vocabulary token, and softmax turns the scores into next-token probabilities. The paper shares this weight matrix with the embeddings.",
  },
};

const Box: React.FC<{ id: PartId; x: number; y: number; w: number; h: number; label: string; tone: string; sel: PartId; onPick: (id: PartId) => void }> = ({ id, x, y, w, h, label, tone, sel, onPick }) => {
  const on = sel === id;
  return (
    <g
      role="button"
      tabIndex={0}
      aria-pressed={on}
      aria-label={PARTS[id].title}
      onClick={() => onPick(id)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(id))}
      className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-[3]"
    >
      <rect x={x} y={y} width={w} height={h} rx={9} fill={tone} fillOpacity={on ? 0.36 : 0.12} stroke={tone} strokeWidth={on ? 2.4 : 1.2} />
      <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize={11} fontWeight={on ? 600 : 400} fill={C.fg}>
        {label}
      </text>
    </g>
  );
};

export const Architecture: React.FC = () => {
  const [sel, setSel] = React.useState<PartId>("cross");
  const pick = setSel;
  const ex = 30; // encoder column x
  const dx = 270; // decoder column x
  const bw = 190;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="min-w-0 overflow-x-auto">
        <svg viewBox="0 0 490 440" className="mx-auto block h-auto w-full min-w-[22rem] max-w-xl" role="group" aria-label="The Transformer: encoder on the left, decoder on the right. Select a part to read about it.">
          <defs>
            <marker id="arch-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={C.muted} />
            </marker>
          </defs>
          {/* Stack frames */}
          <rect x={ex - 12} y={120} width={bw + 24} height={170} rx={14} fill="none" stroke={C.grid} strokeDasharray="5 4" />
          <text x={ex - 4} y={136} fontSize={10} fill={C.muted}>encoder layer × 6</text>
          <rect x={dx - 12} y={66} width={bw + 24} height={224} rx={14} fill="none" stroke={C.grid} strokeDasharray="5 4" />
          <text x={dx - 4} y={82} fontSize={10} fill={C.muted}>decoder layer × 6</text>

          {/* Encoder */}
          <Box id="src" x={ex} y={330} w={bw} h={34} label="Source tokens + positions" tone={C.sky} sel={sel} onPick={pick} />
          <Box id="encSelf" x={ex} y={236} w={bw} h={34} label="Self-attention (+ Add & Norm)" tone={C.violet} sel={sel} onPick={pick} />
          <Box id="encFfn" x={ex} y={160} w={bw} h={34} label="Feed-forward (+ Add & Norm)" tone={C.teal} sel={sel} onPick={pick} />
          <line x1={ex + bw / 2} x2={ex + bw / 2} y1={330} y2={272} stroke={C.muted} markerEnd="url(#arch-a)" />
          <line x1={ex + bw / 2} x2={ex + bw / 2} y1={236} y2={196} stroke={C.muted} markerEnd="url(#arch-a)" />

          {/* Decoder */}
          <Box id="tgt" x={dx} y={330} w={bw} h={34} label="Target tokens (shifted right)" tone={C.sky} sel={sel} onPick={pick} />
          <Box id="decSelf" x={dx} y={244} w={bw} h={34} label="Masked self-attention" tone={C.red} sel={sel} onPick={pick} />
          <Box id="cross" x={dx} y={172} w={bw} h={34} label="Encoder–decoder attention" tone={C.amber} sel={sel} onPick={pick} />
          <Box id="decFfn" x={dx} y={100} w={bw} h={34} label="Feed-forward (+ Add & Norm)" tone={C.teal} sel={sel} onPick={pick} />
          <Box id="out" x={dx} y={16} w={bw} h={34} label="Linear + softmax → next token" tone={C.green} sel={sel} onPick={pick} />
          <line x1={dx + bw / 2} x2={dx + bw / 2} y1={330} y2={280} stroke={C.muted} markerEnd="url(#arch-a)" />
          <line x1={dx + bw / 2} x2={dx + bw / 2} y1={244} y2={208} stroke={C.muted} markerEnd="url(#arch-a)" />
          <line x1={dx + bw / 2} x2={dx + bw / 2} y1={172} y2={136} stroke={C.muted} markerEnd="url(#arch-a)" />
          <line x1={dx + bw / 2} x2={dx + bw / 2} y1={100} y2={52} stroke={C.muted} markerEnd="url(#arch-a)" />

          {/* Encoder output feeds every decoder layer's cross-attention */}
          <path d={`M${ex + bw / 2},160 V110 H${dx - 30} V189 H${dx - 2}`} fill="none" stroke={C.amber} strokeWidth={1.8} markerEnd="url(#arch-a)" />
          <text x={(ex + bw + dx) / 2 - 6} y={104} textAnchor="middle" fontSize={9.5} fill={C.amber}>
            keys & values
          </text>
          <text x={dx + bw / 2} y={392} textAnchor="middle" fontSize={10} fill={C.muted}>
            “Das Haus ist …” so far
          </text>
          <text x={ex + bw / 2} y={392} textAnchor="middle" fontSize={10} fill={C.muted}>
            “The house is small”
          </text>
          <text x={245} y={426} textAnchor="middle" fontSize={10} fill={C.muted}>
            Select any box
          </text>
        </svg>
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(PARTS) as PartId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setSel(id)}
              aria-pressed={sel === id}
              className={cn("glass-pill px-2.5 py-1 text-xs transition-colors", sel === id ? "bg-white/[0.14] text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {PARTS[id].title}
            </button>
          ))}
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4" aria-live="polite">
          <h3 className="mb-1.5 font-semibold text-foreground">{PARTS[sel].title}</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{PARTS[sel].body}</p>
        </div>
      </div>
    </div>
  );
};
