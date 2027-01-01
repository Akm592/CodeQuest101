// Fine-tuning and LoRA: the two thin matrices, one layer by hand, a small
// network fine-tuned both ways, adapters to swap, why a low rank is enough,
// the memory it takes, and where it falls short.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { loraGuide, loraGuideStepFor } from "../../lib/guides/mlGuides";
import { layerSteps, TRAIN_POINTS } from "../../lib/ml/lora";
import { cn } from "../../lib/utils";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { loraFigures } from "./figures/loraFigures";
import { AdapterDemo } from "./lora/AdapterDemo";
import { LayerScene } from "./lora/LayerScene";
import { MemoryDemo } from "./lora/MemoryDemo";
import { PatternDemo } from "./lora/PatternDemo";
import { RankScene } from "./lora/RankScene";
import { TrainDemo } from "./lora/TrainDemo";
import { SectionTitle } from "./mathBlocks";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures } from "./shared";

const JUMPS: [string, string][] = [
  ["#lora-why-title", "Why fine-tune?"],
  ["#lora-rank-title", "Two thin matrices"],
  ["#lora-layer-title", "One layer by hand"],
  ["#lora-train-title", "Train it yourself"],
  ["#lora-plug-title", "Plug and unplug"],
  ["#lora-pattern-title", "Why it works"],
  ["#lora-memory-title", "QLoRA"],
  ["#lora-limits-title", "Where it falls short"],
  ["#lora-choose-title", "What to choose"],
  ["#lora-papers-title", "The papers"],
  ["#lora-guide", "Summary"],
];

const STEPS = layerSteps();

const link = "text-primary underline-offset-2 hover:underline";

const WAYS: { title: string; body: React.ReactNode }[] = [
  { title: "Write a better prompt", body: "Tell the model what you want, with a few examples. Try this first: it costs nothing to change, and often it's enough." },
  {
    title: "Let it look things up",
    body: (
      <>
        If the model lacks facts, such as your prices or documents, fetch them and put them in the prompt. That's{" "}
        <a href="/visualize/rag" className={link}>
          RAG
        </a>
        , and the facts stay easy to update.
      </>
    ),
  },
  { title: "Fine-tune it", body: "Train it on your own examples. This suits behaviour more than facts: a fixed style or format, or a narrow job it must do the same way every time." },
];

const FINDINGS = [
  {
    title: "2021: as good as full fine-tuning",
    body: "The original paper matched or beat full fine-tuning on RoBERTa, DeBERTa, GPT-2 and GPT-3. On GPT-3, its smallest setup trained 4.7 million numbers instead of 175 billion.",
  },
  {
    title: "2024: it learns less, and forgets less",
    body: "On code and maths, LoRA at common low ranks did clearly worse than full fine-tuning. In return, the model kept more of its other skills.",
  },
  {
    title: "2025: it depends how you set it up",
    body: "Another lab found it matches full fine-tuning on small and medium datasets, if you adapt every layer and not just attention. Once the data holds more than the adapter can store, LoRA falls behind.",
  },
];

const TRADES = [
  ["A better prompt", "Nothing to train, and you can change it in seconds", "Long prompts cost more on every call", "The model keeps ignoring your format or style"],
  ["RAG", "Fresh facts, with sources you can show", "You have to build and run the search", "The problem is behaviour, not missing facts"],
  ["LoRA", "Small, cheap to train, easy to swap or undo", "May learn less than full fine-tuning", "You have a huge dataset or a very different domain"],
  ["QLoRA", "Large models on a single graphics card", "Usually slower to train than 16-bit LoRA", "The 16-bit model already fits with room to spare"],
  ["Full fine-tuning", "The most room to learn", "Far more memory, and a full copy for every job", "You need several versions, or have one graphics card"],
];

