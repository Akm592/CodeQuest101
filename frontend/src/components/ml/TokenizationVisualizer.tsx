// Tokenization: how text becomes the numbers a language model reads. Train a
// byte-pair-encoding tokenizer merge by merge, encode your own text with it,
// see the length/vocabulary trade-off and the cost of other languages, then
// the maths by hand. Simplest first.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { tokenizationGuide, tokenizationGuideStepFor } from "../../lib/guides/mlGuides";
import {
  buildBpeSteps,
  COMPARE_MERGES,
  COMPARE_SENTENCES,
  CORPORA,
  type CorpusKey,
  countWords,
  encodeText,
  encodeWord,
  ENGLISH_TEXT,
  lengthCurve,
  trainBpe,
} from "../../lib/ml/bpe";
import { cn } from "../../lib/utils";
import { Input } from "../ui/input";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { tokenFigures } from "./figures/tokenFigures";
import { SectionTitle } from "./mathBlocks";
import { ConceptFigures, Plot, Segmented, Stat } from "./shared";
import TokenMath from "./tokens/TokenMath";
import { TokenChip, WordTokens } from "./tokens/TokenParts";

const JUMPS: [string, string][] = [
  ["#tok-train-title", "Train a tokenizer"],
  ["#tok-encode-title", "Encode your text"],
  ["#tok-tradeoff-title", "Length vs vocabulary"],
  ["#tok-lang-title", "Other languages"],
  ["#tok-math-title", "The maths"],
  ["#tok-quirks-title", "Why it matters"],
  ["#tok-guide", "Summary"],
];

const ENGLISH_WORDS = countWords(ENGLISH_TEXT);
const ENCODE_EXAMPLES = ["the gardener sat on the doormat", "unbelievable", "café", "the cats and dogs"];

