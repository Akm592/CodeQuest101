// Logistic Regression: why a straight line fails for yes/no answers, the
// sigmoid, log-loss, training a boundary by gradient descent, thresholds,
// reading the weights as odds, and the maths for one student.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { logisticRegressionGuide, logisticRegressionGuideStepFor } from "../../lib/guides/mlGuides";
import {
  accuracy,
  buildTrainSteps,
  countAt,
  DATASETS_2D,
  describeModel,
  features,
  fitNewton,
  KEEN,
  linearFit,
  logLoss,
  makePoints,
  type Dataset2Key,
  type Model,
  predict,
  STUDENTS,
  studentsXY,
  TRAIN_EPOCHS,
} from "../../lib/ml/logistic";
import { Button } from "../ui/button";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { logisticFigures } from "./figures/logisticFigures";
import LogisticMath from "./logistic/LogisticMath";
import { NEG, POS } from "./logistic/logisticColors";
import { LossCurves, ProbabilityMap, StudentPlot } from "./logistic/LogisticParts";
import { SectionTitle } from "./mathBlocks";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures, LossChart, Segmented, Stat } from "./shared";
import { DataFitCard } from "./DataFitCard";

const JUMPS: [string, string][] = [
  ["#lg-line-title", "Why not a line?"],
  ["#lg-sigmoid-title", "The sigmoid"],
  ["#lg-loss-title", "Log-loss"],
  ["#lg-train-title", "Watch it train"],
  ["#lg-threshold-title", "Threshold"],
  ["#lg-odds-title", "Reading the weights"],
  ["#lg-math-title", "The maths"],
  ["#lg-res-title", "Resources"],
  ["#lg-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "Logistic regression",
    source: "Google Machine Learning Crash Course",
    url: "https://developers.google.com/machine-learning/crash-course/logistic-regression",
    kind: "course",
    note: "A short, friendly lesson on the sigmoid, log-loss and regularisation, with exercises.",
  },
  {
    title: "StatQuest: Logistic Regression",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=yIYKR4sgzI8",
    kind: "video",
    note: "The clearest video introduction around: the S-curve, log-odds and how it's fitted, all drawn by hand.",
  },
  {
    title: "Logistic Regression and Text Classification",
    source: "Jurafsky & Martin, Speech and Language Processing",
    url: "https://web.stanford.edu/~jurafsky/slp3/4.pdf",
    kind: "book",
    note: "A free textbook chapter: the gradient derived step by step, softmax for many classes, and regularisation.",
  },
  {
    title: "CS229 lecture notes",
    source: "Stanford, Andrew Ng",
    url: "https://cs229.stanford.edu/main_notes.pdf",
    kind: "course",
    note: "The classic derivation from maximum likelihood, plus Newton's method, which libraries use instead of plain gradient descent.",
  },
  {
    title: "An Introduction to Statistical Learning, chapter 4",
    source: "James, Witten, Hastie & Tibshirani",
    url: "https://www.statlearning.com/",
    kind: "book",
    note: "The statistician's view: reading coefficients, confidence and comparing classifiers. Free PDF, with Python labs.",
  },
  {
    title: "LogisticRegression in scikit-learn",
    source: "scikit-learn user guide",
    url: "https://scikit-learn.org/stable/modules/linear_model.html#logistic-regression",
    kind: "docs",
    note: "How to use it for real: solvers, the C regularisation setting (on by default) and many classes.",
  },
];

const BASE = studentsXY(STUDENTS);
const BEST = fitNewton(BASE.X, BASE.y);
const THRESH_POINTS = makePoints("overlap");
const THRESH_MODEL = fitNewton(
  THRESH_POINTS.map((p) => features(p, false)),
  THRESH_POINTS.map((p) => p.label),
);
const THRESH_PROBS = THRESH_POINTS.map((p) => predict(THRESH_MODEL, features(p, false)));

const pct = (v: number) => `${Math.round(v * 100)}%`;
const hrs = (v: number) => `${v.toFixed(2)} h`;

const LabeledSlider: React.FC<{ id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; shown?: string; disabled?: boolean }> = ({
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
      <span className="font-mono text-sm tabular-nums text-foreground">{shown ?? value}</span>
    </div>
    <Slider id={id} value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} disabled={disabled} aria-label={label} />
  </div>
);

