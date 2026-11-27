// Overfitting & Regularisation: underfit vs overfit, training vs validation
// error, bias and variance, more data, L2/L1 penalties, k-fold
// cross-validation, the other tools, and the maths of the penalty.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { overfittingGuide, overfittingGuideStepFor } from "../../lib/guides/mlGuides";
import {
  biasVariance,
  buildCvSteps,
  CV_DATA,
  CV_DEGREES,
  CV_K,
  errorByDegree,
  fitLasso,
  fitRidge,
  lambdaAt,
  MAX_DEGREE,
  mse,
  NOISE,
  sample,
  TRAIN,
  VALID,
} from "../../lib/ml/overfitting";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { overfitFigures } from "./figures/overfitFigures";
import { SectionTitle } from "./mathBlocks";
import OverfitMath from "./overfit/OverfitMath";
import { CoefBars, CurvePlot, CvTable, FOLD_COLOR, FoldStrip, LogChart } from "./overfit/OverfitParts";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures, Segmented, Stat } from "./shared";

const JUMPS: [string, string][] = [
  ["#of-fit-title", "Under vs overfit"],
  ["#of-curve-title", "Two errors"],
  ["#of-bv-title", "Bias & variance"],
  ["#of-data-title", "More data"],
  ["#of-reg-title", "Regularisation"],
  ["#of-cv-title", "Cross-validation"],
  ["#of-tools-title", "Other tools"],
  ["#of-math-title", "The maths"],
  ["#of-res-title", "Resources"],
  ["#of-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "Overfitting",
    source: "Google Machine Learning Crash Course",
    url: "https://developers.google.com/machine-learning/crash-course/overfitting",
    kind: "course",
    note: "Training, validation and test sets, loss curves, and L2 regularisation, with short exercises.",
  },
  {
    title: "Machine Learning Fundamentals: Bias and Variance",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=EuBBz3bI-aA",
    kind: "video",
    note: "Six minutes on why a model that nails the training data can still be the worse one.",
  },
  {
    title: "Ridge (L2) and Lasso (L1) Regression",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=Q81RR3yKn30",
    kind: "video",
    note: "Part 1 of a short series on the two penalties. Part 2 (Lasso) shows why L1 removes features.",
  },
  {
    title: "Machine Learning Fundamentals: Cross Validation",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=fSytzGwwBVw",
    kind: "video",
    note: "k-fold cross-validation drawn out, in about six minutes.",
  },
  {
    title: "Underfitting vs. Overfitting",
    source: "scikit-learn examples",
    url: "https://scikit-learn.org/stable/auto_examples/model_selection/plot_underfitting_overfitting.html",
    kind: "docs",
    note: "The same cosine curve and polynomials as this page, in about 30 lines of Python you can run.",
  },
  {
    title: "Cross-validation: evaluating estimator performance",
    source: "scikit-learn user guide",
    url: "https://scikit-learn.org/stable/modules/cross_validation.html",
    kind: "docs",
    note: "k-fold, stratified and time-series splits, and how to keep a test set honest.",
  },
  {
    title: "An Introduction to Statistical Learning, chapters 2, 5 and 6",
    source: "James, Witten, Hastie & Tibshirani",
    url: "https://www.statlearning.com/",
    kind: "book",
    note: "The bias–variance trade-off, resampling and shrinkage (ridge and lasso), with Python labs. Free PDF.",
  },
  {
    title: "Regularization for Deep Learning",
    source: "Goodfellow, Bengio & Courville, Deep Learning",
    url: "https://www.deeplearningbook.org/contents/regularization.html",
    kind: "book",
    note: "The neural-network toolbox: weight decay, early stopping, data augmentation, dropout and more.",
  },
  {
    title: "Dropout: A Simple Way to Prevent Neural Networks from Overfitting",
    source: "Srivastava et al., JMLR 2014",
    url: "https://jmlr.org/papers/v15/srivastava14a.html",
    kind: "paper",
    note: "The paper behind the most widely used regularisation trick in deep learning.",
  },
  {
    title: "Deep Double Descent",
    source: "Nakkiran et al., 2019",
    url: "https://arxiv.org/abs/1912.02292",
    kind: "paper",
    note: "Why very large neural networks can get better again past the overfitting peak. The modern twist on this page's U-curve.",
  },
];

