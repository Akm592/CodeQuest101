// Quantization: round a number, a block and a whole network, see why small
// blocks and uneven steps help, what real files lose, and which one to pick.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { quantizationGuide, quantizationGuideStepFor } from "../../lib/guides/mlGuides";
import { blockSteps } from "../../lib/ml/quantization";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { quantizationFigures } from "./figures/quantizationFigures";
import { SectionTitle } from "./mathBlocks";
import { BlockScene } from "./quantization/BlockScene";
import { NetDemo } from "./quantization/NetDemo";
import { OutlierDemo } from "./quantization/OutlierDemo";
import { PickDemo } from "./quantization/PickDemo";
import { RoundDemo } from "./quantization/RoundDemo";
import { ScoresDemo } from "./quantization/ScoresDemo";
import { StepsDemo } from "./quantization/StepsDemo";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures } from "./shared";

const JUMPS: [string, string][] = [
  ["#q-round-title", "Round a number"],
  ["#q-block-title", "Round a block"],
  ["#q-net-title", "Shrink a network"],
  ["#q-odd-title", "The odd one out"],
  ["#q-steps-title", "Smarter steps"],
  ["#q-lose-title", "What you lose"],
  ["#q-pick-title", "Which file to download"],
  ["#q-hurt-title", "Where it hurts"],
  ["#q-choose-title", "Ways to do it"],
  ["#q-papers-title", "The papers"],
  ["#q-guide", "Summary"],
];

const STEPS = blockSteps();
const link = "text-primary underline-offset-2 hover:underline";

const NAMES: [string, string][] = [
  ["Q4", "About 4 bits for each number. The real figure is higher, because the scales need room too."],
  ["K", "The newer method, with small blocks grouped inside bigger ones. An ending like _0 means the older, simpler method."],
  ["M", "Medium. S, M and L say how many parts of the model are kept at higher quality: small, medium or large."],
  ["F16", "Not shrunk: every number in 16 bits."],
];

const HURTS = [
  {
    title: "Maths and careful reasoning",
    body: "One slip spoils everything after it. In the test above, the smallest file lost more than 9 points on school maths, but only 4 on the average of all five tests.",
  },
  {
    title: "Hindi and other languages",
    body: "In one study of the Aya 23 models, reading scores in Hindi stayed level at 8 bits, and fell by about 7 to 8% at 4 bits. Languages that don't use the Latin alphabet tended to lose more.",
  },
  {
    title: "Things that tests don't catch",
    body: "In the same study, automatic tests in Japanese dropped by 1.7% on average. People who compared real answers found a 16% drop. So try it on your own questions.",
  },
  {
    title: "Going below 4 bits",
    body: "Each bit you drop halves the steps. From 16 to 8 you hardly notice. From 4 to 3, the steps that are left are too far apart for many weights.",
  },
];

const TRADES = [
  ["Plain rounding in blocks", "Quick, and needs no example text", "Some quality at 4 bits", "You need the best 4-bit result"],
  ["GPTQ", "Good quality at 3 or 4 bits. It adjusts the weights not yet rounded, to make up for each mistake", "Hours for a very large model, and some example text", "The model is small and changes often"],
  ["AWQ", "Protects the 1% or so of weights that matter most", "Some example text, to find out which those are", "You're running without a graphics card"],
  ["GGUF files (Q4_K_M and friends)", "One file that runs on laptops, with or without a graphics card", "Speed, next to a server built for graphics cards", "You serve many people at once"],
  ["Training with low bits from the start", "The smallest models of all: BitNet keeps only −1, 0 and 1", "A whole new training run", "You want to shrink a model that already exists"],
];

