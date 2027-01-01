// Words pushed through the model, with and without the cache, as the reply grows.

import * as React from "react";

import { wordsProcessed } from "../../../lib/ml/kvCache";
import { C } from "../colors";
import { Stat } from "../shared";
import { Dial } from "./controls";

const LONGEST = 1000;
const W = 420;
const H = 190;
const PAD = { l: 14, r: 14, t: 26, b: 26 };
const whole = (n: number) => n.toLocaleString("en-US");

export const SavingsDemo: React.FC = () => {
  const [prompt, setPrompt] = React.useState(200);
  const [reply, setReply] = React.useState(300);
  const now = wordsProcessed(prompt, reply);
  const top = wordsProcessed(prompt, LONGEST).without;
  const x = (r: number) => PAD.l + (r / LONGEST) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (v / top) * (H - PAD.t - PAD.b);
  const line = (key: "without" | "with") =>
    Array.from({ length: 51 }, (_, i) => {
      const r = Math.max(1, (i / 50) * LONGEST);
      return `${i ? "L" : "M"}${x(r).toFixed(1)},${y(wordsProcessed(prompt, r)[key]).toFixed(1)}`;
    }).join(" ");
  return (
    <div className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Dial label="Words in the prompt" value={prompt} min={10} max={1000} step={10} onChange={setPrompt} />
        <Dial label="Words in the reply" value={reply} min={10} max={LONGEST} step={10} onChange={setReply} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block h-auto w-full max-w-xl" role="img" aria-label={`For a reply of ${reply} words: ${whole(now.without)} words processed without a cache, ${whole(now.with)} with one`}>
        <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke={C.grid} />
        <path d={`${line("without")} L${x(LONGEST)},${H - PAD.b} L${x(1)},${H - PAD.b} Z`} fill={C.red} opacity={0.1} />
        <path d={line("without")} fill="none" stroke={C.red} strokeWidth={2.5} />
        <path d={line("with")} fill="none" stroke={C.teal} strokeWidth={2.5} />
        <line x1={x(reply)} x2={x(reply)} y1={PAD.t - 6} y2={H - PAD.b} stroke={C.fg} strokeDasharray="4 4" />
        <circle cx={x(reply)} cy={y(now.without)} r={5} fill={C.red} />
        <circle cx={x(reply)} cy={y(now.with)} r={5} fill={C.teal} />
        <text x={PAD.l} y={14} fontSize={13} fill={C.muted}>
          words processed
        </text>
        <text x={W - PAD.r} y={H - 8} textAnchor="end" fontSize={13} fill={C.muted}>
          longer reply →
        </text>
      </svg>
      <dl className="grid gap-2 sm:grid-cols-3" aria-live="polite">
        <Stat label="Without a cache" value={whole(now.without)} tone={C.redText} />
        <Stat label="With a cache" value={whole(now.with)} tone={C.teal} />
        <Stat label="Work with the cache" value={`${(now.without / now.with).toFixed(now.without / now.with < 10 ? 1 : 0)}× less`} />
      </dl>
      <div className="max-w-3xl space-y-2 text-sm leading-relaxed text-muted-foreground">
        <p>
          Without a cache, every new word sends the whole text through the model again. Double a long reply, and the work grows up to four times. With the cache,
          it doubles at most.
        </p>
        <p>
          <strong className="text-foreground">Real speed-ups are smaller than this count.</strong> A graphics card reads many words side by side, so repeating them costs less
          time than you'd expect. In{" "}
          <a href="https://huggingface.co/blog/not-lain/kv-caching" target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-2 hover:underline">
            one test on a small model
          </a>
          , writing up to 300 words took 11.7 seconds with the cache and 61 without: about 5 times faster.
        </p>
      </div>
    </div>
  );
};
