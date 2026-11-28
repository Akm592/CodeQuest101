// Principal Component Analysis: find the directions the data spreads along,
// keep the biggest few. A line to rotate, a power-iteration stepper, why
// features must be scaled, digits rebuilt from a few components, the limits,
// and the maths.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { pcaGuide, pcaGuideStepFor } from "../../lib/guides/mlGuides";
import { angleOf, BODY_COV, buildPcaSteps, digitData, DIGIT_SIZE, lineStats, MAX_COMPONENTS, project, reconstruct, reconstructionError, SCORE_PCA, STUDENTS, SUBJECTS, symmetricEigen } from "../../lib/ml/pca";
import { Button } from "../ui/button";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { pcaFigures } from "./figures/pcaFigures";
import { SectionTitle } from "./mathBlocks";
import PcaMath from "./pca/PcaMath";
import { BodyPlot, LoadingBars, PixelImage, ScoreMap, ScreeChart, SpreadChart } from "./pca/PcaParts";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures, Segmented, Stat } from "./shared";
import { DataFitCard } from "./DataFitCard";

const JUMPS: [string, string][] = [
  ["#pca-spin-title", "Try it"],
  ["#pca-step-title", "Step through"],
  ["#pca-scale-title", "Scaling"],
  ["#pca-digits-title", "Compression"],
  ["#pca-catch-title", "The catch"],
  ["#pca-math-title", "The maths"],
  ["#pca-res-title", "Resources"],
  ["#pca-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "StatQuest: PCA main ideas in only 5 minutes",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=HMOI_lkzW08",
    kind: "video",
    note: "The big picture first: what the components are and why you'd want them.",
  },
  {
    title: "StatQuest: Principal Component Analysis (PCA), Step-by-Step",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=FgakZw6K1QQ",
    kind: "video",
    note: "The longer version: centring, the best-fit line, eigenvalues, loadings and the scree plot, all drawn out.",
  },
  {
    title: "Eigenvectors and eigenvalues",
    source: "3Blue1Brown, Essence of linear algebra",
    url: "https://www.youtube.com/watch?v=PFDu9oVAE-g",
    kind: "video",
    note: "The picture behind the maths: vectors a matrix only stretches, never turns. PCA's components are exactly these.",
  },
  {
    title: "Principal Component Analysis, explained visually",
    source: "Setosa",
    url: "https://setosa.io/ev/principal-component-analysis/",
    kind: "course",
    note: "Drag points in 2-D and 3-D and watch the components follow. A good companion to this page.",
  },
  {
    title: "A Tutorial on Principal Component Analysis",
    source: "Jonathon Shlens, 2014",
    url: "https://arxiv.org/abs/1404.1100",
    kind: "paper",
    note: "The classic gentle derivation: from a spring-and-camera example to covariance, eigenvectors and the link to SVD.",
  },
  {
    title: "Mathematics for Machine Learning, chapter 10",
    source: "Deisenroth, Faisal & Ong",
    url: "https://mml-book.github.io/",
    kind: "book",
    note: "PCA derived twice, as maximum variance and as minimum reconstruction error, with the linear algebra it needs. Free PDF.",
  },
  {
    title: "Decomposing signals in components: PCA",
    source: "scikit-learn user guide",
    url: "https://scikit-learn.org/stable/modules/decomposition.html",
    kind: "docs",
    note: "sklearn.decomposition.PCA in practice: explained_variance_ratio_, whitening, and randomised and incremental PCA for big data.",
  },
  {
    title: "How to Use t-SNE Effectively",
    source: "Distill, Wattenberg, Viégas & Johnson",
    url: "https://distill.pub/2016/misread-tsne/",
    kind: "course",
    note: "For when the shape isn't flat: an interactive guide to a non-linear alternative, and how not to misread its pictures.",
  },
];

const EIG = symmetricEigen(BODY_COV);
const PC1_ANGLE = angleOf(EIG.vectors[0]);
const TOTAL = EIG.values[0] + EIG.values[1];
const PCA_STEPS = buildPcaSteps();

const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;

const LabeledSlider: React.FC<{ id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; shown: React.ReactNode }> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  onChange,
  shown,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between">
      <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
        {label}
      </label>
      <span className="font-mono text-sm tabular-nums text-foreground">{shown}</span>
    </div>
    <Slider id={id} value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} aria-label={label} />
  </div>
);

