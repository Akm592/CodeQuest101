// Embeddings: what they are and why they work. A word becomes a vector, close
// vectors mean similar things, cosine measures closeness, arithmetic on
// meanings, real MiniLM vectors on a map, how they're learned, the maths.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { embeddingsGuide, embeddingsGuideStepFor } from "../../lib/guides/mlGuides";
import {
  analogy,
  ANALOGIES,
  buildNeighbourSteps,
  cosineSimilarity,
  pca2,
  REAL_DIMS,
  REAL_MODEL,
  REAL_TOPICS,
  realPoints,
  TOY,
  toyVector,
} from "../../lib/ml/embeddings";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import EmbeddingMath from "./embeddings/EmbeddingMath";
import { GROUP_COLOR, TOPIC_COLOR } from "./embeddings/embeddingColors";
import { CosineExplorer, LookupTable, NeighbourBars, RealMap, SimilarityGrid, VectorBars } from "./embeddings/EmbeddingParts";
import { embeddingFigures } from "./figures/embeddingFigures";
import { SectionTitle } from "./mathBlocks";
import { ConceptFigures, Segmented, Stat } from "./shared";

const JUMPS: [string, string][] = [
  ["#emb-table-title", "Id → vector"],
  ["#emb-near-title", "Nearest words"],
  ["#emb-cos-title", "Cosine similarity"],
  ["#emb-arith-title", "Word arithmetic"],
  ["#emb-real-title", "Real embeddings"],
  ["#emb-learn-title", "How they're learned"],
  ["#emb-math-title", "The maths"],
  ["#emb-guide", "Summary"],
];

const QUERY_WORDS = ["king", "dog", "apple", "girl"];
const POINTS = realPoints();
const PROJECTION = pca2(POINTS.filter((p) => p.kind === "passage").map((p) => p.v));
const MAPPED = POINTS.map((p) => ({ ...p, xy: PROJECTION.project(p.v) }));

const AngleSlider: React.FC<{ id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; unit?: string }> = ({ id, label, value, min, max, step, onChange, unit = "" }) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between">
      <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
        {label}
      </label>
      <span className="font-mono text-sm tabular-nums text-foreground">
        {value}
        {unit}
      </span>
    </div>
    <Slider id={id} value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} aria-label={label} />
  </div>
);