const LabeledSlider: React.FC<{ id: string; label: string; value: number; min: number; max: number; onChange: (v: number) => void; disabled?: boolean }> = ({
  id,
  label,
  value,
  min,
  max,
  onChange,
  disabled,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between">
      <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
        {label}
      </label>
      <span className="font-mono text-sm tabular-nums text-foreground">{value}</span>
    </div>
    <Slider id={id} value={[value]} min={min} max={max} step={1} onValueChange={([v]) => onChange(v)} disabled={disabled} aria-label={label} />
  </div>
);

const TokenizationVisualizer: React.FC = () => {
  // --- Training stepper
  const [corpus, setCorpus] = React.useState<CorpusKey>("classic");
  const [merges, setMerges] = React.useState(CORPORA.classic.defaultMerges);
  const steps = React.useMemo(() => buildBpeSteps(CORPORA[corpus].words, merges), [corpus, merges]);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 1100 });
  const step = player.current ?? steps[0];
  const locked = player.status === "running";
  const trained = React.useMemo(() => trainBpe(CORPORA[corpus].words, merges), [corpus, merges]);
  const learned = trained.rounds.map((r) => r.pair);
  const learnedSoFar = learned.slice(0, step.round);
  // The table for the round being counted; before the first step, a preview of round 1.
  // On a merge step (and when done), keep showing the table the last merge was chosen from.
  const pairRound = step.phase === "count" ? step.round + 1 : step.phase === "start" ? 1 : step.round;
  const pairTable = step.phase === "count" ? step.table : trained.rounds[pairRound - 1]?.table;

  // --- Encoder, trained on the English paragraph
  const [encMerges, setEncMerges] = React.useState(COMPARE_MERGES);
  const [text, setText] = React.useState(ENCODE_EXAMPLES[0]);
  const engModel = React.useMemo(() => trainBpe(ENGLISH_WORDS, encMerges).model, [encMerges]);
  const encoded = encodeText(text, engModel);
  const tokenCount = encoded.reduce((n, p) => n + p.tokens.length, 0);
  const charCount = text.replace(/\s/g, "").length;
  const [traceWord, setTraceWord] = React.useState<string | null>(null);
  const traced = traceWord && /^[a-z]+$/.test(traceWord) ? encodeWord(traceWord, engModel.merges) : null;

  // --- Trade-off curve
  // Training stops once every word is one token, so the curve ends there.
  const curve = React.useMemo(() => lengthCurve(ENGLISH_WORDS, 500), []);
  const maxMerges = curve.length - 1;
  const xTicks = Array.from({ length: Math.floor(maxMerges / 20) + 1 }, (_, i) => i * 20);
  const curveMax = curve[0].tokens;
  const curveStep = curveMax > 1200 ? 400 : curveMax > 600 ? 200 : 100;
  const curveTicks = Array.from({ length: Math.floor(curveMax / curveStep) + 1 }, (_, i) => i * curveStep);

  // --- Languages
  const compared = COMPARE_SENTENCES.map((s) => ({ ...s, pieces: encodeText(s.text, engModel) }));

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={tokenFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tok-train-title" className="space-y-4">
        <SectionTitle id="tok-train-title" kicker="Watch it learn" title="Train a tokenizer, one merge at a time">
          <p>
            Byte-pair encoding starts from single letters. Each round it counts every pair of neighbouring tokens (weighted by how often each word
            occurs), then glues the commonest pair into one new token. Step through and watch the words regroup and the vocabulary grow.
          </p>
        </SectionTitle>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-4 p-4 sm:p-5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">
                {step.phase === "start" ? "The words, as letters" : step.phase === "count" ? `Round ${step.round + 1}: the winning pair, ringed` : `After ${step.round} merge${step.round === 1 ? "" : "s"}`}
              </p>
              <p className="font-mono text-xs text-muted-foreground">{step.tokenTotal} tokens in the text</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {step.words.map((w) => (
                <WordTokens
                  key={w.word}
                  word={w.word}
                  count={w.count}
                  tokens={w.tokens}
                  ringPair={step.phase === "count" ? step.pair : undefined}
                  glowToken={step.phase === "merge" && step.pair ? step.pair.join("") : undefined}
                />
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Segmented
                label="Training text"
                value={corpus}
                disabled={locked}
                onChange={(k) => {
                  setCorpus(k);
                  setMerges(CORPORA[k].defaultMerges);
                }}
                options={(Object.keys(CORPORA) as CorpusKey[]).map((k) => ({ value: k, label: CORPORA[k].label }))}
              />
              <LabeledSlider id="tok-merges" label="Merges to learn" value={merges} min={1} max={30} onChange={setMerges} disabled={locked} />
            </div>
            <p className="text-xs text-muted-foreground">{CORPORA[corpus].blurb}</p>
            <VisualizerControls
              status={player.status}
              onPlay={player.play}
              onPause={player.pause}
              onReset={player.reset}
              onStepForward={player.stepForward}
              onStepBack={player.stepBack}
              delayMs={player.delayMs}
              onDelayChange={player.setDelayMs}
              minDelayMs={300}
              maxDelayMs={3000}
              stepMs={100}
              stepIndex={player.index}
              stepCount={player.stepCount}
            />
            <p className="min-h-[3rem] text-sm text-foreground" aria-live="polite">
              {player.current ? step.explanation : "Press Step to count the pairs for the first merge, or Start to watch it run."}
            </p>
          </Surface>

          <div className="flex min-w-0 flex-col gap-4">
            <Surface variant="card" radius="2xl" className="space-y-2 p-4">
              <p className="text-sm font-semibold text-foreground">
                Pair counts{pairTable ? ` · round ${pairRound}` : ""}
              </p>
              {pairTable ? (
                <ul className="space-y-1">
                  {pairTable.slice(0, 7).map((p, i) => (
                    <li key={p.pair.join(" ")} className="grid grid-cols-[4.5rem_minmax(0,1fr)_2rem] items-center gap-2 text-xs">
                      <span className={cn("font-mono", i === 0 ? "text-viz-compare" : "text-foreground")}>
                        {p.pair[0]} + {p.pair[1]}
                      </span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                        <span className={cn("block h-full rounded-full", i === 0 ? "bg-viz-compare" : "bg-viz-idle")} style={{ width: `${(p.count / pairTable[0].count) * 100}%` }} />
                      </span>
                      <span className="text-right font-mono tabular-nums text-muted-foreground">{p.count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">Shown on each counting step.</p>
              )}
            </Surface>
            <Surface variant="card" radius="2xl" className="space-y-2 p-4">
              <dl className="grid grid-cols-2 gap-2">
                <Stat label="Vocabulary size" value={step.vocabSize} />
                <Stat label="Merges learned" value={step.round} />
              </dl>
              <p className="text-xs text-muted-foreground">Learned tokens, in order (ids start at 27: 0 is [UNK], 1–26 are the letters):</p>
              <div className="flex flex-wrap gap-1">
                {learnedSoFar.length === 0 && <span className="text-xs text-muted-foreground">none yet</span>}
                {learnedSoFar.map((p, i) => (
                  <TokenChip key={i} text={p.join("")} id={trained.model.vocab.get(p.join(""))} glow={step.phase === "merge" && i === learnedSoFar.length - 1} />
                ))}
              </div>
            </Surface>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tok-encode-title" className="space-y-4">
        <SectionTitle id="tok-encode-title" kicker="Use it" title="Encode your own text">
          <p>
            This tokenizer learned its merges from a short English paragraph (open it below). Type anything: each word starts as letters and the
            learned merges are replayed, earliest first. The small number under each token is its id: what a model would actually receive. Click a
            word to see its merges one by one.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-4 p-4 sm:p-5">
            <div className="space-y-1.5">
              <label htmlFor="tok-text" className="text-sm font-medium text-muted-foreground">
                Text to encode
              </label>
              <Input id="tok-text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type something" />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {ENCODE_EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => setText(ex)} className="glass-pill glass-hover px-3 py-1 text-xs text-foreground">
                    {ex}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-2" aria-label="Encoded tokens">
              {encoded.length === 0 && <span className="text-sm text-muted-foreground">Type some text.</span>}
              {encoded.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setTraceWord(p.word)}
                  className={cn("flex gap-0.5 rounded-lg p-1 transition-colors", traceWord === p.word ? "bg-white/[0.08]" : "hover:bg-white/[0.04]")}
                  aria-label={`${p.word}: ${p.tokens.map((t) => t.text).join(" ")}`}
                >
                  {p.tokens.map((t, j) => (
                    <TokenChip key={j} text={t.text} id={t.id} />
                  ))}
                </button>
              ))}
            </div>
            <LabeledSlider id="tok-enc-merges" label="Merges learned from the paragraph" value={encMerges} min={0} max={maxMerges} onChange={setEncMerges} />
            <details className="rounded-xl border border-white/[0.06] bg-black/20 p-3 text-xs text-muted-foreground">
              <summary className="cursor-pointer text-foreground">The training paragraph</summary>
              <p className="mt-2 leading-relaxed">{ENGLISH_TEXT}</p>
            </details>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-3 p-4">
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Letters and symbols" value={charCount} />
              <Stat label="Tokens" value={tokenCount} tone={C.teal} />
            </dl>
            <p className="text-xs text-muted-foreground">{tokenCount ? `${(charCount / tokenCount).toFixed(1)} characters per token.` : ""}</p>
            <div className="space-y-1.5 rounded-xl border border-white/[0.06] bg-black/20 p-3 font-mono text-xs">
              {traced && traceWord ? (
                <>
                  <p className="text-foreground">{traceWord.split("").join(" ")}</p>
                  {traced.trace.length === 0 && <p className="text-muted-foreground">No learned merge fits: it stays as letters.</p>}
                  {traced.trace.map((t, i) => (
                    <p key={i}>
                      <span className="text-muted-foreground">
                        merge {t.rank + 1} ({t.pair[0]}+{t.pair[1]}) →{" "}
                      </span>
                      <span className="text-foreground">{t.tokens.join(" ")}</span>
                    </p>
                  ))}
                </>
              ) : traceWord ? (
                <p className="text-muted-foreground">“{traceWord}” isn't letters, so this letters-only tokenizer has no piece for it: [UNK], id 0. Byte-level tokenizers never hit this.</p>
              ) : (
                <p className="text-muted-foreground">Click a word on the left to replay its merges.</p>
              )}
            </div>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tok-tradeoff-title" className="space-y-4">
        <SectionTitle id="tok-tradeoff-title" kicker="The trade-off" title="Shorter text, bigger vocabulary">
          <p>
            Every merge adds one token to the vocabulary and makes the training text shorter. Short sequences are cheaper for a model to read, but
            every vocabulary entry needs its own learned embedding. This paragraph runs out of pairs after {maxMerges} merges, when every word is a
            single token. Real models stop far earlier relative to their data, at vocabularies of tens of thousands to a few hundred thousand tokens.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-3 sm:p-4">
          <Plot xDomain={[0, maxMerges]} yDomain={[0, curveMax]} width={640} height={280} ticks={xTicks} yTicks={curveTicks} label={`Training text length in tokens and vocabulary size, for 0 to ${maxMerges} merges`}>
            {(s) => (
              <>
                <path d={curve.map((p, i) => `${i ? "L" : "M"}${s.x(p.merges).toFixed(1)},${s.y(p.tokens).toFixed(1)}`).join(" ")} fill="none" stroke={C.teal} strokeWidth={2.6} />
                <path d={curve.map((p, i) => `${i ? "L" : "M"}${s.x(p.merges).toFixed(1)},${s.y(p.vocab).toFixed(1)}`).join(" ")} fill="none" stroke={C.violet} strokeWidth={2.6} />
                {encMerges <= maxMerges && (
                  <>
                    <line x1={s.x(encMerges)} x2={s.x(encMerges)} y1={s.y(0)} y2={s.y(curveMax)} stroke={C.amber} strokeDasharray="4 3" />
                    <circle cx={s.x(encMerges)} cy={s.y(curve[encMerges].tokens)} r={5} fill={C.teal} />
                    <circle cx={s.x(encMerges)} cy={s.y(curve[encMerges].vocab)} r={5} fill={C.violet} />
                  </>
                )}
              </>
            )}
          </Plot>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-viz-current" /> training text, in tokens</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-viz-visited" /> vocabulary size</span>
            <span>across: merges · amber line: the encoder's setting above ({encMerges})</span>
          </div>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tok-lang-title" className="space-y-4">
        <SectionTitle id="tok-lang-title" kicker="Not every language costs the same" title="A tokenizer trained on English, reading German">
          <p>
            The same tokenizer, the same meaning, two languages. Its merges came from English, so English words come out whole while German words
            fall apart into small pieces. A model pays for every token, in time, money and context space.
          </p>
        </SectionTitle>
        <div className="grid gap-4 md:grid-cols-2">
          {compared.map((c) => {
            const n = c.pieces.reduce((s, p) => s + p.tokens.length, 0);
            return (
              <Surface key={c.lang} variant="card" radius="2xl" className="min-w-0 space-y-3 p-4">
                <div className="flex items-baseline justify-between">
                  <p className="font-semibold text-foreground">{c.lang}</p>
                  <p className="font-mono text-sm tabular-nums text-foreground">{n} tokens</p>
                </div>
                <p className="text-sm text-muted-foreground">“{c.text}”</p>
                <div className="flex flex-wrap gap-x-3 gap-y-2">
                  {c.pieces.map((p, i) => (
                    <span key={i} className="flex gap-0.5">
                      {p.tokens.map((t, j) => (
                        <TokenChip key={j} text={t.text} />
                      ))}
                    </span>
                  ))}
                </div>
              </Surface>
            );
          })}
        </div>
        <p className="text-sm text-muted-foreground">
          Uses the encoder's merge setting ({encMerges}). Real tokenizers are trained on many languages, so the gap is smaller, but languages that
          are rare in the training data still tend to need more tokens for the same sentence.
        </p>
      </section>

      <TokenMath />

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="tok-quirks-title" className="space-y-4">
        <SectionTitle id="tok-quirks-title" kicker="Why it matters" title="Odd model behaviour that tokens explain">
          <p>A language model never sees your letters, only token ids. That one fact explains several surprises.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[
            ["Counting letters", "Ask how many r's are in “strawberry” and the model sees a few tokens, not ten letters. Spelling and letter-counting are harder than they look."],
            ["Arithmetic on long numbers", "Numbers are cut into chunks that don't line up with place value, so “carry the one” has no clean place to happen."],
            ["Spaces and capitals", "In real tokenizers, “cat”, “Cat” and “ cat” (with a leading space) are usually three different tokens with three different ids."],
            ["Cost and context", "Prices, rate limits and context windows are counted in tokens. A rough rule of thumb for English is about 4 characters per token."],
            ["Other languages", "Text in languages that were rare in the tokenizer's training data splits into more tokens, so it costs more and fits less."],
            ["What comes next", "Each token id is looked up in an embedding table to get a vector. Those vectors are what self-attention mixes."],
          ].map(([title, body]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {body}
                {title === "What comes next" && (
                  <>
                    {" "}
                    <a href="/visualize/attention" className="text-primary underline-offset-2 hover:underline">
                      Open Self-Attention →
                    </a>
                  </>
                )}
              </p>
            </Surface>
          ))}
        </div>
      </section>

      <div id="tok-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={tokenizationGuide} activeStageId={player.current ? tokenizationGuideStepFor(player.current) : null} />
      </div>
    </div>
  );
};

export default TokenizationVisualizer;
