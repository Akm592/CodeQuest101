// What the stepper shows at each stage of the layer: the matrices going in,
// the operation, and what comes out, with their shapes.

import * as React from "react";

import { D_K, D_MODEL, type LayerStep } from "../../../lib/ml/transformer";
import { HeatMatrix, Op } from "./HeatMatrix";

const Row: React.FC<{ children: React.ReactNode; note?: React.ReactNode }> = ({ children, note }) => (
  <div className="space-y-2">
    <div className="flex flex-wrap items-start gap-x-2 gap-y-3 overflow-x-auto pb-1">{children}</div>
    {note && <p className="text-xs leading-relaxed text-muted-foreground">{note}</p>}
  </div>
);

export const StagePanel: React.FC<{ step: LayerStep }> = ({ step }) => {
  const t = step.trace;
  const h = t.heads[step.head];
  const words = t.tokens;
  const headLabel = `head ${step.head + 1}`;

  switch (step.phase) {
    case "tokens":
      return (
        <Row note="One row per token from here on. Everything the layer does keeps that row structure: row 3 is always about the third word.">
          <div className="flex flex-wrap gap-1.5">
            {words.map((w, i) => (
              <span key={i} className="rounded-md border border-white/15 bg-black/30 px-2 py-1 font-mono text-sm text-foreground">
                <span className="mr-1 text-[10px] text-muted-foreground">{i + 1}</span>
                {w}
              </span>
            ))}
          </div>
        </Row>
      );
    case "embed":
      return (
        <Row note={`The same word always gets the same row: both “the”s are identical. Multiplying by √${D_MODEL} makes the embeddings about as large as the positional encoding added next.`}>
          <HeatMatrix name="embedding" m={t.embedded} rows={words} values cell={34} maxAbs={2.5} />
          <Op>× √{D_MODEL} =</Op>
          <HeatMatrix name="scaled" m={t.scaled} rows={words} values cell={34} maxAbs={2.5} />
        </Row>
      );
    case "position":
      return (
        <Row note="Each position gets its own pattern. Left columns change fast from row to row (short wavelengths), right columns slowly. Now the two “the”s differ.">
          <HeatMatrix name="scaled embedding" m={t.scaled} rows={words} cell={22} maxAbs={2.5} />
          <Op>+</Op>
          <HeatMatrix name="positional encoding" m={t.pe} cell={22} maxAbs={2.5} />
          <Op>=</Op>
          <HeatMatrix name="input x" m={t.x} rows={words} cell={22} maxAbs={2.5} />
        </Row>
      );
    case "qkv":
      return (
        <Row note={`Three different projections of the same input. The query is what a word looks for, the key is what it can be found by, the value is what it passes on. Each is ${D_K} wide because the ${D_MODEL} dimensions are shared out between the heads.`}>
          <HeatMatrix name={`Q (${headLabel})`} m={h.q} rows={words} values cell={34} />
          <HeatMatrix name="K" m={h.k} values cell={34} />
          <HeatMatrix name="V" m={h.v} values cell={34} />
        </Row>
      );
    case "scores":
      return (
        <Row note="Row = the word asking, column = the word being looked at. Dashed cells are masked: −∞ before the softmax, so exactly 0 after.">
          <HeatMatrix name={`Q Kᵀ ÷ √${D_K} (${headLabel})`} m={h.scores} rows={words} values cell={38} />
        </Row>
      );
    case "softmax":
      return (
        <Row note="Each row now adds up to 1. A darker cell means the row's word takes more of that column's value.">
          <HeatMatrix name={`attention weights (${headLabel})`} m={h.weights} rows={words} kind="weights" values cell={38} />
        </Row>
      );
    case "mix":
      return (
        <Row note="Row i of the result is word i's weighted average of all the value rows: information has moved between words.">
          <HeatMatrix name="weights" m={h.weights} rows={words} kind="weights" cell={26} />
          <Op>×</Op>
          <HeatMatrix name="V" m={h.v} cell={26} />
          <Op>=</Op>
          <HeatMatrix name={`${headLabel} output`} m={h.out} rows={words} values cell={34} />
        </Row>
      );
    case "concat":
      return (
        <Row note={`The heads run side by side, each on its own ${D_K}-wide slice. W_O mixes their findings back into one ${D_MODEL}-wide row per word.`}>
          {t.heads.map((hd, i) => (
            <HeatMatrix key={i} name={`head ${i + 1}`} m={hd.out} rows={i === 0 ? words : undefined} cell={24} />
          ))}
          <Op>→ concat · W_O =</Op>
          <HeatMatrix name="attention output" m={t.attn} rows={words} cell={24} />
        </Row>
      );
    case "addnorm1":
      return (
        <Row note="The residual means attention only has to learn a change to x, not rebuild it. Layer norm then puts every row back on the same scale.">
          <HeatMatrix name="x" m={t.x} rows={words} cell={22} />
          <Op>+</Op>
          <HeatMatrix name="attention" m={t.attn} cell={22} />
          <Op>=</Op>
          <HeatMatrix name="sum" m={t.residual1} cell={22} />
          <Op>→ norm →</Op>
          <HeatMatrix name="a" m={t.norm1} rows={words} cell={22} />
        </Row>
      );
    case "ffn":
      return (
        <Row note="The same small network runs on every word on its own: no mixing between words happens here. Black cells are the ReLU's zeros.">
          <HeatMatrix name="a" m={t.norm1} rows={words} cell={14} />
          <Op>→</Op>
          <HeatMatrix name="ReLU(a W₁ + b₁)" m={t.hidden} cell={14} />
          <Op>→ W₂ =</Op>
          <HeatMatrix name="ffn(a)" m={t.ffn} cell={14} />
        </Row>
      );
    case "addnorm2":
      return (
        <Row note={`Same shape as the input. Feed it into another identical layer (with its own weights), six times in the paper.`}>
          <HeatMatrix name="a" m={t.norm1} rows={words} cell={22} />
          <Op>+</Op>
          <HeatMatrix name="ffn(a)" m={t.ffn} cell={22} />
          <Op>→ norm =</Op>
          <HeatMatrix name="layer output" m={t.out} rows={words} values cell={34} />
        </Row>
      );
  }
};