const EmbeddingsVisualizer: React.FC = () => {
  // Lookup table
  const [picked, setPicked] = React.useState("cat");
  // Neighbour stepper
  const [query, setQuery] = React.useState("dog");
  const steps = React.useMemo(() => buildNeighbourSteps(query), [query]);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 700 });
  const step = player.current;
  // While comparing, words not reached yet stay in the list with "?", so rows don't jump about.
  const ranked: { word: string; score: number | null }[] =
    step?.phase === "rank"
      ? [...step.compared].sort((a, b) => b.score - a.score || a.word.localeCompare(b.word))
      : step?.phase === "compare"
        ? [...step.compared, ...TOY.filter((t) => t.word !== query && !step.compared.some((c) => c.word === t.word)).map((t) => ({ word: t.word, score: null }))]
        : [];
  // Cosine explorer
  const [angleA, setAngleA] = React.useState(20);
  const [angleB, setAngleB] = React.useState(65);
  const [lenA, setLenA] = React.useState(1.6);
  const [lenB, setLenB] = React.useState(1);
  const rad = (d: number) => (d * Math.PI) / 180;
  const va = [lenA * Math.cos(rad(angleA)), lenA * Math.sin(rad(angleA))];
  const vb = [lenB * Math.cos(rad(angleB)), lenB * Math.sin(rad(angleB))];
  const cos = cosineSimilarity(va, vb);
  const dotAB = va[0] * vb[0] + va[1] * vb[1];
  // Analogy
  const [an, setAn] = React.useState(0);
  const [a, b, c] = ANALOGIES[an];
  const result = analogy(a, b, c);
  // Real map
  const [question, setQuestion] = React.useState("paraphrase");
  const q = POINTS.find((p) => p.id === question)!;
  const topPassages = POINTS.filter((p) => p.kind === "passage")
    .map((p) => ({ p, s: cosineSimilarity(q.v, p.v) }))
    .sort((x, y) => y.s - x.s)
    .slice(0, 3);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={embeddingFigures} />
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
      <section aria-labelledby="emb-table-title" className="space-y-4">
        <SectionTitle id="emb-table-title" kicker="Start here" title="From token id to vector">
          <p>
            A tokenizer turns text into ids. The model then looks each id up in its embedding table: id 10 reads row 10. To keep every number
            readable, this table has just 15 words and six dimensions that have names. Real models learn hundreds or thousands of dimensions, and
            none of them come with names: what each one means is spread across many numbers.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 p-4">
            <LookupTable selected={picked} onSelect={setPicked} />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-3 p-4">
            <p className="text-sm text-muted-foreground">Click any word. Its row is its embedding:</p>
            <p className="font-mono text-lg text-foreground">
              {picked} = [{toyVector(picked).join(", ")}]
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Read across the row: “{picked}” is {TOY.find((t) => t.word === picked)!.v.map((v, i) => (v >= 0.5 ? ["royal", "male", "female", "grown-up", "an animal", "food"][i] : null)).filter(Boolean).join(", ") || "none of these strongly"}. Words that share
              features share numbers, and that is what makes them close.
            </p>
            <a href="/visualize/tokenization" className="text-sm text-primary underline-offset-2 hover:underline">
              Where ids come from: Tokenization →
            </a>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="emb-near-title" className="space-y-4">
        <SectionTitle id="emb-near-title" kicker="Watch it search" title="Find the nearest words">
          <p>
            Pick a word and step through: it is compared with every other word, one at a time, and then they are ranked. This is exactly what a
            semantic search does, just with more words and longer vectors. The grid on the right shows every pair at once: same-group words form
            bright blocks. (With millions of vectors, comparing with every one is too slow; see{" "}
            <a href="/visualize/vectorSearch" className="text-primary underline-offset-2 hover:underline">
              vector search
            </a>{" "}
            for how indexes like HNSW avoid it.)
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-4 p-4 sm:p-5">
            <Segmented label="Word" value={query} onChange={setQuery} disabled={player.status === "running"} options={QUERY_WORDS.map((w) => ({ value: w, label: w }))} />
            <div className="min-h-[18rem]">
              {ranked.length ? (
                <NeighbourBars items={ranked} current={step?.phase === "compare" ? step.current : undefined} />
              ) : (
                <div className="space-y-3">
                  <VectorBars label={`“${query}”`} v={toyVector(query)} tone={GROUP_COLOR[TOY.find((t) => t.word === query)!.group]} />
                  <NeighbourBars items={TOY.filter((t) => t.word !== query).map((t) => ({ word: t.word, score: null }))} />
                </div>
              )}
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
              minDelayMs={200}
              maxDelayMs={2000}
              stepMs={100}
              stepIndex={player.index}
              stepCount={player.stepCount}
            />
            <p className="min-h-[3rem] text-sm text-foreground" aria-live="polite">
              {step ? step.explanation : `Press Step to look up “${query}” and compare it with the other ${TOY.length - 1} words.`}
            </p>
          </Surface>
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-4">
            <p className="text-sm font-semibold text-foreground">Cosine similarity of every pair</p>
            <SimilarityGrid highlight={query} />
            <p className="text-xs text-muted-foreground">Brighter = more similar. Hover a cell for its value. The highlighted row is the word you're searching with.</p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="emb-cos-title" className="space-y-4">
        <SectionTitle id="emb-cos-title" kicker="The measuring stick" title="Cosine similarity: closeness by angle">
          <p>
            Two vectors are similar when they point the same way. Cosine similarity is the cosine of the angle between them: 1 when they point the
            same way, 0 at right angles, −1 when opposite. Turn and stretch the arrows: the angle changes the cosine, the length doesn't. The dot
            product, by contrast, grows with length.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <Surface variant="card" radius="2xl" className="min-w-0 p-3">
            <CosineExplorer angleA={angleA} angleB={angleB} lenA={lenA} lenB={lenB} />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <AngleSlider id="emb-a-angle" label="Direction of a" value={angleA} min={0} max={360} step={1} onChange={setAngleA} unit="°" />
              <AngleSlider id="emb-b-angle" label="Direction of b" value={angleB} min={0} max={360} step={1} onChange={setAngleB} unit="°" />
              <AngleSlider id="emb-a-len" label="Length of a" value={lenA} min={0.3} max={2} step={0.1} onChange={setLenA} />
              <AngleSlider id="emb-b-len" label="Length of b" value={lenB} min={0.3} max={2} step={0.1} onChange={setLenB} />
            </div>
            <dl className="grid grid-cols-3 gap-2">
              <Stat label="Angle between" value={`${Math.round((Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI)}°`} />
              <Stat label="Cosine similarity" value={cos.toFixed(3)} tone={cos > 0.8 ? C.green : cos < 0 ? C.redText : undefined} />
              <Stat label="Dot product" value={dotAB.toFixed(3)} />
            </dl>
            <p className="font-mono text-xs text-foreground">cos(a, b) = (a · b) ÷ (|a| × |b|)</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Many embedding models return vectors of length 1. Then the dot product and the cosine are the same number, which is why vector
              databases often just use the dot product.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="emb-arith-title" className="space-y-4">
        <SectionTitle id="emb-arith-title" kicker="The famous trick" title="Arithmetic on meanings">
          <p>
            If directions carry meaning, then differences between vectors can too. “king − man” removes “male” and “grown-up” and leaves “royal”;
            adding “woman” puts “female” and “grown-up” back. The nearest word to the result is the answer.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <Segmented label="Analogy" value={an} onChange={setAn} options={ANALOGIES.map(([x, y, z], i) => ({ value: i, label: `${x} − ${y} + ${z}` }))} />
          <div className="space-y-1.5 overflow-x-auto">
            <div className="grid min-w-[30rem] grid-cols-[6.5rem_minmax(0,1fr)] gap-2 text-[11px] text-muted-foreground">
              <span />
              <div className="grid grid-cols-6 gap-1 text-center">
                {["royal", "male", "female", "grown-up", "animal", "food"].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
            </div>
            <div className="min-w-[30rem] space-y-1.5">
              <VectorBars label={a} v={toyVector(a)} />
              <VectorBars label={`− ${b}`} v={toyVector(b).map((x) => -x)} />
              <VectorBars label={`+ ${c}`} v={toyVector(c)} />
              <div className="border-t border-white/10 pt-1.5">
                <VectorBars label="= result" v={result.target} tone={C.amber} />
              </div>
              <VectorBars label={`${result.ranked[0].word} (nearest)`} v={toyVector(result.ranked[0].word)} tone={C.green} />
            </div>
          </div>
          <p className="text-sm text-foreground">
            Nearest word: <span className="font-semibold">{result.ranked[0].word}</span>, similarity {result.ranked[0].score.toFixed(3)}. Runner-up:{" "}
            {result.ranked[1].word} ({result.ranked[1].score.toFixed(3)}).
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            This toy lands exactly on the answer because its vectors were built by hand. In real word embeddings (word2vec made this famous in
            2013) the result only lands near the answer, the inputs themselves have to be excluded, and the trick works for some relationships far
            better than others.
          </p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="emb-real-title" className="space-y-4">
        <SectionTitle id="emb-real-title" kicker="Not a toy" title="Real embeddings, on a map">
          <p>
            These are real vectors from {REAL_MODEL.replace("sentence-transformers/", "")}, a small sentence-embedding model: {REAL_DIMS} numbers for
            each passage of a made-up shop handbook (the one on the RAG page) and for six questions. To draw {REAL_DIMS} numbers on a flat page, they
            are projected onto the two directions where the passages differ most. That keeps only{" "}
            {Math.round((PROJECTION.explained[0] + PROJECTION.explained[1]) * 100)}% of the spread, so trust the scores on the right more than the
            distances on the map.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <RealMap points={MAPPED} question={question} top={topPassages.map((t) => t.p.id)} />
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {REAL_TOPICS.map((t) => (
                <span key={t.id} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: TOPIC_COLOR[t.id] }} />
                  {t.title} passage
                </span>
              ))}
              <span>☆ question</span>
            </div>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-3 p-4">
            <label htmlFor="emb-question" className="text-sm font-medium text-muted-foreground">
              Question
            </label>
            <select
              id="emb-question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-foreground"
            >
              {POINTS.filter((p) => p.kind === "question").map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="text-sm text-foreground">“{q.text}”</p>
            <p className="text-xs text-muted-foreground">Closest passages, by cosine similarity over all {REAL_DIMS} numbers:</p>
            <ol className="space-y-2">
              {topPassages.map(({ p, s }) => (
                <li key={p.id} className="rounded-xl border border-white/[0.06] bg-black/20 p-2.5 text-xs leading-relaxed">
                  <span className="mb-1 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <span className="h-2 w-2 rounded-full" style={{ background: TOPIC_COLOR[p.topic] }} />
                      {p.label}
                    </span>
                    <span className="font-mono text-foreground">{s.toFixed(3)}</span>
                  </span>
                  <span className="text-foreground">{p.text}</span>
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground">
              Passages about the same topic cluster together even though nobody told the model the topics. Real scores are rarely near 1: here, about
              0.5 already means a strong match.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="emb-learn-title" className="space-y-4">
        <SectionTitle id="emb-learn-title" kicker="Where the numbers come from" title="How embeddings are learned" />
        <div className="grid gap-3 md:grid-cols-3">
          {[
            ["Start random", "Every row of the table starts as random numbers. At first, “cat” is no closer to “dog” than to “pizza”."],
            [
              "Learn from context",
              "Training nudges the numbers so the model gets better at its task, such as predicting a missing or next word. Words that appear in similar contexts get pushed in similar directions: “you shall know a word by the company it keeps”, as the linguist J. R. Firth put it in 1957.",
            ],
            [
              "Words, sentences, anything",
              "Inside a language model the embedding table is trained along with everything else. Sentence-embedding models like MiniLM are trained further so that sentences with similar meaning land close together, which is what makes them good for search.",
            ],
          ].map(([title, body]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </Surface>
          ))}
        </div>
      </section>

      <EmbeddingMath />

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="emb-use-title" className="space-y-4">
        <SectionTitle id="emb-use-title" kicker="In practice" title="Where you'll meet embeddings" />
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {[
            ["Semantic search & RAG", "Embed the question and the documents, return the closest.", "/visualize/rag", "RAG"],
            ["Inside every Transformer", "The first thing the model does with token ids.", "/visualize/transformer", "The Transformer"],
            ["Recommendations", "Users and items as vectors: recommend what's close to what you liked.", null, null],
            ["Clustering & deduplication", "Group similar texts, or spot near-duplicates by a very high score.", "/visualize/kMeans", "K-Means"],
          ].map(([title, body, href, link]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {body}
                {href && (
                  <>
                    {" "}
                    <a href={href} className="text-primary underline-offset-2 hover:underline">
                      {link} →
                    </a>
                  </>
                )}
              </p>
            </Surface>
          ))}
        </div>
      </section>

      <div id="emb-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={embeddingsGuide} activeStageId={step ? embeddingsGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default EmbeddingsVisualizer;
