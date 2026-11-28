// The Transformer from "Attention Is All You Need" (2017): one sentence through
// one real layer, step by step; why positions matter; many heads; the whole
// encoder–decoder model; the paper's sizes and schedule; the maths by hand;
// and what changed afterwards. Simplest first.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { transformerGuide, transformerGuideStepFor } from "../../lib/guides/mlGuides";
import {
  buildLayerSteps,
  D_FF,
  D_MODEL,
  encoderLayer,
  HEADS,
  learningRate,
  makeWeights,
  PAPER_MODELS,
  parameterCount,
  positionalEncoding,
  tokenizeSentence,
} from "../../lib/ml/transformer";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { transformerFigures } from "./figures/transformerFigures";
import { SectionTitle } from "./mathBlocks";
import { ConceptFigures, Plot, Segmented, Stat } from "./shared";
import { Architecture } from "./transformer/Architecture";
import { HeatMatrix } from "./transformer/HeatMatrix";
import { LayerMap } from "./transformer/LayerMap";
import { StagePanel } from "./transformer/StagePanel";
import TransformerMath from "./transformer/TransformerMath";
import { DataFitCard } from "./DataFitCard";

const JUMPS: [string, string][] = [
  ["#tf-layer-title", "One layer, step by step"],
  ["#tf-pos-title", "Why positions?"],
  ["#tf-heads-title", "Many heads"],
  ["#tf-arch-title", "The whole model"],
  ["#tf-paper-title", "The paper's numbers"],
  ["#tf-math-title", "The maths"],
  ["#tf-now-title", "Then and now"],
  ["#tf-guide", "Summary"],
];

const SENTENCES = ["the cat sat on the mat", "the dog chased a ball", "the cat was tired"];
const WEIGHTS = makeWeights();
const fmtM = (n: number) => `${(n / 1e6).toFixed(1)}M`;

