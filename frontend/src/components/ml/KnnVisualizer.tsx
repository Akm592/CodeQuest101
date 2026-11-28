// K-Nearest Neighbours: classify by asking the closest training points.
// Playground with a stepper, choosing k, why features must be scaled, the
// curse of dimensionality, the cost of being lazy, and the maths.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { knnGuide, knnGuideStepFor } from "../../lib/guides/mlGuides";
import {
  accuracyAt,
  buildKnnSteps,
  CLASS_NAMES,
  dimensionStats,
  DIMENSIONS,
  fitScaler,
  type Metric,
  PEOPLE,
  peopleAccuracy,
  personVec,
  PLAY,
  PLAY_TEST,
  rank,
} from "../../lib/ml/knn";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { knnFigures } from "./figures/knnFigures";
import KnnMath from "./knn/KnnMath";
import { CLASS_COLOR } from "./knn/knnColors";
import { AccuracyByK, DistanceHistogram, KnnPlot, PeoplePlot, VoteBars } from "./knn/KnnParts";
import { SectionTitle } from "./mathBlocks";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures, Segmented, Stat } from "./shared";
import { DataFitCard } from "./DataFitCard";

const JUMPS: [string, string][] = [
  ["#knn-play-title", "Try it"],
  ["#knn-k-title", "Choosing k"],
  ["#knn-scale-title", "Scaling"],
  ["#knn-curse-title", "Many dimensions"],
  ["#knn-cost-title", "The catch"],
  ["#knn-math-title", "The maths"],
  ["#knn-res-title", "Resources"],
  ["#knn-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "StatQuest: K-nearest neighbors, Clearly Explained",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=HVXime0nQeI",
    kind: "video",
    note: "Five minutes on the whole idea, including how to pick k.",
  },
  {
    title: "Lecture 2: k-nearest neighbors / Curse of Dimensionality",
    source: "Cornell CS4780, Kilian Weinberger",
    url: "https://www.cs.cornell.edu/courses/cs4780/2018fa/lectures/lecturenote02_kNN.html",
    kind: "course",
    note: "Clear lecture notes: the error guarantee for 1-NN and a careful look at why distances break down in high dimensions.",
  },
  {
    title: "Nearest Neighbors",
    source: "scikit-learn user guide",
    url: "https://scikit-learn.org/stable/modules/neighbors.html",
    kind: "docs",
    note: "KNN for classification and regression, distance weighting, and the KD-tree and ball-tree indexes that make search faster.",
  },
  {
    title: "Preprocessing data: standardization",
    source: "scikit-learn user guide",
    url: "https://scikit-learn.org/stable/modules/preprocessing.html",
    kind: "docs",
    note: "StandardScaler and friends: the step this page shows KNN can't do without.",
  },
  {
    title: "An Introduction to Statistical Learning, chapters 2 and 4",
    source: "James, Witten, Hastie & Tibshirani",
    url: "https://www.statlearning.com/",
    kind: "book",
    note: "KNN as the flexible end of the bias–variance trade-off, compared with logistic regression. Free PDF with Python labs.",
  },
  {
    title: "Hierarchical Navigable Small World graphs (HNSW)",
    source: "Malkov & Yashunin, 2016",
    url: "https://arxiv.org/abs/1603.09320",
    kind: "paper",
    note: "The approximate nearest-neighbour index behind most vector databases: how to find neighbours among millions without measuring them all.",
  },
];

const KS = Array.from({ length: PLAY.length - 1 }, (_, i) => i + 1);
const TRAIN_ACC = KS.map((k) => accuracyAt(k, PLAY, PLAY));
const TEST_ACC = KS.map((k) => accuracyAt(k, PLAY, PLAY_TEST));
const BEST_K = KS[TEST_ACC.indexOf(Math.max(...TEST_ACC))];
const DIM_STATS = Object.fromEntries(DIMENSIONS.map((d) => [d, dimensionStats(d)])) as Record<number, ReturnType<typeof dimensionStats>>;
const SCALER = fitScaler(PEOPLE);

const pct = (v: number) => `${Math.round(v * 100)}%`;

