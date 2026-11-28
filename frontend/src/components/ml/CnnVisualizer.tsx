// Convolutional neural networks: slide a kernel over a digit, step through a
// convolution with stride and padding, pool and move the digit, train a tiny
// CNN live in the browser, and compare it with dense networks.

import { Pause, Play, RotateCcw, Shuffle } from "lucide-react";
import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { cnnGuide, cnnGuideStepFor } from "../../lib/guides/mlGuides";
import {
  buildConvSteps,
  type Cnn,
  cnnAccuracy,
  cnnForward,
  cnnParams,
  COMPARISON,
  conv2d,
  denseParams,
  type Grid,
  initCnn,
  KERNEL_KEYS,
  type KernelKey,
  KERNELS,
  makeCnnTrainer,
  makeExamples,
  outSize,
  pool,
  type PoolKind,
  predict,
  relu,
  shift,
  STEP_INPUT,
  TRAIN_SPEC,
  trainingData,
} from "../../lib/ml/cnn";
import { Button } from "../ui/button";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import CnnMath from "./cnn/CnnMath";
import { AccuracyChart, GridView, KernelEditor, ProbBars } from "./cnn/CnnParts";
import { C } from "./colors";
import { cnnFigures } from "./figures/cnnFigures";
import { SectionTitle } from "./mathBlocks";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures, Segmented, Stat } from "./shared";
import { DataFitCard } from "./DataFitCard";

const JUMPS: [string, string][] = [
  ["#cnn-play-title", "Try it"],
  ["#cnn-steps-title", "Step by step"],
  ["#cnn-pool-title", "Pooling"],
  ["#cnn-train-title", "Train one"],
  ["#cnn-why-title", "Why it works"],
  ["#cnn-catch-title", "The catch"],
  ["#cnn-math-title", "The maths"],
  ["#cnn-res-title", "Resources"],
  ["#cnn-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "But what is a convolution?",
    source: "3Blue1Brown",
    url: "https://www.youtube.com/watch?v=KuXjwB4LzSA",
    kind: "video",
    note: "Convolution from first principles: dice, moving averages, then image kernels like blur and edge detection, beautifully animated.",
  },
  {
    title: "Neural Networks Part 8: Image Classification with CNNs",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=HGwBXDKFk9I",
    kind: "video",
    note: "Filters, feature maps, ReLU and max pooling worked through on a tiny picture, then why the result copes with shifted images.",
  },
  {
    title: "CNN Explainer",
    source: "Polo Club, Georgia Tech",
    url: "https://poloclub.github.io/cnn-explainer/",
    kind: "course",
    note: "A real (small) CNN running in your browser on photos: click any neuron to see the convolution, ReLU and pooling behind it.",
  },
  {
    title: "CS231n: Convolutional Neural Networks",
    source: "Stanford CS231n",
    url: "https://cs231n.github.io/convolutional-networks/",
    kind: "course",
    note: "The standard notes: layer patterns, the output-size arithmetic, parameter sharing, and case studies from LeNet to ResNet.",
  },
  {
    title: "Dive into Deep Learning, chapter 7",
    source: "Zhang, Lipton, Li & Smola",
    url: "https://d2l.ai/chapter_convolutional-neural-networks/index.html",
    kind: "book",
    note: "From fully connected layers to convolutions, padding, stride, channels and pooling, with runnable code for every idea. Free online.",
  },
  {
    title: "A guide to convolution arithmetic for deep learning",
    source: "Dumoulin & Visin, 2016",
    url: "https://arxiv.org/abs/1603.07285",
    kind: "paper",
    note: "Every combination of kernel, stride and padding drawn out, plus transposed and dilated convolutions. The reference for output sizes.",
  },
  {
    title: "Gradient-Based Learning Applied to Document Recognition",
    source: "LeCun, Bottou, Bengio & Haffner, 1998",
    url: "http://yann.lecun.com/exdb/publis/pdf/lecun-01a.pdf",
    kind: "paper",
    note: "LeNet-5 reading handwritten digits: the paper that made CNNs work, and the reason for the digits on this page.",
  },
  {
    title: "Feature Visualization",
    source: "Olah, Mordvintsev & Schubert, Distill",
    url: "https://distill.pub/2017/feature-visualization/",
    kind: "paper",
    note: "What the neurons deep inside a trained CNN respond to, from edges and textures to eyes and whole objects.",
  },
];

