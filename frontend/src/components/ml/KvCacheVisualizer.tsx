// The KV cache: a reply written with and without it, the work it saves, why
// reading and writing differ, the memory it needs, three ways to shrink it,
// and reusing it between requests.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { kvCacheGuide, kvCacheGuideStepFor } from "../../lib/guides/mlGuides";
import { generate } from "../../lib/ml/kvCache";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { kvCacheFigures } from "./figures/kvCacheFigures";
import { GenerateScene, SceneKey } from "./kvCache/GenerateScene";
import { MemoryDemo } from "./kvCache/MemoryDemo";
import { PhaseDemo } from "./kvCache/PhaseDemo";
import { PrefixDemo } from "./kvCache/PrefixDemo";
import { SavingsDemo } from "./kvCache/SavingsDemo";
import { ShrinkDemo } from "./kvCache/ShrinkDemo";
import { SectionTitle } from "./mathBlocks";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures, Segmented, Stat } from "./shared";

const JUMPS: [string, string][] = [
  ["#kv-write-title", "Write a reply"],
  ["#kv-save-title", "The work saved"],
  ["#kv-phase-title", "Reading and writing"],
  ["#kv-memory-title", "The memory it needs"],
  ["#kv-shrink-title", "Make it smaller"],
  ["#kv-reuse-title", "Use it twice"],
  ["#kv-choose-title", "Gain and give up"],
  ["#kv-papers-title", "The papers"],
  ["#kv-guide", "Summary"],
];

const STEPS = { on: generate(true), off: generate(false) };
const link = "text-primary underline-offset-2 hover:underline";

const TRADES = [
  ["Keep a KV cache", "Each new word needs only its own work, and the answers don't change", "Memory that grows with every word and every user", "You are training, where the whole text is read at once anyway"],
  ["Share keys and values between heads", "A cache 4 times smaller in Llama 3.1 8B, and faster writing", "A little quality, and it has to be built into the model", "You can't train or change the model"],
  ["Store them in fewer bits", "Up to 8 times smaller, without retraining", "Some accuracy, more so at 2 bits", "You have memory to spare"],
  ["Drop the middle of the text", "The cache stops growing, so the model can keep writing", "Whatever was dropped is forgotten", "The answer may depend on something said early on"],
  ["Reuse the start of the prompt", "A faster first word, and a smaller bill", "The start must match exactly, and the cache takes up space while it waits", "Every prompt is different"],
];

const PAPERS: { title: string; authors: string; where: string; url: string; note: string }[] = [
  {
    title: "Fast Transformer Decoding: One Write-Head is All You Need",
    authors: "Shazeer",
    where: "arXiv:1911.02150, 2019",
    url: "https://arxiv.org/abs/1911.02150",
    note: "All heads share one set of keys and values. Most of the waiting comes from moving them out of memory, so fewer of them means faster writing.",
  },
  {
    title: "GQA: Training Generalized Multi-Query Transformer Models from Multi-Head Checkpoints",
    authors: "Ainslie and others",
    where: "arXiv:2305.13245, 2023",
    url: "https://arxiv.org/abs/2305.13245",
    note: "The middle way: small groups of heads share. Quality close to the original, at nearly the speed of full sharing.",
  },
  {
    title: "SARATHI: Efficient LLM Inference by Piggybacking Decodes with Chunked Prefills",
    authors: "Agrawal and others",
    where: "arXiv:2308.16369, 2023",
    url: "https://arxiv.org/abs/2308.16369",
    note: "Measured reading against writing. The cost ratios in the demo above are from its Figure 3.",
  },
  {
    title: "Efficient Memory Management for Large Language Model Serving with PagedAttention",
    authors: "Kwon and others",
    where: "arXiv:2309.06180, 2023",
    url: "https://arxiv.org/abs/2309.06180",
    note: "The vLLM paper. Older systems reserved room for the longest possible reply, so only 20 to 38% of the cache memory held real data. Splitting the cache into small blocks fixed that, and served 2 to 4 times more requests without making anyone wait longer.",
  },
  {
    title: "Efficient Streaming Language Models with Attention Sinks",
    authors: "Xiao and others",
    where: "arXiv:2309.17453, 2023",
    url: "https://arxiv.org/abs/2309.17453",
    note: "Why you can't simply drop the oldest words: models lean on the first few. Keep 4 of them, and the text can run to millions of words.",
  },
  {
    title: "KIVI: A Tuning-Free Asymmetric 2bit Quantization for KV Cache",
    authors: "Liu and others",
    where: "arXiv:2402.02750, 2024",
    url: "https://arxiv.org/abs/2402.02750",
    note: "Stores the cache in 2 bits for each number, with almost the same quality on the Llama, Falcon and Mistral models it tested.",
  },
];

const RESOURCES: Resource[] = [
  {
    title: "Understanding and Coding the KV Cache in LLMs from Scratch",
    source: "Sebastian Raschka",
    url: "https://magazine.sebastianraschka.com/p/coding-the-kv-cache-in-llms",
    kind: "article",
    note: "Adds a cache to a small GPT in Python, one change at a time. The best next step if you want to build one.",
  },
  {
    title: "Caching",
    source: "Hugging Face Transformers",
    url: "https://huggingface.co/docs/transformers/cache_explanation",
    kind: "docs",
    note: "How the cache works inside the library most people use, and how to update it yourself.",
  },
  {
    title: "Automatic Prefix Caching",
    source: "vLLM",
    url: "https://docs.vllm.ai/en/stable/design/prefix_caching/",
    kind: "docs",
    note: "How a real server finds and reuses matching blocks between requests.",
  },
];