const PAPERS: { title: string; authors: string; where: string; url: string; note: string; main?: boolean }[] = [
  {
    title: "LoRA: Low-Rank Adaptation of Large Language Models",
    authors: "Hu and others",
    where: "arXiv:2106.09685, 2021",
    url: "https://arxiv.org/abs/2106.09685",
    note: "The main idea on this page: freeze W, start B at zero and A at random, train only those two, and scale the result by α/r.",
    main: true,
  },
  {
    title: "QLoRA: Efficient Finetuning of Quantized LLMs",
    authors: "Dettmers, Pagnoni, Holtzman and Zettlemoyer",
    where: "arXiv:2305.14314, 2023",
    url: "https://arxiv.org/abs/2305.14314",
    note: "Packs the frozen model into 4 bits and trains LoRA adapters on top. It needed adapters on every layer to match full fine-tuning.",
  },
  {
    title: "LoRA Learns Less and Forgets Less",
    authors: "Biderman and others",
    where: "arXiv:2405.09673, 2024",
    url: "https://arxiv.org/abs/2405.09673",
    note: "A careful comparison on code and maths. Full fine-tuning made changes of 10 to 100 times higher rank than common LoRA setups.",
  },
  {
    title: "LoRA Without Regret",
    authors: "Schulman and others",
    where: "Thinking Machines Lab blog, 2025",
    url: "https://www.thinkingmachines.ai/blog/lora/",
    note: "When LoRA matches full fine-tuning and when it can't, tested at ranks from 1 to 512. A lab's own blog post, not a peer-reviewed paper.",
  },
];

const RESOURCES: Resource[] = [
  {
    title: "Practical Tips for Finetuning LLMs Using LoRA",
    source: "Sebastian Raschka",
    url: "https://magazine.sebastianraschka.com/p/practical-tips-for-finetuning-llms",
    kind: "book",
    note: "What he learned from many experiments: which rank and alpha to try, and what QLoRA costs in speed.",
  },
  {
    title: "LoRA (Low-Rank Adaptation)",
    source: "Hugging Face LLM Course",
    url: "https://huggingface.co/docs/course/chapter11/4",
    kind: "course",
    note: "Fine-tune a real model with LoRA, load and swap adapters, then merge one in.",
  },
  {
    title: "LoRA in the PEFT library",
    source: "Hugging Face",
    url: "https://huggingface.co/docs/peft/developer_guides/lora",
    kind: "docs",
    note: "The library most people use, with the options and newer variants explained.",
  },
];