const LabeledSlider: React.FC<{ id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; shown: React.ReactNode; disabled?: boolean }> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  onChange,
  shown,
  disabled,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between">
      <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
        {label}
      </label>
      <span className="font-mono text-sm tabular-nums text-foreground">{shown}</span>
    </div>
    <Slider id={id} value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} disabled={disabled} aria-label={label} />
  </div>
);

const KnnVisualizer: React.FC = () => {
  // Playground
  const [query, setQuery] = React.useState<[number, number]>([4.6, 5.2]);
  const [k, setK] = React.useState(5);
  const [metric, setMetric] = React.useState<Metric>("euclidean");
  const [weighted, setWeighted] = React.useState(false);
  const [showMap, setShowMap] = React.useState(true);
  const steps = React.useMemo(() => buildKnnSteps(query, PLAY, k, metric, weighted), [query, k, metric, weighted]);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 700 });
  const step = player.current;
  const running = player.status === "running";
  const last = steps[steps.length - 1];
  const kIdx = KS.indexOf(k);

  // Scaling
  const [scaled, setScaled] = React.useState(false);
  const [person, setPerson] = React.useState(() => PEOPLE.findIndex((p) => p.age >= 58 && p.label === 1));
  const scaleK = 5;
  const sc = scaled ? SCALER : null;
  const near = rank(
    personVec(PEOPLE[person], sc),
    PEOPLE.map((p) => personVec(p, sc)),
    PEOPLE.map((p) => p.label),
    "euclidean",
    person,
  ).slice(0, scaleK);
  const nearAges = near.map((n) => PEOPLE[n.index].age);

  // Dimensions
  const [dims, setDims] = React.useState(2);
  const ds = DIM_STATS[dims];

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={knnFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
        <DataFitCard page="knn" />
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="knn-play-title" className="space-y-4">
        <SectionTitle id="knn-play-title" kicker="Start here" title="Ask the neighbours">
          <p>
            K-nearest neighbours has no training step and no formula. To label a new point (the diamond), it finds the k training points closest to
            it and lets them vote. Click anywhere on the plot to move the new point, then step through. The shading shows what KNN would answer at
            every spot: the decision map.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <KnnPlot
              data={PLAY}
              step={step ?? undefined}
              query={query}
              k={k}
              metric={metric}
              weighted={weighted}
              showMap={showMap}
              onPick={running ? undefined : (p) => setQuery(p)}
            />
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {CLASS_NAMES.map((n, c) => (
                <span key={n} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: CLASS_COLOR[c] }} />
                  {n} ({PLAY.filter((p) => p.label === c).length})
                </span>
              ))}
              <span>◆ new point</span>
              <span>dashed: the neighbourhood ({metric === "euclidean" ? "a circle" : "a diamond"})</span>
            </div>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="knn-k" label="k (neighbours)" value={k} min={1} max={PLAY.length - 1} step={1} onChange={setK} shown={k} disabled={running} />
            <Segmented
              label="Distance"
              value={metric}
              onChange={setMetric}
              disabled={running}
              options={[
                { value: "euclidean", label: "Euclidean" },
                { value: "manhattan", label: "Manhattan" },
              ]}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-3">
              <Segmented
                label="Votes"
                value={weighted ? "w" : "e"}
                onChange={(v) => setWeighted(v === "w")}
                disabled={running}
                options={[
                  { value: "e", label: "Equal" },
                  { value: "w", label: "1 / distance" },
                ]}
              />
              <Segmented
                label="Map"
                value={showMap ? "on" : "off"}
                onChange={(v) => setShowMap(v === "on")}
                options={[
                  { value: "on", label: "On" },
                  { value: "off", label: "Off" },
                ]}
              />
            </div>
            <div className="min-h-[5.5rem] space-y-1.5">
              <p className="text-xs text-muted-foreground">{step?.tally ? "Final vote" : step?.phase === "neighbour" ? "Votes so far" : `Vote with k = ${k}`}</p>
              <VoteBars
                tally={step?.tally ?? [0, 1, 2].map((c) => (step?.chosen ?? []).filter((n) => n.label === c).reduce((s, n) => s + (weighted ? 1 / Math.max(n.dist, 1e-9) : 1), 0))}
                winner={step?.winner}
                weighted={weighted}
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
              minDelayMs={150}
              maxDelayMs={2000}
              stepMs={50}
              stepIndex={player.index}
              stepCount={player.stepCount}
            />
            <p className="min-h-[4.5rem] text-sm text-foreground" aria-live="polite">
              {step ? step.explanation : `Press Start to classify the new point with k = ${k}. (The answer will be ${CLASS_NAMES[last.winner!]}.)`}
            </p>
          </Surface>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Surface variant="card" radius="2xl" className="space-y-1 p-4">
            <h3 className="font-semibold text-foreground">Euclidean distance</h3>
            <p className="font-mono text-xs text-foreground">√((x₁ − x₂)² + (y₁ − y₂)²)</p>
            <p className="text-sm text-muted-foreground">The straight line between two points. Everything the same distance away forms a circle. The usual default.</p>
          </Surface>
          <Surface variant="card" radius="2xl" className="space-y-1 p-4">
            <h3 className="font-semibold text-foreground">Manhattan distance</h3>
            <p className="font-mono text-xs text-foreground">|x₁ − x₂| + |y₁ − y₂|</p>
            <p className="text-sm text-muted-foreground">Walking the city grid: across, then up. Everything the same distance away forms a diamond. Less swayed by one huge difference.</p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="knn-k-title" className="space-y-4">
        <SectionTitle id="knn-k-title" kicker="The one setting that matters" title="Choosing k">
          <p>
            With k = 1, every training point is right about itself, so training accuracy is a perfect 100%. But each mislabelled point grabs a
            little island of the map (turn the map on above and set k to 1). As k grows, the islands vanish and the boundary smooths. Too large and
            KNN just answers with the biggest class everywhere. Accuracy on {PLAY_TEST.length} new points from the same groups tells the truth.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <AccuracyByK train={TRAIN_ACC} test={TEST_ACC} ks={KS} k={k} />
            <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded" style={{ background: C.teal }} />
                on the training points
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded" style={{ background: C.amber }} />
                on new points
              </span>
              <span>x: k (follows the slider above)</span>
            </div>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-3 p-4">
            <dl className="grid grid-cols-2 gap-2">
              <Stat label={`Training, k = ${k}`} value={pct(TRAIN_ACC[kIdx])} tone={C.teal} />
              <Stat label={`New points, k = ${k}`} value={pct(TEST_ACC[kIdx])} tone={C.amber} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {k === 1
                ? "k = 1 memorises: perfect on training, noticeably worse on new points. That gap is overfitting."
                : k >= 35
                  ? "So many neighbours that the biggest class always wins the vote: underfitting."
                  : `Somewhere in the middle is best; here the new-point accuracy peaks around k = ${BEST_K}.`}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              In practice, pick k by cross-validation, and use an odd k for two classes so votes can't tie.{" "}
              <a href="/visualize/overfitting" className="text-primary underline-offset-2 hover:underline">
                Overfitting & cross-validation →
              </a>
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="knn-scale-title" className="space-y-4">
        <SectionTitle id="knn-scale-title" kicker="The classic mistake" title="Scale your features first">
          <p>
            Sixty customers: age in years, income in dollars, and whether they bought. Buying depends on age. But KNN only sees distance, and a
            $1,000 income gap counts as much as 1,000 years of age. Unscaled, the “nearest” people are simply those with the closest income, whatever
            their age. Click any person to see their {scaleK} nearest neighbours.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <PeoplePlot people={PEOPLE} query={person} near={near.map((n) => n.index)} onPick={setPerson} />
            <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: C.teal }} />
                bought
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: C.amber }} />
                didn't buy
              </span>
              <span>age across, income (in $1,000s) up</span>
            </div>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented
              label="Features"
              value={scaled ? "s" : "r"}
              onChange={(v) => setScaled(v === "s")}
              options={[
                { value: "r", label: "Raw units" },
                { value: "s", label: "Standardised" },
              ]}
            />
            <p className="text-sm text-foreground">
              {PEOPLE[person].age} years, ${PEOPLE[person].income.toLocaleString("en")}. Neighbours' ages: {nearAges.join(", ")}.
            </p>
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Raw: accuracy" value={pct(peopleAccuracy(scaleK, false))} tone={C.redText} />
              <Stat label="Standardised" value={pct(peopleAccuracy(scaleK, true))} tone={C.green} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {scaled
                ? "Standardised: each feature becomes (value − mean) ÷ standard deviation, so one standard deviation of age counts the same as one of income. Now the neighbours really are similar people."
                : "Raw units: the neighbours lie in a flat band of similar income, from young to old. Age, the feature that matters, is almost ignored."}
            </p>
            <p className="text-xs text-muted-foreground">Accuracy is measured on 120 new customers, with k = {scaleK}.</p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="knn-curse-title" className="space-y-4">
        <SectionTitle id="knn-curse-title" kicker="Where it breaks" title="The curse of dimensionality">
          <p>
            KNN assumes the nearest points are much nearer than the rest. In two dimensions that's true. Add dimensions and something strange happens:
            all the distances bunch up, so the “nearest” point is barely nearer than the farthest, and the neighbours stop meaning anything. Here, 400
            random points in a cube of each size, measured from one more random point.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 p-3 sm:p-4">
            <DistanceHistogram relative={ds.relative} dims={dims} />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented label="Dimensions" value={dims} onChange={setDims} options={[2, 10, 100, 1000].map((d) => ({ value: d, label: String(d) }))} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Nearest ÷ farthest" value={ds.ratio.toFixed(2)} tone={ds.ratio > 0.5 ? C.redText : undefined} />
              <Stat label="Contrast" value={`${(1 / ds.ratio).toFixed(ds.ratio > 0.1 ? 1 : 0)}×`} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {dims === 2
                ? "In 2-D the distances spread from almost 0 to the maximum: the nearest point is far nearer than most."
                : dims === 10
                  ? "Already bunching: nobody is very close any more."
                  : `In ${dims} dimensions the nearest point is ${pct(ds.ratio)} as far as the farthest. Everything is roughly equally far away.`}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Real data usually lives on a far simpler surface than its raw dimension count, which is why KNN on good{" "}
              <a href="/visualize/embeddings" className="text-primary underline-offset-2 hover:underline">
                embeddings
              </a>{" "}
              still works. Reducing dimensions first (with PCA, for instance) also helps.
            </p>
          </Surface>
        </div>
        <Surface variant="card" radius="2xl" className="overflow-x-auto p-4">
          <table className="w-full min-w-[34rem] text-center text-xs">
            <tbody>
              <tr className="text-muted-foreground">
                <th className="py-1 text-left font-normal">dimensions</th>
                {DIMENSIONS.map((d) => (
                  <td key={d} className="py-1 font-mono">
                    {d}
                  </td>
                ))}
              </tr>
              <tr>
                <th className="py-1 text-left font-normal text-muted-foreground">nearest ÷ farthest</th>
                {DIMENSIONS.map((d) => (
                  <td key={d} className="py-1 font-mono tabular-nums text-foreground" style={{ color: DIM_STATS[d].ratio > 0.5 ? C.redText : undefined }}>
                    {DIM_STATS[d].ratio.toFixed(2)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="knn-cost-title" className="space-y-4">
        <SectionTitle id="knn-cost-title" kicker="Lazy learning" title="The catch, and where KNN shines" />
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {[
            ["No training, slow answers", "Training is just storing the data. Every prediction then measures the distance to all n points: cheap to build, expensive to ask, and the whole dataset must be kept.", null, null],
            ["Faster search", "KD-trees and ball trees skip far-away regions in low dimensions. For millions of vectors, approximate indexes such as HNSW and IVF find almost-nearest neighbours fast.", "/visualize/vectorSearch", "Vector search"],
            ["Not just classes", "KNN regression averages the neighbours' numbers instead of counting votes: a house's price from similar houses nearby.", null, null],
            ["Where you'll meet it", "Recommendations (“people like you bought…”), semantic search over embeddings, filling in missing values, and as a quick baseline.", "/visualize/embeddings", "Embeddings"],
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

      <KnnMath />

      <Resources id="knn-res-title" items={RESOURCES} />

      <div id="knn-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={knnGuide} activeStageId={step ? knnGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default KnnVisualizer;
