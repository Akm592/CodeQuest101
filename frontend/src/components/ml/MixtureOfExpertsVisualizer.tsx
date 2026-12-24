// Mixture of Experts: one word through a router and its two experts; a tiny
// model trained three ways to show why the work must be shared; what happens
// when an expert is full; size against work for each word; and the papers.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { mixtureOfExpertsGuide, mixtureOfExpertsGuideStepFor } from "../../lib/guides/mlGuides";
import {
  BATCH_WORDS,
  evaluate,
  EXPERTS,
  FACTORS,
  fillExperts,
  IDLE_SHARE,
  makeModel,
  modelSize,
  type MoeModel,
  PUSHES,
  route,
  routeSteps,
  SPREADS,
  STARTS,
  TOTAL_STEPS,
  train,
  WORDS,
} from "../../lib/ml/moe";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { moeFigures } from "./figures/moeFigures";
import { SectionTitle } from "./mathBlocks";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures, Segmented, Stat } from "./shared";

const JUMPS: [string, string][] = [
  ["#moe-one-title", "Follow one word"],
  ["#moe-train-title", "Train it yourself"],
  ["#moe-full-title", "A full expert"],
  ["#moe-size-title", "Big but cheap"],
  ["#moe-learn-title", "What experts learn"],
  ["#moe-trade-title", "Gain and give up"],
  ["#moe-papers-title", "The papers"],
  ["#moe-res-title", "Resources"],
  ["#moe-guide", "Summary"],
];

const TRADES = [
  ["Many experts, few used", "A much bigger model for the same work on each word", "All of it must still fit in memory, used or not", "The model must run on a phone or one small machine"],
  ["Push the router to share", "No expert is left unused, and no machine is overloaded", "Some words go to a second-best expert", "Never skip it, but keep the push gentle"],
  ["Use 1 expert, not 2", "Less work, and less sending between machines", "No second opinion on a word", "Quality matters more than the extra work"],
  ["Extra room for each expert", "Fewer skipped words", "Empty places that still cost work", "Load is already even, so little room is needed"],
  ["Shared experts that always run", "Common knowledge is learned once, not by every expert", "A little fixed work for every word", "You have few experts, or want the simplest design"],
];

const PAPERS: { title: string; authors: string; where: string; url: string; note: string; main?: boolean }[] = [
  {
    title: "Adaptive Mixtures of Local Experts",
    authors: "Jacobs, Jordan, Nowlan and Hinton",
    where: "Neural Computation 3(1), 79–87, 1991",
    url: "https://doi.org/10.1162/neco.1991.3.1.79",
    note: "An early paper on the idea: several small networks, and a gate that learns which one to trust for each case.",
  },
  {
    title: "Outrageously Large Neural Networks: The Sparsely-Gated Mixture-of-Experts Layer",
    authors: "Shazeer and others",
    where: "arXiv:1701.06538, 2017",
    url: "https://arxiv.org/abs/1701.06538",
    note: "Up to thousands of experts with only a few used for each word, and a way to keep them balanced. Built with LSTMs, before Transformers took over.",
    main: true,
  },
  {
    title: "GShard: Scaling Giant Models with Conditional Computation and Automatic Sharding",
    authors: "Lepikhin and others",
    where: "arXiv:2006.16668, 2020",
    url: "https://arxiv.org/abs/2006.16668",
    note: "Put the idea inside a Transformer: 600 billion numbers, trained on 2,048 chips.",
  },
  {
    title: "Switch Transformers: Scaling to Trillion Parameter Models with Simple and Efficient Sparsity",
    authors: "Fedus, Zoph and Shazeer",
    where: "arXiv:2101.03961, 2021",
    url: "https://arxiv.org/abs/2101.03961",
    note: "Showed that 1 expert for each word is enough. The training demo and the full-expert demo above follow this paper.",
  },
  {
    title: "Mixtral of Experts",
    authors: "Jiang and others",
    where: "arXiv:2401.04088, 2024",
    url: "https://arxiv.org/abs/2401.04088",
    note: "An open model with 8 experts in each layer, 2 used: 47 billion numbers in total, 13 billion for each word.",
  },
  {
    title: "DeepSeekMoE: Towards Ultimate Expert Specialization in Mixture-of-Experts Language Models",
    authors: "Dai and others",
    where: "arXiv:2401.06066, 2024",
    url: "https://arxiv.org/abs/2401.06066",
    note: "Many smaller experts, plus a few shared ones that run for every word.",
  },
  {
    title: "DeepSeek-V3 Technical Report",
    authors: "DeepSeek-AI",
    where: "arXiv:2412.19437, 2024",
    url: "https://arxiv.org/abs/2412.19437",
    note: "In most layers, 256 experts with 8 used, plus 1 shared: 671 billion numbers in total, 37 billion for each word.",
  },
];