const KvCacheVisualizer: React.FC = () => {
  const [cache, setCache] = React.useState<"off" | "on">("off");
  const player = useAlgorithmPlayer(STEPS[cache], { initialDelayMs: 1800 });
  const step = player.current;
  const out = step?.out ?? [];

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={kvCacheFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      <section aria-labelledby="kv-write-title" className="space-y-4">
        <SectionTitle id="kv-write-title" kicker="Step by step" title="Write a reply, with and without a cache">
          <p>
            The model finishes “The cat sat on the…”. Run it with the cache off and watch the red boxes: they are work it has already done. Then turn the cache on
            and run it again. New to keys, values and queries? Start with{" "}
            <a href="/visualize/attention" className={link}>
              Self-Attention
            </a>
            .
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <Segmented
            label="Cache"
            value={cache}
            onChange={setCache}
            options={[
              { value: "off", label: "Off" },
              { value: "on", label: "On" },
            ]}
          />
          <div className="grid items-center gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-3">
              <GenerateScene step={step} />
              <SceneKey />
            </div>
            <div className="min-h-[8rem] space-y-1" aria-live="polite">
              <h3 className="font-semibold text-foreground">{step ? step.title : "Five words in the prompt"}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{step ? step.explanation : "Press Start to watch the reply being written, or Step to go one stage at a time."}</p>
            </div>
          </div>
          <dl className="grid gap-2 sm:grid-cols-3">
            <Stat label="Keys made so far" value={step?.total ?? 0} />
            <Stat label="Of those, made again" value={step?.repeats ?? 0} tone={step?.repeats ? C.redText : undefined} />
            <Stat label="Attention's result" value={out.length ? out.map((v) => v.toFixed(2)).join("  ") : "–"} />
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
            minDelayMs={600}
            maxDelayMs={4000}
            stepMs={100}
            stepIndex={player.index}
            stepCount={player.stepCount}
          />
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Compare the last box at the same step with the cache on and off: the numbers are identical. The cache changes the work, not the answer. The sums here are
            real, from one tiny attention layer. The words were chosen by us, because a layer this small can't write. A real model repeats this in every layer of the{" "}
            <a href="/visualize/transformer" className={link}>
              Transformer
            </a>
            .
          </p>
        </Surface>
      </section>

      <section aria-labelledby="kv-save-title" className="space-y-4">
        <SectionTitle id="kv-save-title" kicker="Count it" title="How much work is saved?">
          <p>
            The longer the reply, the bigger the saving. We say “word” on this page, but models really count tokens, which are often{" "}
            <a href="/visualize/tokenization" className={link}>
              pieces of words
            </a>
            .
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <SavingsDemo />
        </Surface>
      </section>

      <section aria-labelledby="kv-phase-title" className="space-y-4">
        <SectionTitle id="kv-phase-title" kicker="Two phases" title="Reading is quick, writing is slow">
          <p>
            The model first reads your whole prompt at once. This is called <strong className="text-foreground">prefill</strong>, and it fills the cache. Then it writes
            one word at a time, which is called <strong className="text-foreground">decode</strong>. That's why a chatbot pauses
            before its first word, and then the rest stream out. The longer your prompt, the longer the pause.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <PhaseDemo />
        </Surface>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Why is writing so slow? For each word, the card must load the whole model and the cache from its memory, to do only a little maths. Most of the time it's
          waiting for data. Handling several requests together helps, because they share one trip through the model.
        </p>
      </section>

      <section aria-labelledby="kv-memory-title" className="space-y-4">
        <SectionTitle id="kv-memory-title" kicker="The cost" title="How fast does it fill a graphics card?">
          <p>Every person chatting needs a cache of their own. Pick a model, a length and a card, then add people until it runs out.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <MemoryDemo />
        </Surface>
      </section>

      <section aria-labelledby="kv-shrink-title" className="space-y-4">
        <SectionTitle id="kv-shrink-title" kicker="Make it smaller" title="Three ways to shrink it">
          <p>
            Each one gives something up. You can combine them, but the losses add up too. Storing numbers in fewer bits is also how{" "}
            <a href="/visualize/lora" className={link}>
              QLoRA
            </a>{" "}
            fits a big model on one card.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <ShrinkDemo />
        </Surface>
      </section>

      <section aria-labelledby="kv-reuse-title" className="space-y-4">
        <SectionTitle id="kv-reuse-title" kicker="Use it twice" title="Two prompts that start the same">
          <p>
            A shop's chatbot sends the same rules with every question. If a new prompt starts with the same words, its keys and values are the same too, so a server can
            keep them. This is called <strong className="text-foreground">prefix caching</strong>, or prompt caching.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <PrefixDemo />
        </Surface>
      </section>

      <section aria-labelledby="kv-choose-title" className="space-y-4">
        <SectionTitle id="kv-choose-title" kicker="Gain and give up" title="When should you use each one?" />
        <Surface variant="card" radius="2xl" className="overflow-x-auto p-0" tabIndex={0} role="region" aria-label="Trade-offs table">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                {["Choice", "You gain", "You give up", "Not worth it when"].map((h) => (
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

      <section aria-labelledby="kv-papers-title" className="space-y-4">
        <SectionTitle id="kv-papers-title" kicker="The papers" title="Where this comes from" />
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

      <Resources id="kv-res-title" items={RESOURCES} />

      <div id="kv-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={kvCacheGuide} activeStageId={step ? kvCacheGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default KvCacheVisualizer;