const PAPERS: { title: string; authors: string; where: string; url: string; note: string }[] = [
  {
    title: "LLM.int8(): 8-bit Matrix Multiplication for Transformers at Scale",
    authors: "Dettmers and others",
    where: "arXiv:2208.07339, 2022",
    url: "https://arxiv.org/abs/2208.07339",
    note: "Found that large models have a few odd, very big values that ruin 8-bit rounding. Keep those in 16 bits, and the rest can shrink without losing quality.",
  },
  {
    title: "GPTQ: Accurate Post-Training Quantization for Generative Pre-trained Transformers",
    authors: "Frantar and others",
    where: "arXiv:2210.17323, 2022",
    url: "https://arxiv.org/abs/2210.17323",
    note: "Shrank a model with 175 billion numbers to 3 or 4 bits in about four hours on a graphics card, with very little loss.",
  },
  {
    title: "The case for 4-bit precision: k-bit Inference Scaling Laws",
    authors: "Dettmers and Zettlemoyer",
    where: "arXiv:2212.09720, 2022",
    url: "https://arxiv.org/abs/2212.09720",
    note: "More than 35,000 experiments. For a fixed amount of memory, a bigger model at 4 bits was almost always the best use of it.",
  },
  {
    title: "QLoRA: Efficient Finetuning of Quantized LLMs",
    authors: "Dettmers and others",
    where: "arXiv:2305.14314, 2023",
    url: "https://arxiv.org/abs/2305.14314",
    note: "Introduced NF4, the uneven steps in the demo above, and trained LoRA adapters on top of a 4-bit model.",
  },
  {
    title: "AWQ: Activation-aware Weight Quantization for LLM Compression and Acceleration",
    authors: "Lin and others",
    where: "arXiv:2306.00978, 2023",
    url: "https://arxiv.org/abs/2306.00978",
    note: "Watches which weights matter when the model is running. Protecting about 1% of them removes much of the damage.",
  },
  {
    title: "How Does Quantization Affect Multilingual LLMs?",
    authors: "Marchisio and others",
    where: "arXiv:2407.03211, 2024",
    url: "https://arxiv.org/abs/2407.03211",
    note: "The study behind the Hindi and Japanese figures above. Maths suffered most of all.",
  },
  {
    title: "Which Quantization Should I Use? A Unified Evaluation of llama.cpp Quantization on Llama-3.1-8B-Instruct",
    authors: "Kurt",
    where: "arXiv:2601.14277, 2026",
    url: "https://arxiv.org/abs/2601.14277",
    note: "Tested the common GGUF files side by side. The scores on this page come from here.",
  },
];

const RESOURCES: Resource[] = [
  {
    title: "Quantization from the ground up",
    source: "Sam Rose, ngrok",
    url: "https://ngrok.com/blog/quantization",
    kind: "article",
    note: "A lovely interactive essay that also shows how a computer stores a decimal number.",
  },
  {
    title: "A Visual Guide to Quantization",
    source: "Maarten Grootendorst",
    url: "https://newsletter.maartengrootendorst.com/p/a-visual-guide-to-quantization",
    kind: "article",
    note: "More than 50 drawings. The place to go for GPTQ, GGUF and BitNet in more detail.",
  },
  {
    title: "Quantization overview",
    source: "Hugging Face Transformers",
    url: "https://huggingface.co/docs/transformers/quantization/overview",
    kind: "docs",
    note: "How to load a model in 8 or 4 bits with a few lines of Python, and how to choose a method.",
  },
  {
    title: "llama.cpp quantize",
    source: "GitHub",
    url: "https://github.com/ggml-org/llama.cpp/blob/master/tools/quantize/README.md",
    kind: "docs",
    note: "Makes the GGUF files yourself. Its table of sizes and speeds is where ours come from.",
  },
];