const Legend: React.FC<{ items: [string, string, string?][] }> = ({ items }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
    {items.map(([tone, label, shape]) => (
      <span key={label} className="flex items-center gap-1.5">
        {shape === "line" ? <span className="h-0.5 w-4 rounded" style={{ background: tone }} /> : shape === "ring" ? <span className="h-3 w-3 rounded-full border-2" style={{ borderColor: tone }} /> : <span className="h-2.5 w-2.5 rounded-full" style={{ background: tone }} />}
        {label}
      </span>
    ))}
  </div>
);

const LogisticRegressionVisualizer: React.FC = () => {
  // Why not a line
  const [keen, setKeen] = React.useState(false);
  const lineStudents = keen ? [...STUDENTS, ...KEEN] : STUDENTS;
  const lineXY = studentsXY(lineStudents);
  const lin = linearFit(lineStudents);
  const sig = fitNewton(lineXY.X, lineXY.y);
  const linAcc = lineStudents.filter((s) => (lin.slope * s.hours + lin.intercept >= 0.5 ? 1 : 0) === s.passed).length;
  const sigAcc = Math.round(accuracy(sig, lineXY.X, lineXY.y) * lineStudents.length);

  // Fit it yourself
  const [w, setW] = React.useState(0.6);
  const [b, setB] = React.useState(-2);
  const hand: Model = { w: [w], b };
  const handLoss = logLoss(hand, BASE.X, BASE.y);
  const bestLoss = logLoss(BEST, BASE.X, BASE.y);

  // Loss curves
  const [lp, setLp] = React.useState(0.2);

  // Training
  const [dataset, setDataset] = React.useState<Dataset2Key>("overlap");
  const [squares, setSquares] = React.useState(false);
  const useSquares = dataset === "ring" && squares;
  const points = React.useMemo(() => makePoints(dataset), [dataset]);
  const steps = React.useMemo(() => buildTrainSteps(points, useSquares), [points, useSquares]);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 350 });
  const step = player.current;
  const running = player.status === "running";

  // Threshold
  const [threshold, setThreshold] = React.useState(0.5);
  const counts = countAt(
    THRESH_PROBS,
    THRESH_POINTS.map((p) => p.label),
    threshold,
  );
  const precision = counts.tp + counts.fp ? counts.tp / (counts.tp + counts.fp) : null;
  const recall = counts.tp / (counts.tp + counts.fn);

  // Odds
  const [hours, setHours] = React.useState(5);
  const z = BEST.w[0] * hours + BEST.b;
  const odds = Math.exp(z);
  const p = predict(BEST, [hours]);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={logisticFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
        <DataFitCard page="logisticRegression" />
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lg-line-title" className="space-y-4">
        <SectionTitle id="lg-line-title" kicker="Start here" title="Why not just fit a straight line?">
          <p>
            Sixteen students: how many hours each one studied, and whether they passed (1) or failed (0). We want the chance that a new student
            passes. Linear regression would draw a straight line through the 0s and 1s, and call “above 0.5” a pass. Look at what goes wrong,
            then add three keen students who studied 16–20 hours. They passed, as anyone would expect.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <StudentPlot students={lineStudents} xMax={keen ? 21 : 10} line={lin} model={sig} label="Students at 0 (failed) or 1 (passed) by hours studied, with a straight line and a sigmoid fitted to them" />
            <Legend
              items={[
                [POS, "passed"],
                [NEG, "failed"],
                [C.red, "straight line (linear regression)", "line"],
                [C.violet, "sigmoid (logistic regression)", "line"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-3 p-4">
            <Segmented
              label="Students"
              value={keen ? "keen" : "base"}
              onChange={(v) => setKeen(v === "keen")}
              options={[
                { value: "base", label: "16 students" },
                { value: "keen", label: "+ 3 keen ones" },
              ]}
            />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Line says pass from" value={hrs((0.5 - lin.intercept) / lin.slope)} tone={C.redText} />
              <Stat label="Sigmoid says pass from" value={hrs(-sig.b / sig.w[0])} tone={C.violet} />
              <Stat label="Line: correct" value={`${linAcc} / ${lineStudents.length}`} />
              <Stat label="Sigmoid: correct" value={`${sigAcc} / ${lineStudents.length}`} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {keen ? (
                <>
                  The keen students are far from the line, and squared error hates big gaps, so the line flattens to reach them. Its 0.5 point
                  slides past {hrs((0.5 - lin.intercept) / lin.slope)} and two passing students are now called fails. Even 9 hours of study only
                  gets a “probability” of {(lin.intercept + 9 * lin.slope).toFixed(2)}. The sigmoid can't be pulled like that: it is already near 1
                  out there, so those points cost it almost nothing.
                </>
              ) : (
                <>
                  The line goes below 0 for students who barely studied ({lin.intercept.toFixed(2)} at 0 hours) and above 1 for the keenest (
                  {(lin.intercept + 10 * lin.slope).toFixed(2)} at 10 hours). Neither is a probability. The sigmoid bends to stay between 0 and 1.
                </>
              )}
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lg-sigmoid-title" className="space-y-4">
        <SectionTitle id="lg-sigmoid-title" kicker="The model" title="The sigmoid: a score squashed into 0 to 1">
          <p>
            Logistic regression keeps the straight-line score z = w × hours + b, then passes it through the sigmoid σ(z) = 1 / (1 + e^(−z)). Big
            positive scores give nearly 1, big negative scores nearly 0, and a score of 0 gives exactly 0.5. Move the sliders: w sets how steep the
            S is, b slides it left and right. The red bars are each student's miss, and thicker means it costs more.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 p-3 sm:p-4">
            <StudentPlot students={STUDENTS} xMax={10} model={hand} gaps label={`A sigmoid with w = ${w} and b = ${b} over the students; log-loss ${handLoss.toFixed(3)}`} />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="lg-w" label="Weight w (steepness)" value={w} min={-1} max={3} step={0.05} onChange={setW} shown={w.toFixed(2)} />
            <LabeledSlider id="lg-b" label="Bias b (shift)" value={b} min={-14} max={4} step={0.1} onChange={setB} shown={b.toFixed(1)} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Your log-loss" value={handLoss.toFixed(3)} tone={handLoss - bestLoss < 0.01 ? C.green : undefined} />
              <Stat label="Best possible" value={bestLoss.toFixed(3)} />
              <Stat label="50% point" value={Math.abs(w) > 1e-6 ? hrs(-b / w) : "none"} />
              <Stat label="Correct" value={`${Math.round(accuracy(hand, BASE.X, BASE.y) * STUDENTS.length)} / ${STUDENTS.length}`} />
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  setW(+BEST.w[0].toFixed(2));
                  setB(+BEST.b.toFixed(1));
                }}
              >
                Best fit
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setW(0.6);
                  setB(-2);
                }}
              >
                Reset
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Try w = 0: the curve goes flat and says the same thing for everyone. Try a negative w: more study now means less chance of passing,
              and the loss shoots up.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lg-loss-title" className="space-y-4">
        <SectionTitle id="lg-loss-title" kicker="Measuring mistakes" title="Log-loss: confident and wrong costs the most">
          <p>
            For each student, look at the probability the model gave to what actually happened, and take −ln of it. Right and sure (p near 1):
            almost free. Unsure (0.5): 0.69. Sure and wrong: huge, and it has no ceiling. Squared error, by comparison, never charges more than 1,
            so it barely notices a model that is badly overconfident. Log-loss also gives a bowl-shaped loss with no false valleys, so gradient
            descent can't get stuck.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <LossCurves p={lp} />
            <Legend
              items={[
                [C.violet, "log-loss −ln p", "line"],
                [C.muted, "squared error (1 − p)²", "line"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <p className="text-sm text-foreground">A student who passed. The model said their chance of passing was:</p>
            <LabeledSlider id="lg-p" label="Predicted p" value={lp} min={0.01} max={0.99} step={0.01} onChange={setLp} shown={lp.toFixed(2)} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Log-loss −ln p" value={(-Math.log(lp)).toFixed(3)} tone={C.violet} />
              <Stat label="Squared error (1 − p)²" value={((1 - lp) ** 2).toFixed(3)} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {lp < 0.1
                ? "Almost certain they'd fail, and they passed. Log-loss is several times the squared error here, and it keeps climbing as p goes toward 0."
                : lp < 0.5
                  ? "Wrong side of 0.5. Log-loss charges noticeably more than squared error."
                  : lp < 0.9
                    ? "Right side of 0.5 but not sure. Both losses are small; log-loss still nudges the model to be surer."
                    : "Right and confident: both losses are nearly zero."}
            </p>
            <p className="font-mono text-xs text-foreground">loss = −[y ln p + (1 − y) ln(1 − p)]</p>
            <p className="text-xs text-muted-foreground">With y = 1 only the first half counts, −ln p; with y = 0 only the second, −ln(1 − p).</p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lg-train-title" className="space-y-4">
        <SectionTitle id="lg-train-title" kicker="Watch it learn" title="Training a decision boundary">
          <p>
            Now two features (say, hours studied and hours slept) and two classes. Each epoch, the model predicts a probability for every point,
            averages the gradient (p − y) × feature and takes one step. The shading is the model's probability; the line is where it's exactly 0.5.
            Points it gets wrong are ringed in red.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <ProbabilityMap points={points} model={step?.model ?? null} squares={useSquares} label={step ? `Epoch ${step.epoch}: probability shading and boundary over the training points` : "The training points, before training"} />
            <Legend
              items={[
                [POS, "class 1"],
                [NEG, "class 0"],
                [C.fg, "p = 0.5", "line"],
                [C.red, "misclassified", "ring"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented label="Data" value={dataset} onChange={setDataset} disabled={running} options={(Object.keys(DATASETS_2D) as Dataset2Key[]).map((k) => ({ value: k, label: DATASETS_2D[k].label }))} />
            {dataset === "ring" && (
              <Segmented
                label="Features"
                value={squares ? "sq" : "xy"}
                onChange={(v) => setSquares(v === "sq")}
                disabled={running}
                options={[
                  { value: "xy", label: "x, y" },
                  { value: "sq", label: "x, y, x² + y²" },
                ]}
              />
            )}
            <p className="text-xs text-muted-foreground">{DATASETS_2D[dataset].blurb}</p>
            <dl className="grid grid-cols-3 gap-2">
              <Stat label="Epoch" value={step ? `${step.epoch} / ${TRAIN_EPOCHS}` : "–"} />
              <Stat label="Log-loss" value={step ? step.loss.toFixed(3) : "–"} />
              <Stat label="Accuracy" value={step ? pct(step.acc) : "–"} tone={step && step.acc === 1 ? C.green : undefined} />
            </dl>
            <p className="min-h-[1.25rem] overflow-x-auto whitespace-nowrap font-mono text-xs text-foreground">{step ? describeModel(step.model) : "z = 0·x + 0·y + 0"}</p>
            <LossChart values={step?.losses ?? [Math.LN2]} total={TRAIN_EPOCHS + 1} label="Log-loss by epoch" />
            <VisualizerControls
              status={player.status}
              onPlay={player.play}
              onPause={player.pause}
              onReset={player.reset}
              onStepForward={player.stepForward}
              onStepBack={player.stepBack}
              delayMs={player.delayMs}
              onDelayChange={player.setDelayMs}
              minDelayMs={50}
              maxDelayMs={1500}
              stepMs={50}
              stepIndex={player.index}
              stepCount={player.stepCount}
            />
            <p className="min-h-[4.5rem] text-sm text-foreground" aria-live="polite">
              {step ? step.explanation : `Press Start to train on ${points.length} points for ${TRAIN_EPOCHS} epochs, or Step to go one stage at a time.`}
            </p>
          </Surface>
        </div>
        {dataset === "ring" && (
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            With x² + y² as a third feature, the boundary w₁x + w₂y + w₃(x² + y²) + b = 0 is a circle: the model is still linear in its features,
            the features just aren't straight. Choosing good features this way is called feature engineering. A{" "}
            <a href="/visualize/neuralNetwork" className="text-primary underline-offset-2 hover:underline">
              neural network
            </a>{" "}
            learns such features by itself.
          </p>
        )}
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lg-threshold-title" className="space-y-4">
        <SectionTitle id="lg-threshold-title" kicker="From probability to decision" title="Moving the threshold">
          <p>
            The model gives a probability; you decide where to cut. At 0.5 the cut is the line where z = 0. Raise it and the line slides toward the
            class-1 side: fewer false alarms, more misses. Lower it for the opposite. Which way to go depends on which mistake costs more.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 p-3 sm:p-4">
            <ProbabilityMap points={THRESH_POINTS} model={THRESH_MODEL} squares={false} threshold={threshold} label={`The trained model on the overlapping data, cut at threshold ${threshold.toFixed(2)}`} />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="lg-t" label="Threshold" value={threshold} min={0.02} max={0.98} step={0.01} onChange={setThreshold} shown={threshold.toFixed(2)} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="True positives" value={counts.tp} tone={C.green} />
              <Stat label="False positives" value={counts.fp} tone={counts.fp ? C.redText : undefined} />
              <Stat label="False negatives" value={counts.fn} tone={counts.fn ? C.redText : undefined} />
              <Stat label="True negatives" value={counts.tn} />
              <Stat label="Precision" value={precision === null ? "undefined" : pct(precision)} />
              <Stat label="Recall" value={pct(recall)} />
            </dl>
            <p className="text-xs leading-relaxed text-muted-foreground">
              A cancer screen wants a low threshold (don't miss anyone); a spam filter wants a high one (don't bin real mail).{" "}
              <a href="/visualize/evaluationMetrics" className="text-primary underline-offset-2 hover:underline">
                More on precision, recall and ROC curves →
              </a>
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lg-odds-title" className="space-y-4">
        <SectionTitle id="lg-odds-title" kicker="Why people like it" title="Reading the weights: odds">
          <p>
            The score z is the log of the odds, ln(p / (1 − p)). So every weight has a plain meaning: one more unit of that feature adds w to the
            log-odds, which multiplies the odds by e^w. For the students, w = {BEST.w[0].toFixed(2)}: each extra hour of study multiplies the odds
            of passing by {Math.exp(BEST.w[0]).toFixed(2)}. That readability is why logistic regression is still used in medicine, credit scoring
            and anywhere a model has to explain itself.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <div className="max-w-md">
            <LabeledSlider id="lg-hours" label="Hours studied" value={hours} min={0} max={10} step={0.5} onChange={setHours} shown={`${hours} h`} />
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-center">
            {[
              ["Score (log-odds)", `z = ${BEST.w[0].toFixed(2)} × ${hours} − ${Math.abs(BEST.b).toFixed(2)}`, z.toFixed(2)],
              ["Odds", "e^z", odds < 0.01 ? odds.toExponential(1) : odds < 100 ? odds.toFixed(2) : odds.toFixed(0)],
              ["Probability", "odds ÷ (1 + odds)", pct(p)],
            ].map(([title, rule, value], i) => (
              <React.Fragment key={title}>
                {i > 0 && (
                  <span className="hidden text-center text-lg text-muted-foreground sm:block" aria-hidden>
                    →
                  </span>
                )}
                <div className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
                  <p className="text-[11px] text-muted-foreground">{title}</p>
                  <p className="font-mono text-xs text-muted-foreground">{rule}</p>
                  <p className="font-mono text-xl font-semibold tabular-nums text-foreground">{value}</p>
                </div>
              </React.Fragment>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            {odds >= 1
              ? `Odds of ${odds.toFixed(2)} to 1: in the long run, about ${odds >= 10 ? Math.round(odds) : odds.toFixed(1)} students like this pass for every one that fails.`
              : `Odds of ${odds.toFixed(2)} to 1, or 1 to ${(1 / odds).toFixed(1)}: about one student like this passes for every ${(1 / odds).toFixed(1)} who fail.`}{" "}
            Add an hour and the odds go up {Math.exp(BEST.w[0]).toFixed(2)}×, wherever you start.
          </p>
        </Surface>
      </section>

      <LogisticMath />

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lg-more-title" className="space-y-4">
        <SectionTitle id="lg-more-title" kicker="Where it leads" title="Beyond yes or no" />
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {[
            ["More than two classes", "Softmax generalises the sigmoid: one score per class, turned into probabilities that add up to 1. It's how a language model picks its next token.", "/visualize/sampling", "Next-Token Sampling"],
            ["A single neuron", "A neuron with a sigmoid activation is exactly logistic regression. Stack many and you get a neural network that can bend its boundary.", "/visualize/neuralNetwork", "Neural Network"],
            ["Regularisation", "Adding λ·|w|² to the loss keeps the weights small: it stops the runaway on separable data and helps with many features.", null, null],
            ["Where you'll meet it", "Spam filters, churn and click prediction, credit scoring, medical risk scores, and as the baseline every fancier classifier has to beat.", null, null],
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

      <Resources id="lg-res-title" items={RESOURCES} />

      <div id="lg-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={logisticRegressionGuide} activeStageId={step ? logisticRegressionGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default LogisticRegressionVisualizer;