const FLOOR = +(NOISE * NOISE).toFixed(4);
const ERRORS = errorByDegree();
const BV = Object.fromEntries([1, 3, 12].map((d) => [d, biasVariance(d)])) as Record<number, ReturnType<typeof biasVariance>>;
const LAMBDA_POS = Array.from({ length: 21 }, (_, i) => i * 5);
const REG_DEGREE = 12;
const LAMBDA_CURVES = {
  l2: LAMBDA_POS.map((pos) => fitRidge(TRAIN, REG_DEGREE, lambdaAt(pos))),
  l1: LAMBDA_POS.map((pos) => (pos === 0 ? fitRidge(TRAIN, REG_DEGREE) : fitLasso(TRAIN, REG_DEGREE, lambdaAt(pos)))),
};

const err = (v: number) => (v >= 1000 ? v.toExponential(1) : v >= 10 ? v.toFixed(0) : v.toFixed(3));
const fmtLambda = (l: number) => (l === 0 ? "0" : l >= 1 ? l.toFixed(l >= 10 ? 0 : 1) : `10${superscript(Math.round(Math.log10(l)))}`);
function superscript(n: number) {
  const map: Record<string, string> = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
  return String(n)
    .split("")
    .map((ch) => map[ch])
    .join("");
}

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

const Legend: React.FC<{ items: [string, string, ("dot" | "ring" | "line" | "dash")?][] }> = ({ items }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
    {items.map(([tone, label, shape = "dot"]) => (
      <span key={label} className="flex items-center gap-1.5">
        {shape === "line" ? (
          <span className="h-0.5 w-4 rounded" style={{ background: tone }} />
        ) : shape === "dash" ? (
          <span className="w-4 border-t-2 border-dashed" style={{ borderColor: tone }} />
        ) : shape === "ring" ? (
          <span className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: tone }} />
        ) : (
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: tone }} />
        )}
        {label}
      </span>
    ))}
  </div>
);

const verdict = (d: number) =>
  d <= 1
    ? "Underfitting: too stiff to follow the curve. Both errors are high, and more training won't help. This is high bias."
    : d <= 6
      ? "About right: it follows the real pattern and ignores most of the noise. Validation error is near its lowest."
      : d <= 10
        ? "Starting to overfit: training error keeps falling, but the curve has begun bending toward individual noisy points."
        : "Overfitting: the curve threads through the training points and swings wildly between and beyond them. This is high variance.";