const Legend: React.FC<{ items: [string, string, "dot" | "line"][] }> = ({ items }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
    {items.map(([color, text, kind]) => (
      <span key={text} className="flex items-center gap-1.5">
        <span className={kind === "dot" ? "h-2.5 w-2.5 rounded-full" : "h-0.5 w-4 rounded"} style={{ background: color }} />
        {text}
      </span>
    ))}
  </div>
);

// ---------------------------------------------------------------------------

const DigitsSection: React.FC = () => {
  // About a tenth of a second of maths, so it runs after the page has painted.
  const [data, setData] = React.useState<ReturnType<typeof digitData> | null>(null);
  React.useEffect(() => {
    const t = window.setTimeout(() => setData(digitData()), 0);
    return () => window.clearTimeout(t);
  }, []);
  const [k, setK] = React.useState(8);
  const [pick, setPick] = React.useState(3);

  if (!data) return <p className="text-sm text-muted-foreground">Fitting PCA to 300 digits…</p>;
  const { model, test, train } = data;
  const x = test[pick].pixels;
  const z = project(model, x);
  const rebuilt = reconstruct(model, z.slice(0, k));
  const kept = model.explained.slice(0, k).reduce((a, b) => a + b, 0);
  const err = reconstructionError(model, x, k);
  const err0 = reconstructionError(model, x, 0);
  const SHOW = 6;

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <Surface variant="card" radius="2xl" className="min-w-0 space-y-4 p-4">
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">Pick a digit (new ones, not among the {train.length} PCA was fitted to)</p>
            <div className="grid grid-cols-10 gap-1.5">
              {test.map((t, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPick(i)}
                  aria-pressed={i === pick}
                  aria-label={`Digit ${t.digit}`}
                  className={`rounded-md p-0.5 transition ${i === pick ? "ring-2 ring-primary" : "opacity-70 hover:opacity-100"}`}
                >
                  <PixelImage pixels={t.pixels} label={`A drawn ${t.digit}`} />
                </button>
              ))}
            </div>
          </div>
          <div className="mx-auto grid w-full max-w-md grid-cols-2 gap-4 sm:gap-6">
            <figure className="m-0 space-y-1.5">
              <PixelImage pixels={x} label={`The original ${test[pick].digit}`} />
              <figcaption className="text-center text-xs text-muted-foreground">original: {DIGIT_SIZE * DIGIT_SIZE} numbers</figcaption>
            </figure>
            <figure className="m-0 space-y-1.5">
              <PixelImage pixels={rebuilt} label={`Rebuilt from ${k} components`} />
              <figcaption className="text-center text-xs text-muted-foreground">
                rebuilt from {k} number{k === 1 ? "" : "s"}
              </figcaption>
            </figure>
          </div>
        </Surface>
        <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
          <LabeledSlider id="pca-k" label="Components kept" value={k} min={0} max={MAX_COMPONENTS} step={1} onChange={setK} shown={k} />
          <dl className="grid grid-cols-2 gap-2">
            <Stat label="Variance kept (all digits)" value={pct(kept)} tone={C.teal} />
            <Stat label="Pixel error, this digit" value={`${pct(1 - err / err0)} less`} tone={C.green} />
            <Stat label="Numbers stored" value={`${k} of ${DIGIT_SIZE * DIGIT_SIZE}`} />
            <Stat label="Smaller by" value={k ? `${Math.round((DIGIT_SIZE * DIGIT_SIZE) / k)}×` : "–"} />
          </dl>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {k === 0
              ? "With no components, every digit is rebuilt as the average digit: a blur that's a little of everything."
              : k <= 3
                ? "A few components already pick out the rough shape: which way the strokes lean, a loop or a line."
                : k <= 15
                  ? "Now it's clearly the right digit. Each extra component adds a finer correction."
                  : "Most of the detail is back. The rest is mostly the pen wobble that's different in every drawing."}
          </p>
        </Surface>
      </div>
      <Surface variant="card" radius="2xl" className="space-y-3 p-4">
        <p className="text-sm text-foreground">
          The recipe: the average digit, plus a weight times each component. The weights are the {k ? `${k} ` : ""}numbers we store.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <div className="w-14 space-y-1 text-center">
            <PixelImage pixels={model.mean} label="The average of all training digits" />
            <span>average</span>
          </div>
          {model.components.slice(0, SHOW).map((comp, i) => (
            <React.Fragment key={i}>
              <span className="font-mono text-foreground">{z[i] >= 0 ? "+" : "−"}</span>
              <div className={`w-14 space-y-1 text-center transition-opacity ${i < k ? "" : "opacity-30"}`}>
                <PixelImage pixels={comp} mode="signed" label={`Component ${i + 1}`} />
                <span className="font-mono tabular-nums">
                  {Math.abs(z[i]).toFixed(1)}× PC{i + 1}
                </span>
              </div>
            </React.Fragment>
          ))}
          <span className="font-mono text-foreground">+ …</span>
        </div>
        <Legend
          items={[
            [C.teal, "teal: the component adds ink here", "dot"],
            [C.amber, "amber: it takes ink away", "dot"],
          ]}
        />
      </Surface>
      <Surface variant="card" radius="2xl" className="space-y-2 p-3 sm:p-4">
        <ScreeChart explained={model.explained} keep={k} label={`Share of the digits' variance held by each of the first ${MAX_COMPONENTS} components, with the running total`} />
        <Legend
          items={[
            [C.teal, `components kept (${k})`, "dot"],
            [C.amber, `running total: ${pct(kept)} of the variance`, "line"],
          ]}
        />
      </Surface>
    </>
  );
};

