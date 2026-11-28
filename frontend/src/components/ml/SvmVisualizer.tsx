// Support Vector Machines: the widest street between two classes. Turn your
// own street, remove points to see that only support vectors matter, train
// with the hinge loss, soften the margin with C, and bend it with kernels.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { svmGuide, svmGuideStepFor } from "../../lib/guides/mlGuides";
import {
  accuracy,
  buildSvmTrainSteps,
  cAt,
  fitSvm,
  gammaAt,
  HARD_C,
  type Kernel,
  marginWidth,
  PLAY,
  RING,
  RING_BOUND,
  RING_TEST,
  SOFT,
  SOFT_TEST,
  STRAY,
  supportVectors,
} from "../../lib/ml/svm";
import { Button } from "../ui/button";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { svmFigures } from "./figures/svmFigures";
import { SectionTitle } from "./mathBlocks";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures, LossChart, Segmented, Stat } from "./shared";
import SvmMath from "./svm/SvmMath";
import { LiftPlot, MarginByAngle, SvmPlot } from "./svm/SvmParts";
import { streetForLine, streetFromAngle } from "./svm/svmStreet";
import { DataFitCard } from "./DataFitCard";

const JUMPS: [string, string][] = [
  ["#svm-play-title", "Try it"],
  ["#svm-train-title", "Training"],
  ["#svm-soft-title", "Soft margin"],
  ["#svm-kernel-title", "Kernels"],
  ["#svm-catch-title", "The catch"],
  ["#svm-math-title", "The maths"],
  ["#svm-res-title", "Resources"],
  ["#svm-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "Support Vector Machines Part 1: Main Ideas",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=efR1C6CvhmE",
    kind: "video",
    note: "Margins, soft margins and support vectors, then why lifting the data into more dimensions helps.",
  },
  {
    title: "Support Vector Machines Part 3: The Radial (RBF) Kernel",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=Qc5IyLW_hns",
    kind: "video",
    note: "What the RBF kernel measures and how it behaves like a weighted nearest-neighbour vote.",
  },
  {
    title: "16. Learning: Support Vector Machines",
    source: "MIT 6.034, Patrick Winston",
    url: "https://www.youtube.com/watch?v=_PwhiWxHK8o",
    kind: "course",
    note: "A famous lecture: the widest-street idea derived on the blackboard, through Lagrange multipliers to kernels.",
  },
  {
    title: "CS229 lecture notes: Support Vector Machines",
    source: "Stanford CS229, Andrew Ng",
    url: "https://cs229.stanford.edu/main_notes.pdf",
    kind: "course",
    note: "The careful derivation: functional and geometric margins, the dual problem, kernels and the SMO algorithm.",
  },
  {
    title: "An Introduction to Statistical Learning, chapter 9",
    source: "James, Witten, Hastie & Tibshirani",
    url: "https://www.statlearning.com/",
    kind: "book",
    note: "Maximal margin classifiers, support vector classifiers and SVMs, with Python labs. Free PDF.",
  },
  {
    title: "Support Vector Machines",
    source: "scikit-learn user guide",
    url: "https://scikit-learn.org/stable/modules/svm.html",
    kind: "docs",
    note: "SVC, LinearSVC and SVR in practice: kernels, C and gamma, scaling, multi-class and probability estimates.",
  },
  {
    title: "LIBSVM",
    source: "Chih-Chung Chang & Chih-Jen Lin",
    url: "https://www.csie.ntu.edu.tw/~cjlin/libsvm/",
    kind: "docs",
    note: "The library behind scikit-learn's SVC. Its “practical guide” (linked from the page) is the classic recipe: scale, use RBF, grid-search C and γ.",
  },
];

const PLAY_MODEL = fitSvm(PLAY, HARD_C);
const TRAIN_STEPS = buildSvmTrainSteps();
const pct = (v: number) => `${Math.round(v * 100)}%`;
const angleOfW = (w: number[]) => (((Math.atan2(w[1], w[0]) * 180) / Math.PI) % 360 + 360) % 360;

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