const LoraVisualizer: React.FC = () => {
  const player = useAlgorithmPlayer(STEPS, { initialDelayMs: 2500 });
  const step = player.current;
  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={loraFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      <section aria-labelledby="lora-why-title" className="space-y-4">
        <SectionTitle id="lora-why-title" kicker="Before you start" title="Do you need to fine-tune at all?">
          <p>Fine-tuning means training a finished model a little more, on your own examples. There are two cheaper things to try first.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-3">
          {WAYS.map((w, i) => (
            <Surface key={w.title} variant="card" radius="2xl" className={cn("space-y-1.5 p-4", i === 2 && "ring-1 ring-primary")}>
              <h3 className="font-semibold text-foreground">
                {i + 1}. {w.title}
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{w.body}</p>
            </Surface>
          ))}
        </div>
      </section>

      <section aria-labelledby="lora-rank-title" className="space-y-4">
        <SectionTitle id="lora-rank-title" kicker="The idea" title="Two thin matrices instead of one big one">
          <p>
            A model's knowledge sits in large matrices of numbers. Full fine-tuning changes all of them. LoRA freezes each matrix W and learns a change
            to add to it, written as two thin matrices, B × A. How thin they are is called the <strong className="text-foreground">rank</strong>.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <RankScene />
        </Surface>
      </section>

      <section aria-labelledby="lora-layer-title" className="space-y-4">
        <SectionTitle id="lora-layer-title" kicker="Step by step" title="One layer, by hand">
          <p>A tiny layer with 3 numbers in and 3 out, and an adapter of rank 1. Follow the input down both paths.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <div className="grid items-center gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <LayerScene step={step} />
            <div className="min-h-[8rem] space-y-1" aria-live="polite">
              <h3 className="font-semibold text-foreground">{step ? step.title : "An input arrives"}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{step ? step.explanation : "Press Start to follow it, or Step to go one stage at a time."}</p>
            </div>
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
            minDelayMs={1000}
            maxDelayMs={5000}
            stepMs={100}
            stepIndex={player.index}
            stepCount={player.stepCount}
          />
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Two details from the paper. B starts as all zeros, so at the beginning the change is zero and the model behaves exactly as before. And the change is
            multiplied by α ÷ r, a fixed setting for how loudly the adapter speaks. Here α = r, so it's multiplied by 1.
          </p>
        </Surface>
      </section>

      <section aria-labelledby="lora-train-title" className="space-y-4">
        <SectionTitle id="lora-train-title" kicker="Train it yourself" title="Full fine-tuning against LoRA">
          <p>
            A small real network learns here, in your browser. It already knows which side of one wavy line a point is on. Now the line has turned, and both
            copies must learn the new one from {TRAIN_POINTS} examples.
          </p>
        </SectionTitle>
        <TrainDemo />
      </section>

      <section aria-labelledby="lora-plug-title" className="space-y-4">
        <SectionTitle id="lora-plug-title" kicker="The best part" title="Unplug it, and the old model is back">
          <p>
            Both methods made the network forget. After full fine-tuning, the old numbers are overwritten, so you'd need a saved copy to go back. LoRA never
            touched them.
          </p>
        </SectionTitle>
        <AdapterDemo />
      </section>

      <section aria-labelledby="lora-pattern-title" className="space-y-4">
        <SectionTitle id="lora-pattern-title" kicker="Why it works" title="Most of the change is a few simple patterns">
          <p>
            How can so few numbers be enough? Take a change made by full training and split it into simple patterns, from strongest to weakest. This is the same
            maths that finds the main directions in{" "}
            <a href="/visualize/pca" className={link}>
              PCA
            </a>
            .
          </p>
        </SectionTitle>
        <PatternDemo />
      </section>

      <section aria-labelledby="lora-memory-title" className="space-y-4">
        <SectionTitle id="lora-memory-title" kicker="QLoRA" title="Fitting it on one graphics card">
          <p>
            LoRA trains very little, but the frozen model still has to be loaded. Since it never changes, QLoRA stores it roughly, in 4 bits for each number instead
            of 16. The adapter stays precise. Once the model is in use, it needs room for its{" "}
            <a href="/visualize/kvCache" className={link}>
              KV cache
            </a>{" "}
            too.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <MemoryDemo />
        </Surface>
      </section>

      <section aria-labelledby="lora-limits-title" className="space-y-4">
        <SectionTitle id="lora-limits-title" kicker="Be careful" title="Where LoRA falls short">
          <p>Is LoRA as good as full fine-tuning? Three studies, three answers. They tested different things, so they don't really disagree.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-3">
          {FINDINGS.map((f) => (
            <Surface key={f.title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{f.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{f.body}</p>
            </Surface>
          ))}
        </div>
      </section>

      <section aria-labelledby="lora-choose-title" className="space-y-4">
        <SectionTitle id="lora-choose-title" kicker="Gain and give up" title="What should you choose?" />
        <Surface variant="card" radius="2xl" className="overflow-x-auto p-0" tabIndex={0} role="region" aria-label="Choices table">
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

      <section aria-labelledby="lora-papers-title" className="space-y-4">
        <SectionTitle id="lora-papers-title" kicker="The papers" title="Where this comes from" />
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

      <Resources id="lora-res-title" items={RESOURCES} />

      <div id="lora-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={loraGuide} activeStageId={step ? loraGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default LoraVisualizer;