const RESOURCES: Resource[] = [
  {
    title: "A Visual Guide to Mixture of Experts",
    source: "Maarten Grootendorst",
    url: "https://newsletter.maartengrootendorst.com/p/a-visual-guide-to-mixture-of-experts",
    kind: "book",
    note: "More than 50 pictures of routers, experts and load balancing. The best next step after this page.",
  },
  {
    title: "A Visual Guide to Mixture of Experts (MoE) in LLMs",
    source: "Maarten Grootendorst",
    url: "https://www.youtube.com/watch?v=sOPDGQjFcuM",
    kind: "video",
    note: "The same guide as a video, if you'd rather watch.",
  },
  {
    title: "Mixture of Experts Explained",
    source: "Hugging Face",
    url: "https://huggingface.co/blog/moe",
    kind: "book",
    note: "The history, how these models are trained, and how they are served to users.",
  },
];

const INK = [C.teal, C.amber, C.violet, C.sky];
const GRID = 16;
const STEPS_PER_TICK = 25;
const billions = (n: number) => `${(n / 1e9).toFixed(1)}B`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Which expert handles each part of the map, with the expert's number in its area. */
const RouteMap: React.FC<{ model: MoeModel; share: number[] }> = ({ model, share }) => {
  const cells = Array.from({ length: GRID * GRID }, (_, i) => {
    const col = i % GRID;
    const row = Math.floor(i / GRID);
    return { col, row, expert: route(model, ((col + 0.5) / GRID) * 2 - 1, 1 - ((row + 0.5) / GRID) * 2).expert };
  });
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  return (
    <svg viewBox="0 0 160 160" className="block h-auto w-full rounded-xl border border-ink/[0.08]" role="img" aria-label={`Map of which expert handles each point: ${share.map((s, k) => `expert ${k + 1} ${pct(s)}`).join(", ")}`}>
      {/* Opacity on the group, so overlapping edges don't show as lines. */}
      <g opacity={0.75}>
        {cells.map((c) => (
          <rect key={`${c.col}-${c.row}`} x={c.col * 10} y={c.row * 10} width={10.3} height={10.3} fill={INK[c.expert]} />
        ))}
      </g>
      <path d="M80,0 V160 M0,80 H160" stroke={C.fg} strokeWidth={1} strokeDasharray="4 3" />
      {INK.map((_, k) => {
        const own = cells.filter((c) => c.expert === k);
        if (own.length < 8) return null;
        const x = mean(own.map((c) => c.col * 10 + 5));
        const y = mean(own.map((c) => c.row * 10 + 5));
        return (
          <g key={k}>
            <circle cx={x} cy={y} r={8} fill="hsl(var(--background))" />
            <text x={x} y={y + 3.6} textAnchor="middle" fontSize={10} fontWeight={700} fill={C.fg}>
              {k + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

const TrainDemo: React.FC = () => {
  const [seed, setSeed] = React.useState(4);
  const [models, setModels] = React.useState(() => PUSHES.map(() => makeModel(4)));
  const [playing, setPlaying] = React.useState(false);
  const done = models[0].step;
  const finished = done >= TOTAL_STEPS;
  const active = playing && !finished;

  React.useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setModels((ms) => (ms[0].step >= TOTAL_STEPS ? ms : ms.map((m, i) => train(m, PUSHES[i].alpha, STEPS_PER_TICK)))), 60);
    return () => window.clearInterval(id);
  }, [active]);

  const restart = (next: number, play: boolean) => {
    setSeed(next);
    setModels(PUSHES.map(() => makeModel(next)));
    setPlaying(play);
  };
  const results = React.useMemo(() => models.map((m) => evaluate(m)), [models]);
  const idle = results[0].share.filter((s) => s < IDLE_SHARE).length;
  const [none, gentle, strong] = results.map((r) => r.loss.toFixed(3));
  const verdict = finished
    ? `With no push, ${idle === 0 ? "every expert got some work" : idle === 1 ? "1 expert ended up with almost no work" : `${idle} experts ended up with almost no work`}, and the error is ${none}. With a gentle push it is ${gentle}. With too strong a push it is ${strong}.`
    : done
      ? "Watch the bars. An expert that is picked more gets more practice, so it is picked even more."
      : "Press “Train all three” and watch the colours.";

  return (
    <Surface variant="card" radius="2xl" className="space-y-5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button className="min-h-11 rounded-full px-5" onClick={() => (finished ? restart(seed, true) : setPlaying(!playing))}>
          {finished ? "Train again" : active ? "Pause" : done ? "Carry on" : "Train all three"}
        </Button>
        <Button variant="outline" className="min-h-11 rounded-full px-5" onClick={() => restart((seed % STARTS) + 1, false)}>
          New random start
        </Button>
        <p className="text-sm tabular-nums text-muted-foreground">
          Start {seed} · {done.toLocaleString("en-US")} of {TOTAL_STEPS.toLocaleString("en-US")} training steps
        </p>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        {PUSHES.map((p, i) => (
          <div key={p.label} className="mx-auto w-full min-w-0 max-w-sm space-y-3">
            <h3 className="font-semibold text-foreground">{p.label}</h3>
            <RouteMap model={models[i]} share={results[i].share} />
            <div className="space-y-1.5">
              {results[i].share.map((s, k) => (
                <div key={k} className="grid grid-cols-[4rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Expert {k + 1}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-ink/[0.06]">
                    <span className="block h-full rounded-full" style={{ width: `${s * 100}%`, background: INK[k] }} />
                  </span>
                  <span className="text-right font-mono tabular-nums text-foreground">{pct(s)}</span>
                </div>
              ))}
            </div>
            <dl>
              <Stat label="Error (lower is better)" value={results[i].loss.toFixed(3)} />
            </dl>
          </div>
        ))}
      </div>
      <p className="min-h-[3rem] text-sm text-foreground" role="status">
        {verdict}
      </p>
      <div className="max-w-3xl space-y-2 text-sm leading-relaxed text-muted-foreground">
        <p>
          Colours show which expert handles each part of the map. The dashed lines are the four quarters. We trained {STARTS} random starts. With no
          push, not one of them gave all {EXPERTS} experts at least 5% of the work. With a gentle push all 30 did, and in 28 of the 30 the error was
          lower. Too strong a push shares the work evenly, but sends points to the wrong expert just to be fair.
        </p>
        <p>
          Real models had the same problem. In the 2017 paper, the busiest expert got about 18 times the average load without this push, and about
          1.1 times with it.
        </p>
      </div>
    </Surface>
  );
};

const MixtureOfExpertsVisualizer: React.FC = () => {
  const [word, setWord] = React.useState(1);
  const steps = React.useMemo(() => routeSteps(WORDS[word]), [word]);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 2500 });
  const step = player.current;

  const [spread, setSpread] = React.useState(1);
  const [factor, setFactor] = React.useState(1);
  const { load } = SPREADS[spread];
  const filled = fillExperts(load, factor);

  const [experts, setExperts] = React.useState(8);
  const [wanted, setWanted] = React.useState(2);
  const used = Math.min(wanted, experts);
  const size = modelSize(experts, used);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={moeFigures} />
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
      <section aria-labelledby="moe-one-title" className="space-y-4">
        <SectionTitle id="moe-one-title" kicker="Step by step" title="Follow one word through the layer">
          <p>
            In{" "}
            <a href="/visualize/transformer" className="text-primary underline-offset-2 hover:underline">
              a Transformer
            </a>
            , every layer ends with a feed-forward network. Here that one network is replaced by 8 smaller ones, the experts, and a router that picks 2
            of them for each word.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <Segmented label="Pick a word" value={word} onChange={setWord} disabled={player.status === "running"} options={WORDS.map((w, i) => ({ value: i, label: w.word }))} />
          <div className="min-h-[5.5rem] space-y-1" aria-live="polite">
            <h3 className="font-semibold text-foreground">{step ? step.title : `The word “${WORDS[word].word}” arrives`}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{step ? step.explanation : "Press Step to send it into the layer, one stage at a time."}</p>
          </div>
          <ol className="grid grid-cols-4 gap-2 lg:grid-cols-8">
            {WORDS[word].scores.map((score, i) => {
              const place = step ? step.chosen.indexOf(i) : -1;
              const decided = !!step && step.chosen.length > 0;
              return (
                <li
                  key={i}
                  className={cn(
                    "min-w-0 rounded-xl border-2 px-1 py-2.5 text-center transition-opacity",
                    place >= 0 ? "border-viz-current bg-viz-current/10" : "border-ink/[0.08]",
                    decided && place < 0 && "opacity-50",
                  )}
                >
                  <span className="block text-xs text-muted-foreground">Expert {i + 1}</span>
                  <span className="block font-mono text-lg font-semibold tabular-nums text-foreground">{step ? score.toFixed(1).replace("-", "−") : "·"}</span>
                  <span className="block min-h-5 text-sm font-semibold text-viz-current">{step && place >= 0 && step.shares.length > 0 ? pct(step.shares[place]) : ""}</span>
                </li>
              );
            })}
          </ol>
          <p className="rounded-xl border border-ink/[0.06] bg-well/25 px-4 py-3 text-sm font-medium text-foreground">
            {step?.phase === "mix"
              ? `Result = ${step.shares[0].toFixed(2)} × expert ${step.chosen[0] + 1}'s answer + ${step.shares[1].toFixed(2)} × expert ${step.chosen[1] + 1}'s answer`
              : `The word: “${WORDS[word].word}”`}
          </p>
          <VisualizerControls
            status={player.status}
            onPlay={player.play}
            onPause={player.pause}
            onReset={player.reset}
            onStepForward={player.stepForward}
            onStepBack={player.stepBack}
            delayMs={player.delayMs}
            onDelayChange={player.setDelayMs}
            minDelayMs={1000}
            maxDelayMs={5000}
            stepMs={100}
            stepIndex={player.index}
            stepCount={player.stepCount}
          />
          <p className="text-xs text-muted-foreground">The scores are made-up examples. The sums on them are real.</p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="moe-train-title" className="space-y-4">
        <SectionTitle id="moe-train-title" kicker="Train it yourself" title="What if everyone picks the same expert?">
          <p>
            A tiny real model learns here, in your browser. Its input is a point on a map, and each quarter of the map follows a different rule. It has{" "}
            {EXPERTS} experts, and the router sends each point to 1. All three copies start exactly the same. Only one thing differs: how strongly the
            router is pushed to share the work.
          </p>
        </SectionTitle>
        <TrainDemo />
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="moe-full-title" className="space-y-4">
        <SectionTitle id="moe-full-title" kicker="A full expert" title="Too many words, too little room">
          <p>
            Words are handled in batches, and experts often sit on different machines. So each expert gets a fixed number of places. If more words want
            it than it has places, the extra ones skip the experts in this layer and carry on unchanged.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap gap-x-8 gap-y-4">
            <Segmented label={`How the ${BATCH_WORDS} words are spread`} value={spread} onChange={setSpread} options={SPREADS.map((s, i) => ({ value: i, label: s.label }))} />
            <Segmented label="Extra room (capacity factor)" value={factor} onChange={setFactor} options={FACTORS.map((f) => ({ value: f, label: `${f}×` }))} />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {load.map((n, i) => {
              const over = n - filled.capacity;
              return (
                <div key={i} className="min-w-0 space-y-2 rounded-xl border border-ink/[0.06] bg-well/20 p-3">
                  <h3 className="text-sm font-semibold text-foreground">Expert {i + 1}</h3>
                  <div className="flex flex-wrap gap-1.5" aria-hidden>
                    {Array.from({ length: Math.max(n, filled.capacity) }, (_, j) => (
                      <span
                        key={j}
                        className={cn(
                          "grid h-6 w-6 place-items-center rounded-md border-2 text-xs font-bold",
                          j >= filled.capacity ? "border-dashed border-destructive-bright text-destructive-bright" : j < n ? "border-viz-current bg-viz-current" : "border-dashed border-ink/25",
                        )}
                      >
                        {j >= filled.capacity ? "×" : ""}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">{over > 0 ? `${over} ${over === 1 ? "word skips" : "words skip"}` : over === 0 ? "Exactly full" : `${-over} empty`}</p>
                </div>
              );
            })}
          </div>
          <dl className="grid gap-2 sm:grid-cols-3" aria-live="polite">
            <Stat label="Places for each expert" value={filled.capacity} />
            <Stat label="Words that skip" value={filled.skipped} tone={filled.skipped ? C.redText : C.green} />
            <Stat label="Places paid for, not used" value={filled.empty} />
          </dl>
          <p className="text-sm leading-relaxed text-muted-foreground">
            More room means fewer skipped words, but more empty places that still cost work. Places = words ÷ experts × extra room. (Switch Transformer,
            2021)
          </p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="moe-size-title" className="space-y-4">
        <SectionTitle id="moe-size-title" kicker="Big but cheap" title="Size of the model, and work for each word">
          <p>Adding experts makes the model bigger. It doesn't make a word cost more, because each word still visits the same number of them.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-5 p-4 sm:p-5">
          <div className="grid gap-5 sm:grid-cols-2">
            {[
              { label: "Experts in each layer", value: experts, max: 16, set: setExperts },
              { label: "Experts used for each word", value: used, max: experts, set: setWanted },
            ].map((s) => (
              <div key={s.label} className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-muted-foreground">{s.label}</span>
                  <span className="font-mono tabular-nums text-foreground">{s.value}</span>
                </div>
                <Slider value={[s.value]} min={1} max={s.max} step={1} onValueChange={([v]) => s.set(v)} disabled={s.max === 1} aria-label={s.label} />
              </div>
            ))}
          </div>
          <dl className="grid gap-2 sm:grid-cols-3">
            <Stat label="Whole model" value={billions(size.total)} />
            <Stat label="Used for each word" value={billions(size.active)} tone={C.teal} />
            <Stat label="Memory to hold it" value={`${Math.round(size.memoryGB)} GB`} />
          </dl>
          <div className="h-4 overflow-hidden rounded-full bg-ink/[0.08]" aria-hidden>
            <div className="h-full rounded-full bg-viz-current" style={{ width: `${(size.active / size.total) * 100}%` }} />
          </div>
          <p className="text-sm text-foreground" aria-live="polite">
            {used === experts
              ? "Every expert is used for every word, so nothing is saved. This is just a normal model with more parts."
              : `Each word uses ${pct(size.active / size.total)} of the model. A normal model of the same size would do ${(size.total / size.active).toFixed(1)} times the work for each word.`}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Every other size is from Mixtral 8x7B: 32 layers, 4,096 numbers for each word. 8 experts with 2 used is Mixtral itself. B means billion
            numbers (parameters). Memory counts 2 bytes for each number.
          </p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="moe-learn-title" className="space-y-4">
        <SectionTitle id="moe-learn-title" kicker="What experts learn" title="Not “the maths expert”">
          <p>The name is misleading. Nobody tells an expert what to be good at, and most don't end up with a topic you could name.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-2">
          {[
            [
              "What was found in Mixtral (2024)",
              "The authors looked for topics and found no clear pattern: papers on biology and on philosophy used much the same experts. The choice looked closer to grammar. In code, the spaces that start a line kept going to the same experts.",
            ],
            [
              "What was found in 2017",
              "Experts did specialise, by grammar and by meaning. One was used when “a” introduces the object of a phrase about importance or leadership. That is a job, but not a subject.",
            ],
          ].map(([title, body]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </Surface>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="moe-trade-title" className="space-y-4">
        <SectionTitle id="moe-trade-title" kicker="Gain and give up" title="When is it worth it?">
          <p>Compare it with a normal model that does the same work for each word.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="overflow-x-auto p-0" tabIndex={0} role="region" aria-label="Trade-offs table">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                {["Choice", "You gain", "You give up", "Choose differently when"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TRADES.map(([choice, ...rest]) => (
                <tr key={choice} className="border-t border-ink/[0.06] align-top">
                  <th scope="row" className="px-4 py-3 font-semibold text-foreground">
                    {choice}
                  </th>
                  {rest.map((cell) => (
                    <td key={cell} className="px-4 py-3 leading-relaxed text-muted-foreground">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="moe-papers-title" className="space-y-4">
        <SectionTitle id="moe-papers-title" kicker="The papers" title="Where this comes from">
          <p>From a small idea in 1991 to some of today's largest open models.</p>
        </SectionTitle>
        <ol className="space-y-3">
          {PAPERS.map((p) => (
            <Surface key={p.url} as="li" variant="card" radius="2xl" className={cn("list-none space-y-1 p-4", p.main && "ring-1 ring-primary")}>
              <p>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-2 hover:underline">
                  {p.title}
                </a>
                {p.main && <span className="text-sm font-semibold text-foreground"> · The main paper</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {p.authors}. {p.where}.
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">{p.note}</p>
            </Surface>
          ))}
        </ol>
      </section>

      <Resources id="moe-res-title" items={RESOURCES} />

      <div id="moe-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={mixtureOfExpertsGuide} activeStageId={step ? mixtureOfExpertsGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default MixtureOfExpertsVisualizer;