const Legend: React.FC<{ items: [string, string, "dot" | "line" | "ring"][] }> = ({ items }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
    {items.map(([color, text, kind]) => (
      <span key={text} className="flex items-center gap-1.5">
        <span
          className={kind === "line" ? "h-0.5 w-4 rounded" : "h-2.5 w-2.5 rounded-full"}
          style={kind === "ring" ? { border: `2px solid ${color}` } : { background: color }}
        />
        {text}
      </span>
    ))}
  </div>
);

const SvmVisualizer: React.FC = () => {
  // Playground
  const [mode, setMode] = React.useState<"yours" | "svm">("yours");
  const [angle, setAngle] = React.useState(160);
  const [removed, setRemoved] = React.useState<Set<number>>(() => new Set());
  const active = React.useMemo(() => PLAY.filter((_, i) => !removed.has(i)), [removed]);
  const activeIdx = React.useMemo(() => PLAY.flatMap((_, i) => (removed.has(i) ? [] : [i])), [removed]);
  const model = React.useMemo(() => (removed.size ? fitSvm(active, HARD_C) : PLAY_MODEL), [active, removed]);
  const sv = supportVectors(model).map((i) => activeIdx[i]);
  const best = (angleOfW(model.w!) + 90) % 180;
  const yours = streetFromAngle(angle, active);
  const yourWidth = 2 * streetForLine(angle, active).half;
  const toggle = (i: number) => {
    const next = new Set(removed);
    if (next.has(i)) next.delete(i);
    else {
      const left = PLAY.filter((p, j) => !next.has(j) && j !== i && p.label === PLAY[i].label).length;
      if (left === 0) return;
      next.add(i);
    }
    setRemoved(next);
  };
  const widthNow = marginWidth(model);
  const widthAll = marginWidth(PLAY_MODEL);

  // Training
  const player = useAlgorithmPlayer(TRAIN_STEPS, { initialDelayMs: 700 });
  const step = player.current;
  const shownStep = step ?? TRAIN_STEPS[0];

  // Soft margin
  const [cPos, setCPos] = React.useState(20);
  const c = cAt(cPos);
  const soft = React.useMemo(() => fitSvm(SOFT, c), [c]);
  const softSv = supportVectors(soft);
  const strayIdx = SOFT.length - 1;

  // Kernels
  const [kname, setKname] = React.useState<Kernel["name"]>("linear");
  const [gPos, setGPos] = React.useState(16);
  const kernel = React.useMemo<Kernel>(
    () => (kname === "rbf" ? { name: "rbf", gamma: gammaAt(gPos), degree: 1 } : kname === "poly" ? { name: "poly", gamma: 1, degree: 2 } : { name: "linear", gamma: 1, degree: 1 }),
    [kname, gPos],
  );
  const ring = React.useMemo(() => fitSvm(RING, kernel.name === "linear" ? 1 : 10, kernel), [kernel]);
  const ringTrain = accuracy(ring, RING);
  const ringTest = accuracy(ring, RING_TEST);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={svmFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
        <DataFitCard page="svm" />
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="svm-play-title" className="space-y-4">
        <SectionTitle id="svm-play-title" kicker="Start here" title="Find the widest street">
          <p>
            Two classes that a straight line can separate, in fact many straight lines. Which is best? A support vector machine's answer: the one
            with the widest empty street between the classes, so new points have the most room for error. Turn your own street first, then compare
            with the SVM's. Click any point to remove it (click again to bring it back).
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <SvmPlot
              data={PLAY}
              bounds={[0, 10]}
              ticks={[0, 2, 4, 6, 8, 10]}
              street={mode === "svm" ? { w: model.w!, b: model.b } : yours}
              support={mode === "svm" ? sv : []}
              removed={removed}
              onPickPoint={toggle}
              label={`${active.length} points in two classes. ${mode === "svm" ? `The SVM's street, ${widthNow.toFixed(2)} wide, with ${sv.length} support vectors ringed.` : yours ? `Your street, ${yourWidth.toFixed(2)} wide.` : "Your direction can't separate the classes."} Click a point to remove or restore it.`}
            />
            <Legend
              items={[
                [C.teal, "teal class", "dot"],
                [C.amber, "amber class", "dot"],
                [C.fg, "support vector", "ring"],
                [C.fg, "centre line; dashed: the street's edges", "line"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented
              label="Street"
              value={mode}
              onChange={setMode}
              options={[
                { value: "yours", label: "Yours" },
                { value: "svm", label: "The SVM's" },
              ]}
            />
            {mode === "yours" ? (
              <>
                <LabeledSlider id="svm-angle" label="Turn the street" value={angle} min={0} max={179} step={1} onChange={setAngle} shown={`${angle}°`} />
                <dl className="grid grid-cols-2 gap-2">
                  <Stat label="Your width" value={yours ? yourWidth.toFixed(2) : "–"} tone={yours ? C.teal : C.redText} />
                  <Stat label="Widest possible" value={widthNow.toFixed(2)} tone={C.green} />
                </dl>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {!yours
                    ? "At this angle no street at all fits between the classes: any line this way has teal and amber on both sides."
                    : Math.abs(yourWidth - widthNow) < 0.02
                      ? "That's the widest street there is. This is exactly what the SVM finds, without trying every angle."
                      : "For each direction, the street is as wide as the gap allows. Keep turning to find the widest."}
                </p>
              </>
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-2">
                  <Stat label="Street width" value={widthNow.toFixed(2)} tone={C.green} />
                  <Stat label="Support vectors" value={sv.length} />
                </dl>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {removed.size === 0
                    ? `Only ${sv.length} of the ${PLAY.length} points touch the street. They are the support vectors, and they alone fix where it goes. Try removing a point that isn't ringed, then one that is.`
                    : Math.abs(widthNow - widthAll) < 1e-3
                      ? "You removed points that weren't support vectors, and the street didn't move at all."
                      : `You removed a support vector, so the street moved and widened, from ${widthAll.toFixed(2)} to ${widthNow.toFixed(2)}.`}
                </p>
              </>
            )}
            {removed.size > 0 && (
              <Button variant="outline" size="sm" className="self-start" onClick={() => setRemoved(new Set())}>
                Restore all points
              </Button>
            )}
          </Surface>
        </div>
        {mode === "yours" && (
          <Surface variant="card" radius="2xl" className="space-y-2 p-3 sm:p-4">
            <div className="mx-auto max-w-3xl">
              <MarginByAngle data={active} angle={angle} best={best} />
            </div>
            <p className="text-center text-xs text-muted-foreground">Street width for every angle of the line (across, in degrees). Gaps: no street at that angle separates the classes.</p>
          </Surface>
        )}
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="svm-train-title" className="space-y-4">
        <SectionTitle id="svm-train-title" kicker="How it learns" title="Training with the hinge loss">
          <p>
            Fitting an SVM is an optimisation problem: make |w| small (a wide street) while keeping points out of it. One simple way is gradient
            descent on the hinge loss. Each step only the points inside the street or on the wrong side (circled in red) push on the line; every
            other point contributes exactly nothing.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <SvmPlot
              data={PLAY}
              bounds={[0, 10]}
              ticks={[0, 2, 4, 6, 8, 10]}
              street={shownStep.w[0] || shownStep.w[1] ? { w: shownStep.w, b: shownStep.b } : null}
              pushing={shownStep.pushing}
              label={`Training, epoch ${shownStep.epoch}: ${shownStep.pushing.length} points inside the street or on the wrong side.`}
            />
            <Legend
              items={[
                [C.red, "pushing on the line this step", "ring"],
                [C.fg, "the current street", "line"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LossChart values={shownStep.history} total={TRAIN_STEPS.filter((s) => s.phase !== "score").length} label={`Hinge loss + ½λ|w|² after each shown epoch: ${shownStep.loss.toFixed(3)}`} log />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Epoch" value={shownStep.epoch} />
              <Stat label="Pushing" value={`${shownStep.pushing.length} of ${PLAY.length}`} tone={C.redText} />
            </dl>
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
            <p className="min-h-[5.5rem] text-sm text-foreground" aria-live="polite">
              {step ? step.explanation : "Press Start to train a linear SVM from w = 0 by gradient descent on the hinge loss."}
            </p>
          </Surface>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Surface variant="card" radius="2xl" className="space-y-1 p-4">
            <h3 className="font-semibold text-foreground">Hinge loss</h3>
            <p className="font-mono text-xs text-foreground">max(0, 1 − y·f(x))</p>
            <p className="text-sm text-muted-foreground">Zero once a point is safely outside the street (y·f ≥ 1). So points far from the boundary stop mattering completely.</p>
          </Surface>
          <Surface variant="card" radius="2xl" className="space-y-1 p-4">
            <h3 className="font-semibold text-foreground">Compare: logistic regression</h3>
            <p className="font-mono text-xs text-foreground">log(1 + e^(−y·f(x)))</p>
            <p className="text-sm text-muted-foreground">
              Never exactly zero, so every point pulls a little, even the easy ones.{" "}
              <a href="/visualize/logisticRegression" className="text-primary underline-offset-2 hover:underline">
                Logistic regression →
              </a>
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="svm-soft-title" className="space-y-4">
        <SectionTitle id="svm-soft-title" kicker="Real data overlaps" title="The soft margin and C">
          <p>
            Here the groups overlap and one amber point (the large one) has strayed toward the teal side. No street is empty, so the SVM allows
            points inside it, or on the wrong side, at a price set by C. Small C: violations are cheap, the street is wide and calm. Big C: every
            violation is expensive, so the street narrows and tilts toward the stray.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <SvmPlot
              data={SOFT}
              bounds={[0, 10]}
              ticks={[0, 2, 4, 6, 8, 10]}
              street={{ w: soft.w!, b: soft.b }}
              support={softSv}
              highlight={strayIdx}
              label={`${SOFT.length} overlapping points. With C = ${c.toPrecision(2)} the street is ${marginWidth(soft).toFixed(2)} wide, with ${softSv.length} support vectors.`}
            />
            <Legend
              items={[
                [C.fg, "support vector (on or inside the street, or misclassified)", "ring"],
                [C.amber, `the stray (${STRAY.x}, ${STRAY.y})`, "dot"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="svm-c" label="C (cost of a violation)" value={cPos} min={0} max={40} step={1} onChange={setCPos} shown={c < 1 ? c.toFixed(c < 0.1 ? 3 : 2) : c.toFixed(c < 10 ? 1 : 0)} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Street width" value={marginWidth(soft).toFixed(2)} tone={C.green} />
              <Stat label="Support vectors" value={softSv.length} />
              <Stat label="Training accuracy" value={pct(accuracy(soft, SOFT))} tone={C.teal} />
              <Stat label={`New points (${SOFT_TEST.length})`} value={pct(accuracy(soft, SOFT_TEST))} tone={C.amber} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {cPos <= 8
                ? "Small C: a wide street with many points inside it, so many support vectors share the say. Calm, and good on new points."
                : cPos >= 32
                  ? "Big C: the street shrinks to avoid paying for violations, decided by a handful of points, the stray among them. It does worse on new points: overfitting."
                  : "In between: a balance of width and violations. In practice C is chosen by cross-validation."}
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="svm-kernel-title" className="space-y-4">
        <SectionTitle id="svm-kernel-title" kicker="Curved boundaries" title="The kernel trick">
          <p>
            An amber disc inside a teal ring. No straight street can split them. But an SVM only ever uses the data through dot products xᵢ·xⱼ, so
            replace the dot product with a kernel K(xᵢ, xⱼ): a similarity that acts like a dot product in a bigger, invented feature space. The
            street is straight there and curved here.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <SvmPlot
              data={RING}
              bounds={[-RING_BOUND, RING_BOUND]}
              ticks={[-3, -2, -1, 0, 1, 2, 3]}
              map={ring}
              support={supportVectors(ring)}
              label={`${RING.length} points: amber inside, teal around. ${kname} kernel: ${pct(ringTest)} right on new points.`}
            />
            <Legend
              items={[
                [C.fg, "support vector", "ring"],
                [C.amber, "amber side", "dot"],
                [C.teal, "teal side; faint shading: inside the street", "dot"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented
              label="Kernel"
              value={kname}
              onChange={setKname}
              options={[
                { value: "linear", label: "Linear" },
                { value: "poly", label: "Polynomial" },
                { value: "rbf", label: "RBF" },
              ]}
            />
            <LabeledSlider
              id="svm-gamma"
              label="γ (RBF reach: bigger is more local)"
              value={gPos}
              min={0}
              max={40}
              step={1}
              onChange={setGPos}
              shown={kname === "rbf" ? gammaAt(gPos).toFixed(gammaAt(gPos) < 1 ? 2 : 1) : "–"}
              disabled={kname !== "rbf"}
            />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Training" value={pct(ringTrain)} tone={C.teal} />
              <Stat label={`New points (${RING_TEST.length})`} value={pct(ringTest)} tone={ringTest < 0.8 ? C.redText : C.amber} />
              <Stat label="Support vectors" value={supportVectors(ring).length} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {kname === "linear"
                ? "Linear: K(u, v) = u·v. The best straight street still gets a third of the points wrong."
                : kname === "poly"
                  ? "Polynomial, K(u, v) = (u·v + 1)²: secretly adds x², y² and x·y as features, so the boundary can be a circle (or ellipse). It fits the ring."
                  : gPos >= 32
                    ? "Huge γ: each point only reaches its immediate neighbours. Nearly every point becomes a support vector and the boundary hugs individual points: it is starting to memorise."
                    : gPos <= 4
                      ? "Tiny γ: every point reaches very far, so the boundary is smooth, almost too stiff."
                      : "RBF, K(u, v) = exp(−γ|u − v|²): similarity by distance, 1 nearby and 0 far away. The boundary can take almost any shape."}
            </p>
          </Surface>
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <div className="mx-auto max-w-lg">
              <LiftPlot data={RING} cut={2.6} />
            </div>
            <p className="text-center text-xs text-muted-foreground">The same points with one extra feature, x² + y², put on the up axis.</p>
          </Surface>
          <Surface variant="card" radius="2xl" className="space-y-2 p-4">
            <h3 className="font-semibold text-foreground">Why it works</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Lift every point by its squared distance from the centre and the amber disc sits low while the teal ring sits high: a flat cut now
              separates them. The polynomial kernel gives the SVM those squared features without ever computing them; the RBF kernel does the same
              with infinitely many. That is the kernel trick.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="svm-catch-title" className="space-y-4">
        <SectionTitle id="svm-catch-title" kicker="Know its limits" title="The catch, and where SVMs shine" />
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {[
            ["Scale your features", "The street's width is a distance, so a feature in big units dominates, exactly as with KNN. Standardise first.", "/visualize/knn", "KNN and scaling"],
            ["Slow on big data", "Kernel SVMs compare every pair of points: training grows between n² and n³. Past about 100,000 rows, use a linear SVM or another model.", null, null],
            ["Two settings to tune", "C and γ interact. The usual recipe is a grid search with cross-validation over powers of 10 for both.", "/visualize/overfitting", "Cross-validation"],
            ["No probabilities, two classes", "f(x) is a score, not a probability (Platt scaling fits a sigmoid on top). More than two classes means one-vs-rest or one-vs-one.", null, null],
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
          Where they shine: small to medium datasets with many features, such as text classification with word counts, bioinformatics and image
          features. Before deep learning, SVMs were the state of the art for many of these, and a linear SVM is still a strong, fast baseline.
        </p>
      </section>

      <SvmMath />

      <Resources id="svm-res-title" items={RESOURCES} />

      <div id="svm-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={svmGuide} activeStageId={step ? svmGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default SvmVisualizer;
