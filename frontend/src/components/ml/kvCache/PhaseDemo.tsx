// Where the time goes: reading the prompt, then writing the reply.

import * as React from "react";

import { readingShare, WRITE_COST } from "../../../lib/ml/kvCache";
import { C } from "../colors";
import { Segmented } from "../shared";
import { Dial } from "./controls";

export const PhaseDemo: React.FC = () => {
  const [prompt, setPrompt] = React.useState(2000);
  const [reply, setReply] = React.useState(200);
  const [together, setTogether] = React.useState(1);
  const { share } = readingShare(prompt, reply, together);
  const pct = (v: number) => (v < 0.01 ? "under 1%" : v > 0.99 ? "over 99%" : `${Math.round(v * 100)}%`);
  const cost = WRITE_COST[together];
  return (
    <div className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Dial label="Words to read" value={prompt} min={100} max={20000} step={100} onChange={setPrompt} />
        <Dial label="Words to write" value={reply} min={10} max={1000} step={10} onChange={setReply} />
      </div>
      <Segmented label="Requests handled together" value={together} onChange={setTogether} options={[1, 2, 18].map((v) => ({ value: v, label: String(v) }))} />
      <div className="space-y-2" aria-live="polite">
        <div className="flex h-12 overflow-hidden rounded-xl border border-ink/[0.08]" role="img" aria-label={`Reading takes ${pct(share)} of the time and writing ${pct(1 - share)}`}>
          <div className="h-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${share * 100}%`, background: C.sky }} />
          <div className="h-full min-w-0 flex-1" style={{ background: C.violet }} />
        </div>
        <div className="flex justify-between gap-4 text-sm">
          <span className="text-foreground">
            <strong>Reading:</strong> {pct(share)}
          </span>
          <span className="text-right text-foreground">
            <strong>Writing:</strong> {pct(1 - share)}
          </span>
        </div>
      </div>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        Here, writing one word costs as much as reading {cost < 20 ? "about 17" : cost}. These ratios were{" "}
        <a href="https://arxiv.org/abs/2308.16369" target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-2 hover:underline">
          measured in 2023
        </a>{" "}
        on one graphics card, with a model of 13 billion numbers and texts of about 1,000 words. Other models and cards differ, and for much longer texts this is
        only a rough guide.
      </p>
    </div>
  );
};