const OverfittingVisualizer: React.FC = () => {
  // Under vs overfit
  const [degree, setDegree] = React.useState(3);
  const [showValid, setShowValid] = React.useState(false);
  const fit = fitRidge(TRAIN, degree);
  const e = ERRORS[degree];

  // Bias & variance
  const [bvDeg, setBvDeg] = React.useState(3);
  const bv = BV[bvDeg];

  // More data
  const [n, setN] = React.useState(15);
  const more = React.useMemo(() => sample(40, n), [n]);
  const moreFit = fitRidge(more, REG_DEGREE);

  // Regularisation
  const [penalty, setPenalty] = React.useState<"l2" | "l1">("l2");
  const [lpos, setLpos] = React.useState(0);
  const lIndex = lpos / 5;
  const regFit = LAMBDA_CURVES[penalty][lIndex];
  const lambda = lambdaAt(lpos);

  // Cross-validation
  const steps = React.useMemo(() => buildCvSteps(), []);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 600 });
  const step = player.current;
  const dIndex = step?.degree !== undefined ? CV_DEGREES.indexOf(step.degree) : undefined;

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={overfitFigures} />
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
      <section aria-labelledby="of-fit-title" className="space-y-4">
        <SectionTitle id="of-fit-title" kicker="Start here" title="Underfitting, a good fit, overfitting">
          <p>
            Fifteen training points, measured with noise from a smooth curve (dashed). We fit polynomials: degree 1 is a straight line, and each extra
            degree lets the curve bend once more. The goal isn't to hit the training points. It's to predict new points from the same curve. Turn on the
            validation points (fresh data the model never trains on) to see how each fit really does.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <CurvePlot train={TRAIN} valid={showValid ? VALID : undefined} fit={fit} label={`A degree-${degree} polynomial fitted to 15 training points`} />
            <Legend
              items={[
                [C.teal, "training points"],
                ...(showValid ? ([[C.amber, "validation points", "ring"]] as [string, string, "ring"][]) : []),
                [C.violet, `degree-${degree} fit`, "line"],
                [C.muted, "the real curve", "dash"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="of-degree" label="Polynomial degree" value={degree} min={0} max={MAX_DEGREE} step={1} onChange={setDegree} shown={degree} />
            <Segmented
              label="Validation points"
              value={showValid ? "on" : "off"}
              onChange={(v) => setShowValid(v === "on")}
              options={[
                { value: "off", label: "Hidden" },
                { value: "on", label: "Shown" },
              ]}
            />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Training error" value={err(e.train)} tone={C.teal} />
              <Stat label="Validation error" value={err(e.valid)} tone={e.valid > 0.2 ? C.redText : C.amber} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">{verdict(degree)}</p>
            <p className="text-xs text-muted-foreground">
              Errors are mean squared error. The noise alone costs {FLOOR}, so no model can reliably beat about {FLOOR} on new data.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="of-curve-title" className="space-y-4">
        <SectionTitle id="of-curve-title" kicker="The central picture" title="Training error lies, validation error doesn't">
          <p>
            Every degree from 0 to {MAX_DEGREE}, on a log scale. Training error can only go down as the model gets more flexible: at degree 14 there
            are 15 coefficients for 15 points, and it passes through every one (error 0). Validation error falls, bottoms out, then explodes. Choose the
            model at the bottom of the validation curve, never by training error.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-2 p-3 sm:p-4">
          <div className="mx-auto max-w-3xl">
            <LogChart
              series={[
                { label: "training", tone: C.teal, values: ERRORS.map((x) => x.train) },
                { label: "validation", tone: C.amber, values: ERRORS.map((x) => x.valid) },
              ]}
              xLabels={ERRORS.map((x) => String(x.degree))}
              marker={degree}
              floor={{ value: FLOOR, label: "noise floor" }}
              yRange={[1e-4, 1e4]}
              xTitle="polynomial degree"
              label="Training and validation error for every degree"
            />
            <Legend
              items={[
                [C.teal, "training error", "line"],
                [C.amber, "validation error", "line"],
                [C.green, `noise floor (${FLOOR})`, "dash"],
              ]}
            />
          </div>
          <p className="text-center text-xs text-muted-foreground">The dashed marker follows the degree slider above.</p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="of-bv-title" className="space-y-4">
        <SectionTitle id="of-bv-title" kicker="Two ways to be wrong" title="Bias and variance">
          <p>
            Imagine collecting the 15 points again, and again: 20 different training sets from the same curve. Fit the same degree to each (thin
            violet lines). <span className="text-foreground">Bias</span> is how far their average (thick amber) is from the truth: being wrong in the
            same way every time. <span className="text-foreground">Variance</span> is how much they disagree with each other: being wrong in a
            different way every time. Expected error on new data is bias² + variance + noise.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <CurvePlot train={[]} ghosts={bv.fits} mean={bv.mean} label={`20 degree-${bvDeg} fits to 20 different training sets, and their average`} />
            <Legend
              items={[
                [C.violet, "one fit per training set", "line"],
                [C.amber, "their average", "line"],
                [C.muted, "the real curve", "dash"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented
              label="Degree"
              value={bvDeg}
              onChange={setBvDeg}
              options={[
                { value: 1, label: "1 (stiff)" },
                { value: 3, label: "3" },
                { value: 12, label: "12 (flexible)" },
              ]}
            />
            <dl className="grid grid-cols-3 gap-2">
              <Stat label="Bias²" value={err(bv.bias2)} tone={bv.bias2 > bv.variance ? C.redText : undefined} />
              <Stat label="Variance" value={err(bv.variance)} tone={bv.variance > bv.bias2 ? C.redText : undefined} />
              <Stat label="Noise" value={err(bv.noise)} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {bvDeg === 1
                ? "Every line agrees with the others (low variance), and every one misses the curve the same way (high bias). More data won't fix this; a more flexible model will."
                : bvDeg === 3
                  ? "The fits hug the truth and mostly agree. Both bias and variance are small: the sweet spot."
                  : "On average the fits are close to the truth (low bias), but any single one swings wildly depending on which 15 points it got (huge variance). The lines run off the chart."}
            </p>
            <p className="text-xs text-muted-foreground">More flexibility trades bias for variance. The best model balances the two.</p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="of-data-title" className="space-y-4">
        <SectionTitle id="of-data-title" kicker="The best cure" title="More data">
          <p>
            Overfitting is a flexible model with too little data to pin it down. Keep the degree-{REG_DEGREE} model and give it more points. With 15 it
            can almost thread every point; with a few hundred, the noise averages out and there's nothing left for the wiggles to grab.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 p-3 sm:p-4">
            <CurvePlot train={more} fit={moreFit} label={`A degree-${REG_DEGREE} fit to ${n} training points`} />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="of-n" label="Training points" value={n} min={15} max={200} step={5} onChange={setN} shown={n} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Training error" value={err(mse(moreFit, more))} tone={C.teal} />
              <Stat label="Validation error" value={err(mse(moreFit, VALID))} tone={mse(moreFit, VALID) > 0.2 ? C.redText : C.amber} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Notice the training error goes <span className="text-foreground">up</span> as data is added: it's harder to memorise 200 points than 15.
              That's healthy. The two errors meeting near the noise floor is what a well-fitted model looks like.
            </p>
            <p className="text-xs text-muted-foreground">When more data isn't available, the next sections are the alternatives.</p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="of-reg-title" className="space-y-4">
        <SectionTitle id="of-reg-title" kicker="Keep the model, tame it" title="Regularisation: a price on big weights">
          <p>
            Back to 15 points and degree {REG_DEGREE}. The wild curve needs huge weights that cancel each other out. Regularisation adds their size to
            the loss, so the model only keeps a big weight if it really pays for itself. <span className="text-foreground">L2 (ridge)</span> charges
            λ·Σw² and shrinks all weights smoothly. <span className="text-foreground">L1 (lasso)</span> charges λ·Σ|w| and sets many of them to
            exactly 0, which also picks features for you.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-3 sm:p-4">
            <CurvePlot train={TRAIN} valid={VALID} fit={regFit} label={`Degree ${REG_DEGREE} with ${penalty.toUpperCase()} penalty λ = ${lambda.toExponential(0)}`} />
            <div>
              <p className="mb-1 text-xs text-muted-foreground">The {REG_DEGREE + 1} weights (log scale; w₀ is the intercept and is never penalised)</p>
              <CoefBars coef={regFit.coef} />
            </div>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented
              label="Penalty"
              value={penalty}
              onChange={setPenalty}
              options={[
                { value: "l2", label: "L2 (ridge)" },
                { value: "l1", label: "L1 (lasso)" },
              ]}
            />
            <LabeledSlider id="of-lambda" label="Strength λ" value={lpos} min={0} max={100} step={5} onChange={setLpos} shown={fmtLambda(lambda)} />
            <dl className="grid grid-cols-3 gap-2">
              <Stat label="Train error" value={err(mse(regFit, TRAIN))} tone={C.teal} />
              <Stat label="Validation" value={err(mse(regFit, VALID))} tone={mse(regFit, VALID) > 0.2 ? C.redText : C.amber} />
              <Stat label="Zero weights" value={regFit.coef.slice(1).filter((c) => c === 0).length} />
            </dl>
            <LogChart
              series={[{ label: "validation", tone: C.amber, values: LAMBDA_CURVES[penalty].map((f) => mse(f, VALID)) }]}
              xLabels={LAMBDA_POS.map((p) => fmtLambda(lambdaAt(p)))}
              labelEvery={4}
              marker={lIndex}
              floor={{ value: FLOOR, label: "noise floor" }}
              yRange={[1e-2, 1e2]}
              width={340}
              height={230}
              xTitle="validation error by λ"
              label="Validation error for every penalty strength"
            />
            <p className="text-sm leading-relaxed text-muted-foreground">
              {lpos === 0
                ? "No penalty: the weights run into the hundreds and the curve swings off the chart."
                : mse(regFit, VALID) < 0.07
                  ? "Just right: the swings are gone, the curve follows the truth, validation error is near the floor."
                  : lpos >= 80
                    ? "Too strong: every weight is crushed toward 0 and the curve flattens. Overfitting has turned into underfitting."
                    : "Getting there. Keep sliding and watch the weights shrink."}
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="of-cv-title" className="space-y-4">
        <SectionTitle id="of-cv-title" kicker="Watch it choose" title="Cross-validation: choosing without cheating">
          <p>
            One validation set wastes data and can be lucky or unlucky. k-fold cross-validation splits the data into {CV_K} folds; each fold takes a
            turn as the validation set while the model trains on the rest. Average the {CV_K} scores and every point has been used for both training
            and checking. Step through it choosing the degree for {CV_DATA.length} points.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-3 sm:p-4">
            <FoldStrip folds={step?.folds ?? steps[0].folds} heldOut={step?.phase === "fold" ? step.heldOut : undefined} />
            <CurvePlot
              train={CV_DATA}
              fit={step?.fit ?? null}
              highlight={step?.phase === "fold" ? (i) => step.folds[i] === step.heldOut : undefined}
              pointColor={(i) => FOLD_COLOR[steps[0].folds[i]]}
              label={step?.phase === "fold" ? `Degree ${step.degree} trained without fold ${step.heldOut! + 1}; that fold's points are enlarged` : "The cross-validation data"}
              height={300}
            />
            <p className="text-xs text-muted-foreground">Points are coloured by fold. Enlarged: the held-out fold, which the curve was trained without.</p>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <CvTable
              degrees={CV_DEGREES}
              scores={step?.scores ?? steps[0].scores}
              means={step?.means ?? steps[0].means}
              current={dIndex !== undefined && step?.phase !== "pick" ? { d: dIndex, k: step?.phase === "fold" ? step.heldOut : undefined } : undefined}
              best={step?.best}
            />
            <VisualizerControls
              status={player.status}
              onPlay={player.play}
              onPause={player.pause}
              onReset={player.reset}
              onStepForward={player.stepForward}
              onStepBack={player.stepBack}
              delayMs={player.delayMs}
              onDelayChange={player.setDelayMs}
              minDelayMs={100}
              maxDelayMs={2000}
              stepMs={100}
              stepIndex={player.index}
              stepCount={player.stepCount}
            />
            <p className="min-h-[4.5rem] text-sm text-foreground" aria-live="polite">
              {step ? step.explanation : `Press Start to run ${CV_K}-fold cross-validation over ${CV_DEGREES.length} degrees: ${CV_DEGREES.length * CV_K} fits in all.`}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              And keep a separate <span className="text-foreground">test set</span> locked away until the very end. Once you've used data to choose
              anything, its score is no longer an honest estimate.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="of-tools-title" className="space-y-4">
        <SectionTitle id="of-tools-title" kicker="The toolbox" title="Other ways to fight overfitting" />
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[
            ["Early stopping", "Train while watching validation loss, and stop (keeping the best weights) when it starts rising. Cheap and used almost everywhere in deep learning.", null, null],
            ["Dropout", "During training, randomly switch off a fraction of a neural network's neurons each step, so no neuron can rely on any one other. Turned off when predicting.", "/visualize/neuralNetwork", "Neural Network"],
            ["Data augmentation", "Make more training data from what you have: flip, crop and recolour images, or paraphrase text. The model sees variety, not repeats.", null, null],
            ["A simpler model", "Fewer features, a lower degree, a shallower tree. If a simple model does as well on validation, prefer it.", "/visualize/decisionTree", "Decision Tree"],
            ["Ensembles", "Average many models that overfit in different ways and their errors partly cancel: the variance drops.", "/visualize/randomForest", "Random Forest"],
            ["Watch the right numbers", "Accuracy can hide problems. On imbalanced data, judge validation results by precision, recall or AUC.", "/visualize/evaluationMetrics", "Evaluation Metrics"],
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

      <OverfitMath />

      <Resources id="of-res-title" items={RESOURCES} />

      <div id="of-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={overfittingGuide} activeStageId={step ? overfittingGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default OverfittingVisualizer;