const QuantizationVisualizer: React.FC = () => {
  const player = useAlgorithmPlayer(STEPS, { initialDelayMs: 1800 });
  const step = player.current;

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={quantizationFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      <section aria-labelledby="q-round-title" className="space-y-4">
        <SectionTitle id="q-round-title" kicker="Start small" title="Round one number">
          <p>
            <strong className="text-foreground">Quantization</strong> means storing a number as the nearest of a few fixed steps. Move the number, then take bits away, and watch the mistake grow.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <RoundDemo />
        </Surface>
      </section>

      <section aria-labelledby="q-block-title" className="space-y-4">
        <SectionTitle id="q-block-title" kicker="Step by step" title="Round a block of numbers">
          <p>Real tools work on a small block at a time. Here are eight numbers going from exact values to 4 bits each, and back.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <BlockScene step={step} />
          <div className="min-h-[6.5rem] space-y-1" aria-live="polite">
            <h3 className="font-semibold text-foreground">{step ? step.title : "Eight exact numbers"}</h3>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{step ? step.explanation : "Press Start to round them, or Step to go one stage at a time."}</p>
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
        </Surface>
      </section>

      <section aria-labelledby="q-net-title" className="space-y-4">
        <SectionTitle id="q-net-title" kicker="Try it on a real network" title="How far can you squeeze it?">
          <p>Every weight in this small trained network gets rounded. Take away bits until its answers break, then change the scale and try again.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <NetDemo />
        </Surface>
      </section>

      <section aria-labelledby="q-odd-title" className="space-y-4">
        <SectionTitle id="q-odd-title" kicker="Why blocks help" title="One big number spoils the rest">
          <p>Make one number much bigger than the others. Then cut the row into smaller blocks.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <OutlierDemo />
        </Surface>
      </section>

      <section aria-labelledby="q-steps-title" className="space-y-4">
        <SectionTitle id="q-steps-title" kicker="Spend them well" title="Put the steps where the numbers are">
          <p>Sixteen steps don't have to be evenly spaced.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <StepsDemo />
        </Surface>
      </section>

      <section aria-labelledby="q-lose-title" className="space-y-4">
        <SectionTitle id="q-lose-title" kicker="Real files" title="What do you lose?">
          <p>
            Shared models often come as <strong className="text-foreground">GGUF</strong> files, with names like Q4_K_M. Each is the same model, squeezed by a different amount.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <ScoresDemo />
        </Surface>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Smaller files can write faster too, because there's less to fetch from memory for every word. In llama.cpp's own test of this model, Q4_K_M wrote 72 tokens a second and F16 wrote 29. Reading the
          prompt didn't get faster. The{" "}
          <a href="/visualize/kvCache" className={link}>
            KV cache page
          </a>{" "}
          shows why reading and writing are so different.
        </p>
      </section>

      <section aria-labelledby="q-pick-title" className="space-y-4">
        <SectionTitle id="q-pick-title" kicker="Your turn" title="Which file should you download?">
          <p>Pick a model and your memory. Then read the name like this:</p>
        </SectionTitle>
        <dl className="grid gap-3 sm:grid-cols-2">
          {NAMES.map(([name, meaning]) => (
            <div key={name} className="flex gap-3 rounded-xl border border-ink/[0.06] bg-well/20 p-3">
              <dt className="w-10 shrink-0 font-mono font-semibold text-primary">{name}</dt>
              <dd className="text-sm leading-relaxed text-muted-foreground">{meaning}</dd>
            </div>
          ))}
        </dl>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <PickDemo />
        </Surface>
      </section>

      <section aria-labelledby="q-hurt-title" className="space-y-4">
        <SectionTitle id="q-hurt-title" kicker="Be careful" title="Where it hurts most" />
        <div className="grid gap-4 sm:grid-cols-2">
          {HURTS.map((h) => (
            <Surface key={h.title} variant="card" radius="2xl" className="space-y-1.5 p-4 sm:p-5">
              <h3 className="font-semibold text-foreground">{h.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{h.body}</p>
            </Surface>
          ))}
        </div>
      </section>

      <section aria-labelledby="q-choose-title" className="space-y-4">
        <SectionTitle id="q-choose-title" kicker="Gain and give up" title="Ways to do it" />
        <Surface variant="card" radius="2xl" className="overflow-x-auto p-0" tabIndex={0} role="region" aria-label="Trade-offs table">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                {["Method", "You gain", "You give up", "Not worth it when"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TRADES.map(([method, ...rest]) => (
                <tr key={method} className="border-t border-ink/[0.06] align-top">
                  <th scope="row" className="px-4 py-3 font-semibold text-foreground">
                    {method}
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
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Want to train a shrunk model as well as run it? That's QLoRA, on the{" "}
          <a href="/visualize/lora" className={link}>
            Fine-Tuning &amp; LoRA page
          </a>
          .
        </p>
      </section>

      <section aria-labelledby="q-papers-title" className="space-y-4">
        <SectionTitle id="q-papers-title" kicker="The papers" title="Where this comes from" />
        <ol className="space-y-3">
          {PAPERS.map((p) => (
            <Surface key={p.url} as="li" variant="card" radius="2xl" className="list-none space-y-1 p-4">
              <p>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-2 hover:underline">
                  {p.title}
                </a>
              </p>
              <p className="text-xs text-muted-foreground">
                {p.authors}. {p.where}.
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">{p.note}</p>
            </Surface>
          ))}
        </ol>
      </section>

      <Resources id="q-res-title" items={RESOURCES} />

      <div id="q-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={quantizationGuide} activeStageId={step ? quantizationGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default QuantizationVisualizer;