// ---------------------------------------------------------------------------

const PcaVisualizer: React.FC = () => {
  // Spin the line
  const [angle, setAngle] = React.useState(10);
  const st = lineStats(angle);

  // Stepper
  const player = useAlgorithmPlayer(PCA_STEPS, { initialDelayMs: 900 });
  const step = player.current;
  const trail = step?.phase === "iterate" ? PCA_STEPS.slice(0, player.index).flatMap((s) => (s.phase === "iterate" && s.v ? [s.v] : [])) : [];

  // Scaling
  const [standard, setStandard] = React.useState(false);
  const model = standard ? SCORE_PCA.standard : SCORE_PCA.raw;
  const points = STUDENTS.map((s) => project(model, s.scores, 2) as [number, number]);
  const pc2Up = model.components[1][3] > 0 ? "more humanities" : "more science";

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={pcaFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
        <DataFitCard page="pca" />
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="pca-spin-title" className="space-y-4">
        <SectionTitle id="pca-spin-title" kicker="Start here" title="Spin the line">
          <p>
            Forty people's height and arm span. The two go together, so the points lie along a slanted band. Suppose you could keep only one number
            per person. Pick a line through the average (the cross) and drop every point onto it: the amber shadows are what you keep, the red drops
            are what you lose. Turn the line and find the angle that keeps the most.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <BodyPlot angle={angle} />
            <Legend
              items={[
                [C.fg, "a person (height across, span up, in cm)", "dot"],
                [C.amber, "their shadow on the line", "dot"],
                [C.red, "what's lost", "line"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="pca-angle" label="Angle of the line" value={angle} min={0} max={179} step={1} onChange={setAngle} shown={`${angle}°`} />
            <Button variant="outline" size="sm" className="self-start" onClick={() => setAngle(Math.round(PC1_ANGLE))}>
              Snap to the best angle
            </Button>
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Spread kept (cm²)" value={st.along.toFixed(1)} tone={C.teal} />
              <Stat label="Lost (cm²)" value={st.across.toFixed(1)} tone={C.redText} />
            </dl>
            <div className="space-y-1">
              <div className="flex h-3 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
                <span className="h-full transition-all duration-200" style={{ width: pct(st.along / st.total, 2), background: C.teal }} />
                <span className="h-full transition-all duration-200" style={{ width: pct(st.across / st.total, 2), background: C.red }} />
              </div>
              <p className="text-xs text-muted-foreground">
                {pct(st.along / st.total)} kept of a total {st.total.toFixed(1)} cm², which never changes
              </p>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {Math.abs(angle - PC1_ANGLE) < 1
                ? `That's it: at ${PC1_ANGLE.toFixed(1)}° the line keeps ${pct(EIG.values[0] / TOTAL)}. This direction is the first principal component, PC1.`
                : Math.abs(angle - PC1_ANGLE - 90) < 10 || Math.abs(angle - PC1_ANGLE + 90) < 10
                  ? "Across the band: nearly everything is lost. This is the worst direction, and it's PC2."
                  : "Keep turning: the best angle makes the red drops as short as possible."}
            </p>
          </Surface>
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <SpreadChart angle={angle} />
            <Legend
              items={[
                [C.teal, "spread kept along the line", "line"],
                [C.red, "lost across it", "line"],
              ]}
            />
            <p className="text-xs text-muted-foreground">x: the line's angle in degrees</p>
          </Surface>
          <Surface variant="card" radius="2xl" className="space-y-2 p-4">
            <h3 className="font-semibold text-foreground">Two ways to say the same thing</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Each point's distance from the average splits into a part along the line and a part across it, and by Pythagoras along² + across² is
              fixed. So the line that <span style={{ color: C.teal }}>keeps the most spread</span> is also the one that{" "}
              <span style={{ color: C.redText }}>loses the least</span>. PCA is both: maximum variance, and minimum reconstruction error.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="pca-step-title" className="space-y-4">
        <SectionTitle id="pca-step-title" kicker="How a computer finds it" title="Step through PCA">
          <p>
            Turning a slider works in 2-D, not with hundreds of features. The real recipe: centre the data, build the covariance matrix, and find
            its eigenvectors. Power iteration is the simplest way: start with any arrow and keep multiplying it by the covariance matrix. Each
            multiplication stretches it most along the direction of most spread, so the arrow swings round to PC1.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <BodyPlot step={step ?? PCA_STEPS[0]} trail={trail} />
            <Legend
              items={[
                [C.amber, "power iteration's arrow", "line"],
                [C.teal, "PC1", "line"],
                [C.violet, "PC2", "line"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <div className="min-h-[7.5rem] space-y-2">
              <p className="text-xs text-muted-foreground">Covariance matrix (cm²)</p>
              {step?.cov ? (
                <div className="grid w-fit grid-cols-[auto_auto_auto] gap-x-3 gap-y-1 font-mono text-sm tabular-nums">
                  <span />
                  <span className="text-xs text-muted-foreground">height</span>
                  <span className="text-xs text-muted-foreground">span</span>
                  <span className="text-xs text-muted-foreground">height</span>
                  <span className="text-foreground">{step.cov[0][0].toFixed(1)}</span>
                  <span className="text-foreground">{step.cov[0][1].toFixed(1)}</span>
                  <span className="text-xs text-muted-foreground">span</span>
                  <span className="text-foreground">{step.cov[1][0].toFixed(1)}</span>
                  <span className="text-foreground">{step.cov[1][1].toFixed(1)}</span>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Not built yet.</p>
              )}
              {step?.found.length ? (
                <p className="text-xs text-muted-foreground">
                  {step.found.map((f, i) => (
                    <span key={i} className="mr-3" style={{ color: i ? C.violet : C.teal }}>
                      PC{i + 1}: λ = {f.value.toFixed(1)} ({pct(f.value / TOTAL, 1)})
                    </span>
                  ))}
                </p>
              ) : step?.phase === "iterate" ? (
                <p className="text-xs text-muted-foreground">
                  iteration {step.iteration}: arrow at {angleOf(step.v!).toFixed(1)}°
                </p>
              ) : null}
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
              maxDelayMs={2500}
              stepMs={50}
              stepIndex={player.index}
              stepCount={player.stepCount}
            />
            <p className="min-h-[5.5rem] text-sm text-foreground" aria-live="polite">
              {step ? step.explanation : "Press Start to run PCA on the height and arm-span data, one step at a time."}
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="pca-scale-title" className="space-y-4">
        <SectionTitle id="pca-scale-title" kicker="Six features, two that matter" title="Scale your features first">
          <p>
            {STUDENTS.length} students, six results: Maths, Physics, Chemistry, English and History out of 100, plus reading pace in words per
            minute. Underneath, three things drive them: being a strong student overall, a knack for science, a knack for humanities. Can PCA find
            that? Only if the features are on the same scale.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <ScoreMap points={points} groups={STUDENTS.map((s) => s.leaning)} xLabel={standard ? "PC1: stronger overall" : "PC1: mostly reading"} yLabel={`PC2: ${pc2Up}`} />
            <Legend
              items={[
                [C.teal, "better at science", "dot"],
                [C.violet, "better at humanities", "dot"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented
              label="Features"
              value={standard ? "s" : "r"}
              onChange={(v) => setStandard(v === "s")}
              options={[
                { value: "r", label: "Raw units" },
                { value: "s", label: "Standardised" },
              ]}
            />
            <LoadingBars names={SUBJECTS} weights={model.components[0]} title={`PC1 weights (${pct(model.explained[0])} of the variance)`} tone={C.teal} />
            <LoadingBars names={SUBJECTS} weights={model.components[1]} title={`PC2 weights (${pct(model.explained[1])})`} tone={C.teal} />
            <p className="text-sm leading-relaxed text-muted-foreground">
              {standard
                ? "Standardised, every feature has variance 1. PC1 weighs all six about equally: overall strength. PC2 sets science against humanities, and the two groups of students separate. Two components hold almost everything."
                : "Raw, reading pace varies by dozens of words a minute while marks vary by a few points, so it has by far the biggest variance and PC1 is almost pure reading. The structure we wanted is buried."}
            </p>
          </Surface>
        </div>
        <Surface variant="card" radius="2xl" className="space-y-2 p-3 sm:p-4">
          <ScreeChart explained={model.explained} keep={2} height={190} label="Share of the variance held by each of the six components, with the running total" />
          <Legend
            items={[
              [C.teal, "the two components plotted above", "dot"],
              [C.amber, `running total: ${pct(model.explained[0] + model.explained[1])} after two`, "line"],
            ]}
          />
          <p className="text-xs text-muted-foreground">
            This is a scree plot. Keep components up to the “elbow”, or until the running total passes a target such as 90%. Standardised PCA is the
            same as PCA on the correlation matrix.
          </p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="pca-digits-title" className="space-y-4">
        <SectionTitle id="pca-digits-title" kicker="Hundreds of features" title="Rebuild a digit from a few numbers">
          <p>
            Each picture is 16 × 16 = 256 pixels, so 256 features. PCA on 300 drawn digits finds the components; each one is itself a picture, a
            pattern of ink to add or remove. Store just the first few weights per digit and rebuild it from them. Slide to see how few you need.
          </p>
        </SectionTitle>
        <DigitsSection />
        <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
          Handwritten digits are also the classic first dataset for convolutional neural networks (CNNs), but the two do different jobs. PCA only
          compresses: it squeezes each picture into a few numbers and rebuilds it, without ever learning which digit it is. A CNN learns to recognise
          the digit, by finding strokes and shapes wherever they appear in the picture. A common pipeline does both: PCA first to shrink the
          pixels, then a classifier on the few numbers that are left.
        </p>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="pca-catch-title" className="space-y-4">
        <SectionTitle id="pca-catch-title" kicker="Know its limits" title="The catch, and where PCA is used" />
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {[
            ["Straight lines only", "PCA finds flat directions. Data on a curved surface (a rolled-up sheet, a circle) gets squashed badly. Non-linear methods like t-SNE, UMAP or autoencoders handle curves.", null, null],
            ["Variance isn't usefulness", "PCA never looks at labels. The direction that separates two classes can have little variance and be the first one thrown away. LDA, its supervised cousin, looks for separation instead.", null, null],
            ["Hard to read, easy to pull", "Each component mixes every feature, so it can be hard to explain. And variance is about squares, so a few outliers can drag a component toward themselves.", null, null],
            ["Where you'll meet it", "Plotting high-dimensional data, such as embeddings, in 2-D; shrinking features before KNN or a model; removing noise; and as the first look at any new dataset.", "/visualize/embeddings", "Embeddings"],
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
        <p className="text-xs leading-relaxed text-muted-foreground">
          In practice libraries compute PCA with the singular value decomposition (SVD) of the centred data instead of building the covariance matrix:
          same components, more accurate. See also{" "}
          <a href="/visualize/knn" className="text-primary underline-offset-2 hover:underline">
            KNN and the curse of dimensionality →
          </a>
        </p>
      </section>

      <PcaMath />

      <Resources id="pca-res-title" items={RESOURCES} />

      <div id="pca-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={pcaGuide} activeStageId={step ? pcaGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default PcaVisualizer;