const pct = (v: number) => `${Math.round(v * 100)}%`;
const DIGIT_OPTIONS = Array.from({ length: 10 }, (_, d) => ({ value: d, label: String(d) }));
const STEP_KERNELS: KernelKey[] = ["vertical", "horizontal", "outline"];
const n2 = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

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

const Caption: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-center text-xs text-muted-foreground">{children}</p>;

interface Snapshot {
  model: Cnn;
  train: number;
  test: number;
}

const CnnVisualizer: React.FC = () => {
  // 1. Playground
  const [seed, setSeed] = React.useState(31);
  const [digit, setDigit] = React.useState(3);
  const digits = React.useMemo(() => makeExamples(seed, 1), [seed]);
  const img = digits[digit].img;
  const [preset, setPreset] = React.useState<KernelKey | "custom">("vertical");
  const [kernel, setKernel] = React.useState<Grid>(KERNELS.vertical.grid);
  const [useRelu, setUseRelu] = React.useState<"raw" | "relu">("raw");
  const [hover, setHover] = React.useState<{ row: number; col: number } | null>(null);
  const rawMap = React.useMemo(() => conv2d(img, kernel, 1, 1), [img, kernel]);
  const shownMap = useRelu === "relu" ? relu(rawMap) : rawMap;
  const at = (r: number, c: number) => img[r]?.[c] ?? 0;
  const pickPreset = (k: KernelKey) => {
    setPreset(k);
    setKernel(KERNELS[k].grid);
  };

  // 2. Step by step
  const [stepKernel, setStepKernel] = React.useState<KernelKey>("vertical");
  const [stride, setStride] = React.useState(1);
  const [pad, setPad] = React.useState(0);
  const convSteps = React.useMemo(() => buildConvSteps(STEP_INPUT, KERNELS[stepKernel].grid, stride, pad), [stepKernel, stride, pad]);
  const player = useAlgorithmPlayer(convSteps, { initialDelayMs: 600 });
  const cs = player.current;
  const csShown = cs ?? convSteps[0];
  const locked = player.status === "running";
  const n = outSize(6, 3, stride, pad);

  // 3. Pooling and moving
  const [poolKind, setPoolKind] = React.useState<PoolKind>("max");
  const [moveBy, setMoveBy] = React.useState(1);
  const moved = React.useMemo(() => shift(img, moveBy, 0), [img, moveBy]);
  const mapA = React.useMemo(() => relu(conv2d(img, kernel, 1, 1)), [img, kernel]);
  const mapB = React.useMemo(() => relu(conv2d(moved, kernel, 1, 1)), [moved, kernel]);
  const poolA = pool(mapA, poolKind);
  const poolB = pool(mapB, poolKind);
  const keep = (a: Grid, b: Grid) => {
    let lit = 0;
    let same = 0;
    const top = Math.max(1e-9, ...a.flat(), ...b.flat());
    a.forEach((row, i) =>
      row.forEach((v, j) => {
        if (v > 0.05 * top || b[i][j] > 0.05 * top) {
          lit++;
          if (Math.abs(v - b[i][j]) <= 0.15 * top) same++;
        }
      }),
    );
    return lit ? same / lit : 1;
  };
  const keepRaw = keep(mapA, mapB);
  const keepPooled = keep(poolA, poolB);
  const mapMax = Math.max(1e-9, ...mapA.flat(), ...mapB.flat());
  const poolMax = Math.max(1e-9, ...poolA.flat(), ...poolB.flat());

  // 4. Training, one epoch per tick so the page never freezes
  const [snaps, setSnaps] = React.useState<Snapshot[]>([]);
  const [running, setRunning] = React.useState(false);
  const [testIdx, setTestIdx] = React.useState(3);
  const trainer = React.useRef<ReturnType<typeof makeCnnTrainer> | null>(null);
  React.useEffect(() => {
    // Build the data and the untrained network after first paint.
    const t = window.setTimeout(() => {
      const { train, test } = trainingData();
      const m = initCnn();
      trainer.current = makeCnnTrainer(train);
      setSnaps([{ model: m, train: cnnAccuracy(m, train), test: cnnAccuracy(m, test) }]);
    }, 50);
    return () => window.clearTimeout(t);
  }, []);
  React.useEffect(() => {
    if (!running) return;
    if (snaps.length > TRAIN_SPEC.epochs) {
      setRunning(false);
      return;
    }
    const t = window.setTimeout(() => {
      if (!trainer.current) return;
      const { train, test } = trainingData();
      const { model } = trainer.current.epoch();
      setSnaps((s) => [...s, { model, train: cnnAccuracy(model, train), test: cnnAccuracy(model, test) }]);
    }, 120);
    return () => window.clearTimeout(t);
  }, [running, snaps.length]);
  const resetTraining = () => {
    setRunning(false);
    const { train, test } = trainingData();
    const m = initCnn();
    trainer.current = makeCnnTrainer(train);
    setSnaps([{ model: m, train: cnnAccuracy(m, train), test: cnnAccuracy(m, test) }]);
  };
  const latest = snaps.at(-1);
  const epoch = Math.max(0, snaps.length - 1);
  const finished = epoch >= TRAIN_SPEC.epochs;
  const testSet = snaps.length ? trainingData().test : [];
  const sample = testSet[testIdx % Math.max(1, testSet.length)];
  const trace = latest && sample ? cnnForward(latest.model, sample.img) : null;
  const guess = trace ? predict(trace.probs) : -1;

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={cnnFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
        <DataFitCard page="cnn" />
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cnn-play-title" className="space-y-4">
        <SectionTitle id="cnn-play-title" kicker="Start here" title="Slide a filter over a digit">
          <p>
            A{" "}
            <a href="/visualize/neuralNetwork" className="text-primary underline-offset-2 hover:underline">
              plain neural network
            </a>{" "}
            sees a picture as one long list of numbers and forgets which pixels were neighbours. A convolutional layer keeps the picture flat and
            slides a small grid of weights, a kernel, across it. Pick a kernel (or type your own) and point at the feature map to see where each
            number comes from.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-3 sm:p-4">
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="space-y-1.5">
                <GridView grid={img} mode="ink" max={1} window={hover ? { top: hover.row, left: hover.col, size: 3 } : null} pad={1} label={`A handwritten ${digit}, 16 by 16 pixels.`} />
                <Caption>Picture, 16×16 (dashed: zero padding)</Caption>
              </div>
              <div className="space-y-1.5">
                <GridView
                  grid={shownMap}
                  mode="signed"
                  onHover={setHover}
                  selected={hover}
                  label={`The feature map from the ${preset === "custom" ? "custom" : KERNELS[preset].label.toLowerCase()} kernel${useRelu === "relu" ? " after ReLU" : ""}. Point at a cell to see its sum.`}
                />
                <Caption>Feature map, 16×16 (teal +, amber −)</Caption>
              </div>
            </div>
            <div className="min-h-[5.5rem] rounded-xl border border-white/[0.06] bg-black/25 p-3 font-mono text-[12px] leading-relaxed text-foreground/90" aria-live="polite">
              {hover ? (
                <>
                  <p className="text-muted-foreground">
                    out({hover.row + 1}, {hover.col + 1}) = Σ kernel × pixels under it
                  </p>
                  <p className="break-words">
                    {kernel
                      .flatMap((row, a) => row.map((w, b) => ({ w, x: at(hover.row - 1 + a, hover.col - 1 + b) })))
                      .filter((t) => t.w !== 0 && t.x !== 0)
                      .map((t) => `${t.w < 0 ? `(${n2(t.w)})` : n2(t.w)}·${n2(t.x)}`)
                      .join(" + ") || "every product is 0"}{" "}
                    = <span style={{ color: rawMap[hover.row][hover.col] >= 0 ? C.teal : C.amber }}>{n2(rawMap[hover.row][hover.col])}</span>
                    {useRelu === "relu" && rawMap[hover.row][hover.col] < 0 && " → ReLU → 0"}
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground">Point at (or tap) the feature map to see the multiply-and-add behind one cell. Terms that are 0 are left out.</p>
              )}
            </div>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented label="Digit" value={digit} onChange={setDigit} options={DIGIT_OPTIONS} />
            <Button variant="outline" size="sm" className="self-start" onClick={() => setSeed((v) => v + 1)}>
              <Shuffle /> New handwriting
            </Button>
            <Segmented
              label="Kernel"
              value={preset}
              onChange={(k) => k !== "custom" && pickPreset(k)}
              options={[...KERNEL_KEYS.map((k) => ({ value: k as KernelKey | "custom", label: KERNELS[k].label })), ...(preset === "custom" ? [{ value: "custom" as const, label: "Yours" }] : [])]}
            />
            <KernelEditor
              kernel={kernel}
              label="Its 9 weights (edit any)"
              onChange={(k) => {
                setKernel(k);
                setPreset("custom");
              }}
            />
            <Segmented
              label="Show"
              value={useRelu}
              onChange={setUseRelu}
              options={[
                { value: "raw", label: "Raw sums" },
                { value: "relu", label: "After ReLU" },
              ]}
            />
            <p className="text-sm leading-relaxed text-muted-foreground">
              {preset === "custom"
                ? `Your own kernel. Its weights add up to ${n2(kernel.flat().reduce((a, b) => a + b, 0))}: ${Math.abs(kernel.flat().reduce((a, b) => a + b, 0)) < 1e-9 ? "so flat patches give 0 and only changes show up, an edge detector." : "so flat patches of ink keep a value, more like a brightness filter."}`
                : KERNELS[preset].note}
              {useRelu === "relu" && " ReLU then keeps only the positive answers: “this pattern is here”."}
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cnn-steps-title" className="space-y-4">
        <SectionTitle id="cnn-steps-title" kicker="How it works" title="Convolution, one window at a time">
          <p>
            A 6×6 picture of a bar with a bump. At every step the kernel sits on one window: multiply the overlapping pairs, add them up, write
            the sum into the output. Stride moves the window more than one pixel at a time; padding adds a ring of zeros so the edges get windows
            of their own.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-3 sm:p-4">
            <div className="grid grid-cols-[minmax(0,6fr)_minmax(0,3fr)_minmax(0,5fr)] items-start gap-3 sm:gap-4">
              <div className="space-y-1.5">
                <GridView
                  grid={STEP_INPUT}
                  mode="ink"
                  max={1}
                  pad={pad}
                  numbers
                  window={cs?.phase === "slide" ? { top: cs.top, left: cs.left, size: 3 } : null}
                  label={`The 6 by 6 input${pad ? " with a ring of zero padding" : ""}${cs?.phase === "slide" ? `, window at row ${cs.top + 1}, column ${cs.left + 1}` : ""}.`}
                />
                <Caption>Input{pad ? " + padding" : ""}</Caption>
              </div>
              <div className="space-y-1.5">
                <GridView grid={KERNELS[stepKernel].grid} mode="signed" numbers label={`The ${KERNELS[stepKernel].label.toLowerCase()} kernel.`} />
                <Caption>Kernel</Caption>
                <GridView grid={csShown.products} mode="signed" max={2} numbers label="This window's products." />
                <Caption>Products</Caption>
              </div>
              <div className="space-y-1.5">
                <GridView
                  grid={csShown.output}
                  mode="signed"
                  max={4}
                  numbers
                  selected={cs?.phase === "slide" ? { row: cs.row, col: cs.col } : null}
                  label={`The ${n} by ${n} output, filled ${csShown.output.flat().filter((v) => v !== null).length} of ${n * n}.`}
                />
                <Caption>
                  Output, {n}×{n}
                </Caption>
              </div>
            </div>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented label="Kernel" value={stepKernel} onChange={setStepKernel} disabled={locked} options={STEP_KERNELS.map((k) => ({ value: k, label: KERNELS[k].label }))} />
            <div className="flex flex-wrap gap-x-6 gap-y-4">
              <Segmented label="Stride" value={stride} onChange={setStride} disabled={locked} options={[1, 2].map((v) => ({ value: v, label: String(v) }))} />
              <Segmented label="Padding" value={pad} onChange={setPad} disabled={locked} options={[0, 1].map((v) => ({ value: v, label: String(v) }))} />
            </div>
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Output size" value={`(6 + ${2 * pad} − 3) ÷ ${stride} + 1 = ${n}`} />
              <Stat label="This sum" value={cs?.phase === "slide" ? n2(cs.sum) : "–"} tone={cs?.phase === "slide" ? (cs.sum >= 0 ? C.teal : C.amber) : undefined} />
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
            <p className="min-h-[5rem] text-sm text-foreground" aria-live="polite">
              {cs ? cs.explanation : "Press Start to slide the kernel across the picture, one window per step."}
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cnn-pool-title" className="space-y-4">
        <SectionTitle id="cnn-pool-title" kicker="Shrink and steady" title="Pooling, and what happens when the digit moves">
          <p>
            Pooling keeps one number per 2×2 block: the biggest (max pooling) or the average. The map gets 4 times smaller, so later layers have
            less to do and each of their cells covers more of the picture. Move the digit to the right and compare: the feature map simply moves
            with it, and the pooled map changes less.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-3 sm:p-4">
          <div className="grid grid-cols-3 gap-3 sm:gap-6">
            <div className="space-y-1.5">
              <GridView grid={moved} mode="ink" max={1} label={`The ${digit}, moved ${moveBy} pixel${moveBy === 1 ? "" : "s"} right.`} />
              <Caption>Picture, moved {moveBy} px</Caption>
            </div>
            <div className="space-y-1.5">
              <GridView grid={mapB} mode="signed" max={mapMax} label="Its feature map after ReLU, 16 by 16." />
              <Caption>Feature map, 16×16</Caption>
            </div>
            <div className="space-y-1.5">
              <GridView grid={poolB} mode="signed" max={poolMax} label={`After ${poolKind} pooling, 8 by 8.`} />
              <Caption>{poolKind === "max" ? "Max" : "Average"} pooled, 8×8</Caption>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <Segmented
                label="Pooling"
                value={poolKind}
                onChange={setPoolKind}
                options={[
                  { value: "max", label: "Max" },
                  { value: "average", label: "Average" },
                ]}
              />
              <LabeledSlider id="cnn-move" label="Move the digit right" value={moveBy} min={0} max={3} step={1} onChange={setMoveBy} shown={`${moveBy} px`} />
            </div>
            <div className="space-y-3">
              <dl className="grid grid-cols-2 gap-2">
                <Stat label="Feature map cells unchanged" value={moveBy ? pct(keepRaw) : "–"} tone={C.amber} />
                <Stat label="Pooled cells unchanged" value={moveBy ? pct(keepPooled) : "–"} tone={C.teal} />
              </dl>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {moveBy === 0
                  ? "Move the digit, then compare how many cells keep their value (within 15%), counting only cells with something in them."
                  : keepPooled > keepRaw
                    ? `Pooling helps, a little: ${pct(keepPooled)} of pooled cells hold steady against ${pct(keepRaw)} before pooling. A one-pixel move often stays inside the same 2×2 block. It's tolerance, not immunity: move further and the pooled map changes too.`
                    : "Here pooling didn't help: the move pushed strokes across block borders. Pooling gives only a small, local tolerance to movement."}
              </p>
            </div>
          </div>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cnn-train-title" className="space-y-4">
        <SectionTitle id="cnn-train-title" kicker="Learning the kernels" title="Train a tiny CNN, right here">
          <p>
            Nobody hand-writes the kernels of a real CNN: training learns them. This one has {cnnParams().toLocaleString()} weights: six 3×3
            kernels, then ReLU, 2×2 max pooling and one dense layer that picks the digit. It trains in your browser on{" "}
            {TRAIN_SPEC.perDigit * 10} handwritten digits that wander up to {TRAIN_SPEC.wander} pixels off-centre, and is tested on{" "}
            {TRAIN_SPEC.testPerDigit * 10} it never sees during training. Press Train and watch the kernels change.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-4 p-3 sm:p-4">
            <div className="space-y-2">
              <h3 className="px-1 text-sm font-semibold text-foreground">The six kernels{epoch === 0 ? " (random, before training)" : `, after epoch ${epoch}`}</h3>
              <div className="grid grid-cols-6 gap-2">
                {(latest?.model.filters ?? initCnn().filters).map((f, i) => (
                  <GridView key={i} grid={f} mode="signed" label={`Kernel ${i + 1}: ${f.map((r) => r.map((v) => v.toFixed(2)).join(" ")).join(" / ")}`} />
                ))}
              </div>
            </div>
            {trace && sample && (
              <div className="space-y-2">
                <h3 className="px-1 text-sm font-semibold text-foreground">
                  A test digit and what each kernel finds in it (after ReLU, 14×14)
                </h3>
                <div className="grid grid-cols-7 gap-2">
                  <GridView grid={sample.img} mode="ink" max={1} label={`A test picture of a ${sample.digit}.`} />
                  {trace.maps.map((m, i) => (
                    <GridView key={i} grid={m} mode="signed" label={`Kernel ${i + 1}'s feature map for this digit.`} />
                  ))}
                </div>
              </div>
            )}
            {trace && sample && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-foreground">
                    It's a <span className="font-semibold">{sample.digit}</span>; the network says{" "}
                    <span className="font-semibold" style={{ color: guess === sample.digit ? C.green : C.redText }}>
                      {guess}
                    </span>
                  </p>
                  <Button variant="outline" size="sm" onClick={() => setTestIdx((i) => i + 7)}>
                    <Shuffle /> Another
                  </Button>
                </div>
                <ProbBars probs={trace.probs} truth={sample.digit} />
              </div>
            )}
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setRunning((r) => !r)} disabled={!snaps.length || finished}>
                {running ? <Pause /> : <Play />} {running ? "Pause" : epoch === 0 ? "Train" : finished ? "Trained" : "Resume"}
              </Button>
              <Button variant="outline" onClick={resetTraining} disabled={!snaps.length || epoch === 0}>
                <RotateCcw /> Reset
              </Button>
            </div>
            <dl className="grid grid-cols-3 gap-2">
              <Stat label="Epoch" value={`${epoch} of ${TRAIN_SPEC.epochs}`} />
              <Stat label="Training" value={latest ? pct(latest.train) : "–"} tone={C.teal} />
              <Stat label="Test" value={latest ? pct(latest.test) : "–"} tone={C.amber} />
            </dl>
            <AccuracyChart train={snaps.slice(1).map((s) => s.train)} test={snaps.slice(1).map((s) => s.test)} epochs={TRAIN_SPEC.epochs} />
            <p className="-mt-2 text-xs text-muted-foreground">
              <span style={{ color: C.teal }}>●</span> training digits <span style={{ color: C.amber }}>●</span> test digits, after each epoch
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {epoch === 0
                ? "Untrained, it guesses: about 10% right, and the kernels are random noise."
                : finished
                  ? `Done. ${pct(latest!.test)} right on digits it never trained on, against ${pct(latest!.train)} on its own training set: the gap is overfitting, the usual sign that more data (or data augmentation) would help.`
                  : "Each epoch is one pass over all the training digits, nudging every weight against its gradient."}
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cnn-why-title" className="space-y-4">
        <SectionTitle id="cnn-why-title" kicker="Same weights, better wiring" title="Why convolution beats a dense layer on pictures">
          <p>
            Two ideas do the work. Locality: a kernel only looks at a small neighbourhood, because nearby pixels belong together. Weight sharing:
            the same kernel is used at every position, so a stroke is recognised wherever it appears, and the layer needs very few weights. We
            trained both kinds of network on the same wandering digits for {COMPARISON.epochs} epochs and tested on {COMPARISON.testPerDigit * 10}{" "}
            new ones.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-2">
          <Surface variant="card" radius="2xl" className="space-y-3 p-4">
            <h3 className="font-semibold text-foreground">Measured on wandering digits</h3>
            <ul className="space-y-3">
              {COMPARISON.rows.map((r) => {
                const params = r.hidden ? denseParams(r.hidden) : cnnParams();
                return (
                  <li key={r.name} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="text-foreground">{r.name}</span>
                      <span className="font-mono tabular-nums text-muted-foreground">{params.toLocaleString()} weights</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-3 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                        <span className="block h-full rounded-full" style={{ width: `${r.accuracy * 100}%`, background: r.hidden ? C.amber : C.teal }} />
                      </span>
                      <span className="w-12 text-right font-mono text-sm tabular-nums text-foreground">{(r.accuracy * 100).toFixed(1)}%</span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="text-sm leading-relaxed text-muted-foreground">
              With about the same number of weights, the CNN gets {((COMPARISON.rows[0].accuracy - COMPARISON.rows[1].accuracy) * 100).toFixed(0)}{" "}
              points more right. The dense network needs nearly three times the weights to edge past it. On bigger pictures the gap grows fast.
            </p>
          </Surface>
          <Surface variant="card" radius="2xl" className="space-y-3 p-4">
            <h3 className="font-semibold text-foreground">Weights in the first layer, 32 units or 32 kernels</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-1.5 pr-3 font-medium">Picture</th>
                    <th className="py-1.5 pr-3 text-right font-medium">Dense</th>
                    <th className="py-1.5 text-right font-medium">Conv 3×3</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {[
                    ["16×16 grey (these digits)", 16, 1],
                    ["28×28 grey (MNIST)", 28, 1],
                    ["224×224 colour (ImageNet)", 224, 3],
                    ["1024×1024 colour (a phone photo, scaled)", 1024, 3],
                  ].map(([name, side, ch]) => {
                    const s = side as number;
                    const c = ch as number;
                    return (
                      <tr key={name as string} className="border-t border-white/[0.06]">
                        <td className="py-1.5 pr-3 font-sans text-foreground">{name}</td>
                        <td className="py-1.5 pr-3 text-right" style={{ color: C.amber }}>
                          {(32 * (s * s * c + 1)).toLocaleString()}
                        </td>
                        <td className="py-1.5 text-right" style={{ color: C.teal }}>
                          {(32 * (9 * c + 1)).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              A dense layer needs a weight from every pixel to every unit, so it grows with the picture. A conv layer's weights don't depend on the
              picture's size at all.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cnn-catch-title" className="space-y-4">
        <SectionTitle id="cnn-catch-title" kicker="Know their limits" title="The catch, and where CNNs shine" />
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {[
            ["Shift is easy; turning isn't", "Convolution handles a moved pattern, but nothing in it understands a rotated or resized one. Those have to be learned from examples.", null, null],
            ["Hungry for data", "Our tiny CNN overfits 500 digits. Real ones train on millions of pictures, or start from a pretrained network, and use augmentation: random shifts, flips and crops.", "/visualize/overfitting", "Overfitting"],
            ["Lots of arithmetic", "Every kernel visits every position in every layer: billions of multiply-adds per photo. That's why they run on GPUs.", null, null],
            ["Transformers moved in", "Vision Transformers cut a picture into patches and use attention instead. With enough data they match or beat CNNs; on small data CNNs are still hard to beat.", "/visualize/attention", "Self-attention"],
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
          Where they shine: anything laid out on a grid. Photos and medical scans, but also audio spectrograms, satellite images, board games
          (AlphaGo's networks were CNNs) and even text, with one-dimensional kernels sliding along a sentence.
        </p>
      </section>

      <CnnMath />

      <Resources id="cnn-res-title" items={RESOURCES} />

      <div id="cnn-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={cnnGuide} activeStageId={cs ? cnnGuideStepFor(cs) : null} />
      </div>
    </div>
  );
};

export default CnnVisualizer;