const TransformerVisualizer: React.FC = () => {
  const [sentence, setSentence] = React.useState(0);
  const [head, setHead] = React.useState(0);
  const [causal, setCausal] = React.useState(false);
  const [positions, setPositions] = React.useState(true);
  const tokens = React.useMemo(() => tokenizeSentence(SENTENCES[sentence]), [sentence]);
  const steps = React.useMemo(() => buildLayerSteps(tokens, WEIGHTS, { causal, positions }, head), [tokens, causal, positions, head]);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 1800 });
  const step = player.current ?? steps[0];
  const locked = player.status === "running";

  // Why positions: the two "the"s in the first sentence.
  const dup = tokenizeSentence(SENTENCES[0]);
  const withPos = encoderLayer(dup, WEIGHTS, { causal: false, positions: true }).out;
  const noPos = encoderLayer(dup, WEIGHTS, { causal: false, positions: false }).out;
  const gap = (m: number[][]) => Math.max(...m[0].map((v, j) => Math.abs(v - m[4][j])));
  const pe = React.useMemo(() => positionalEncoding(40, 32), []);

  const both = encoderLayer(tokens, WEIGHTS, { causal, positions });

  const base = parameterCount(PAPER_MODELS[0]);
  // Steps in thousands and the rate in thousandths, so the axis labels stay short.
  const lr = React.useMemo(() => Array.from({ length: 200 }, (_, i) => ({ step: ((i + 1) * 250) / 1000, lr: learningRate((i + 1) * 250) * 1000 })), []);
  const lrMax = Math.max(...lr.map((p) => p.lr));

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={transformerFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
        <DataFitCard page="transformer" />
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tf-layer-title" className="space-y-4">
        <SectionTitle id="tf-layer-title" kicker="Watch the data move" title="One sentence through one layer">
          <p>
            This is a real Transformer layer, computed in your browser, with the paper's steps in the paper's order. Only the sizes are shrunk so
            you can read every number: {D_MODEL} numbers per word instead of 512, {HEADS} heads instead of 8. The weights are random, not trained,
            so watch the path and the shapes, not the particular values. The map of the layer shows where you are.
          </p>
        </SectionTitle>

        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
            <div className="flex justify-center lg:block">
              <LayerMap phase={player.current ? step.phase : null} causal={causal} />
            </div>
            <div className="min-w-0 space-y-3">
              <StagePanel step={step} />
            </div>
          </div>
          <div className="grid gap-4 border-t border-white/[0.06] pt-4 sm:grid-cols-2 xl:grid-cols-4">
            <Segmented label="Sentence" value={sentence} onChange={setSentence} disabled={locked} options={SENTENCES.map((s, i) => ({ value: i, label: s }))} />
            <Segmented label="Head shown" value={head} onChange={setHead} disabled={locked} options={Array.from({ length: HEADS }, (_, i) => ({ value: i, label: `Head ${i + 1}` }))} />
            <Segmented
              label="Attention"
              value={causal ? "causal" : "open"}
              onChange={(v) => setCausal(v === "causal")}
              disabled={locked}
              options={[
                { value: "open", label: "Encoder (see all)" },
                { value: "causal", label: "Decoder (masked)" },
              ]}
            />
            <Segmented
              label="Positional encoding"
              value={positions ? "on" : "off"}
              onChange={(v) => setPositions(v === "on")}
              disabled={locked}
              options={[
                { value: "on", label: "On" },
                { value: "off", label: "Off" },
              ]}
            />
          </div>
          <VisualizerControls
            status={player.status}
            onPlay={player.play}
            onPause={player.pause}
            onReset={player.reset}
            onStepForward={player.stepForward}
            onStepBack={player.stepBack}
            delayMs={player.delayMs}
            onDelayChange={player.setDelayMs}
            minDelayMs={600}
            maxDelayMs={4000}
            stepMs={100}
            stepIndex={player.index}
            stepCount={player.stepCount}
          />
          <p className="min-h-[3rem] text-sm text-foreground" aria-live="polite">
            {player.current ? step.explanation : "Press Step to send the sentence into the layer, one stage at a time."}
          </p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tf-pos-title" className="space-y-4">
        <SectionTitle id="tf-pos-title" kicker="Order matters" title="Why positional encoding?">
          <p>
            Attention compares every word with every other, but nothing in that comparison says which word came first. Shuffle the words and (in the encoder, where no mask applies) each
            word's output stays the same, just in a different row. The paper's fix is to add a fixed pattern of sines and cosines to each word's
            embedding: every position gets its own fingerprint.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 overflow-x-auto p-4">
            <HeatMatrix name="positional encoding: 40 positions (rows) × 32 dimensions (columns)" m={pe} cell={15} gap={0} maxAbs={1} />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Teal is positive, red negative. Each pair of columns is one wave: the left columns flip every few positions, the right ones barely change
              across 40. Together they give every position a unique code, and nearby positions similar ones.
            </p>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-3 p-4">
            <p className="text-sm font-semibold text-foreground">The two “the”s in “{SENTENCES[0]}”</p>
            <dl className="grid grid-cols-1 gap-2">
              <Stat label="Positions off: biggest difference between their outputs" value={gap(noPos) < 1e-9 ? "0 (identical)" : gap(noPos).toFixed(3)} tone={C.redText} />
              <Stat label="Positions on: biggest difference between their outputs" value={gap(withPos).toFixed(3)} tone={C.green} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Without positions, “the” at the start and “the” before “mat” are the same word in the same sentence, so the layer gives them exactly the
              same output. With positions they differ, so later layers can tell “the cat” from “the mat”.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tf-heads-title" className="space-y-4">
        <SectionTitle id="tf-heads-title" kicker="Several views at once" title="Many heads">
          <p>
            Instead of one attention with all {D_MODEL} dimensions, the paper splits them between {HEADS} heads here (8 in the paper). Each head has
            its own projections, so each can learn to look for something different, at the same total cost. In a trained model, some heads track
            the previous word, some link pronouns to nouns, some follow syntax. These are untrained, but you can already see two different patterns
            from the same input.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="overflow-x-auto p-4">
          <div className="flex flex-wrap gap-6">
            {both.heads.map((h, i) => (
              <HeatMatrix key={i} name={`head ${i + 1}: attention weights`} m={h.weights} rows={tokens} kind="weights" values cell={40} />
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Uses the sentence and settings chosen above. Row = the word looking, column = the word looked at.</p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tf-arch-title" className="space-y-4">
        <SectionTitle id="tf-arch-title" kicker="The full picture" title="The whole model: encoder and decoder">
          <p>
            The paper built the Transformer for translation. The encoder reads the source sentence; the decoder writes the translation one token at
            a time, each step reading both what it has written so far and the encoder's output. Select a box to see what it does.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <Architecture />
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tf-paper-title" className="space-y-4">
        <SectionTitle id="tf-paper-title" kicker="From the paper" title="The paper's numbers">
          <p>
            The sizes from Table 3 of the paper, with parameters counted from the formulas on this page. The count lands close to what the paper
            reports; the exact figure depends on details such as the vocabulary size (about 37,000 shared English–German tokens).
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-2">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 overflow-x-auto p-4">
            <table className="w-full min-w-[26rem] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 pr-2 font-normal" />
                  {PAPER_MODELS.map((m) => (
                    <th key={m.label} className="py-1 pr-2 font-semibold text-foreground">
                      {m.label}
                    </th>
                  ))}
                  <th className="py-1 font-normal">this page</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {[
                  ["layers (encoder, decoder)", "6 + 6", "6 + 6", "1"],
                  ["d_model (numbers per token)", "512", "1024", String(D_MODEL)],
                  ["heads", "8", "16", String(HEADS)],
                  ["d_k = d_model / heads", "64", "64", String(D_MODEL / HEADS)],
                  ["d_ff (feed-forward width)", "2048", "4096", String(D_FF)],
                  ["parameters, counted", fmtM(parameterCount(PAPER_MODELS[0]).total), fmtM(parameterCount(PAPER_MODELS[1]).total), "–"],
                  ["parameters, paper", "65M", "213M", "–"],
                  ["BLEU, English→German (newstest2014, Table 2)", "27.3", "28.4", "–"],
                ].map(([k, ...v]) => (
                  <tr key={k} className="border-t border-white/[0.06]">
                    <td className="py-1.5 pr-2 font-sans text-xs text-muted-foreground">{k}</td>
                    {v.map((x, i) => (
                      <td key={i} className="py-1.5 pr-2 text-foreground">
                        {x}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">Where the base model's parameters are:</p>
              {[
                ["shared embeddings", base.embeddings, C.sky],
                ["6 encoder layers", 6 * base.encoderLayer, C.violet],
                ["6 decoder layers", 6 * base.decoderLayer, C.teal],
              ].map(([label, n, tone]) => (
                <div key={label as string} className="grid grid-cols-[8.5rem_minmax(0,1fr)_3.5rem] items-center gap-2 text-xs">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <span className="block h-full rounded-full" style={{ width: `${((n as number) / base.total) * 100}%`, background: tone as string }} />
                  </span>
                  <span className="text-right font-mono text-foreground">{fmtM(n as number)}</span>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Inside each encoder layer, the feed-forward network ({fmtM(base.ffn)}) holds twice the weights of attention ({fmtM(base.attention)}).
              </p>
            </div>
          </Surface>
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-4">
            <p className="text-sm font-semibold text-foreground">The learning-rate schedule (Equation 3)</p>
            <Plot xDomain={[0, 50]} yDomain={[0, lrMax * 1.12]} width={460} height={240} ticks={[0, 10, 20, 30, 40, 50]} yTicks={[0, 0.2, 0.4, 0.6]} label="Learning rate rising until step 4000, then falling as one over the square root of the step">
              {(s) => (
                <>
                  <path d={lr.map((p, i) => `${i ? "L" : "M"}${s.x(p.step).toFixed(1)},${s.y(p.lr).toFixed(1)}`).join(" ")} fill="none" stroke={C.teal} strokeWidth={2.4} />
                  <line x1={s.x(4)} x2={s.x(4)} y1={s.y(0)} y2={s.y(lrMax)} stroke={C.amber} strokeDasharray="4 3" />
                  <text x={s.x(4) + 6} y={s.y(lrMax) + 4} fontSize={11} fill={C.amber}>
                    warm-up ends, step 4,000
                  </text>
                </>
              )}
            </Plot>
            <p className="text-xs text-muted-foreground">Across: training step, in thousands. Up: learning rate, in thousandths (0.6 = 0.0006).</p>
            <p className="font-mono text-xs text-foreground">lr = d_model^−0.5 · min(step^−0.5, step · 4000^−1.5)</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              It rises in a straight line for 4,000 steps, then falls as 1/√step. Starting small keeps the early, random updates from wrecking the
              model. The paper trained with Adam (β₁ = 0.9, β₂ = 0.98, ε = 10⁻⁹), dropout 0.1 and label smoothing 0.1; the base model trained for
              100,000 steps, about 12 hours on 8 P100 GPUs.
            </p>
          </Surface>
        </div>
      </section>

      <TransformerMath />

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tf-now-title" className="space-y-4">
        <SectionTitle id="tf-now-title" kicker="What happened next" title="Then and now">
          <p>The layer on this page is still the core of today's language models, with a few common changes.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[
            ["Decoder-only", "GPT-style models drop the encoder and cross-attention, keeping masked self-attention: every model that writes text one token at a time."],
            ["Encoder-only", "BERT-style models keep only the encoder, reading the whole input in both directions. Common for search, classification and embeddings."],
            ["Pre-norm", "Many later models normalise before each sub-layer, x + sublayer(norm(x)), instead of after. It tends to make deep stacks easier to train."],
            ["Other position schemes", "The fixed sine waves were largely replaced by learned positions or by rotary embeddings (RoPE), which build position into the query–key comparison."],
            ["Longer contexts", "Attention compares every pair of tokens, so its cost grows with the square of the length. Much later work aims to make long inputs cheaper."],
            ["Same building blocks", "Tokens, embeddings, attention, feed-forward, residuals and normalisation: each has its own page in this section."],
          ].map(([title, body]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {body}
                {title === "Same building blocks" && (
                  <>
                    {" "}
                    <a href="/visualize/tokenization" className="text-primary underline-offset-2 hover:underline">
                      Tokenization
                    </a>
                    {" · "}
                    <a href="/visualize/attention" className="text-primary underline-offset-2 hover:underline">
                      Self-Attention
                    </a>
                    {" · "}
                    <a href="/visualize/sampling" className="text-primary underline-offset-2 hover:underline">
                      Sampling
                    </a>
                  </>
                )}
              </p>
            </Surface>
          ))}
        </div>
      </section>

      <div id="tf-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={transformerGuide} activeStageId={player.current ? transformerGuideStepFor(player.current) : null} />
      </div>
    </div>
  );
};

export default TransformerVisualizer;
