// Take a change made by full fine-tuning and rebuild it from its strongest
// patterns, to see why a low rank can be enough.

import * as React from "react";

import { accuracy, H, patterns, samples, strongest, withChange } from "../../../lib/ml/lora";
import { BASE, FULL_CHANGE } from "../../../lib/ml/loraWeights";
import { Surface } from "../../ui/surface";
import { C } from "../colors";
import { Segmented, Stat } from "../shared";
import { pct } from "./parts";

const TEST = samples("new", 500, 22);
const CHOICES = [0, 1, 2, 3, 4, 6];
const BARS = 8;
const BIGGEST = Math.max(...FULL_CHANGE.map(Math.abs));

const Heat: React.FC<{ values: number[]; title: string }> = ({ values, title }) => (
  <figure className="m-0 min-w-0 space-y-2">
    <svg viewBox={`0 0 ${H * 6} ${H * 6}`} className="block h-auto w-full rounded-xl border border-ink/[0.08] bg-well/20" role="img" aria-label={title}>
      {values.map((v, i) => (
        <rect key={i} x={(i % H) * 6} y={Math.floor(i / H) * 6} width={6} height={6} fill={v > 0 ? C.amber : C.teal} opacity={Number(Math.min(1, (Math.abs(v) / BIGGEST) * 2.2).toFixed(2))} />
      ))}
    </svg>
    <figcaption className="text-sm text-muted-foreground">{title}</figcaption>
  </figure>
);

export const PatternDemo: React.FC = () => {
  const [k, setK] = React.useState(1);
  const found = React.useMemo(() => patterns(FULL_CHANGE), []);
  const copy = React.useMemo(() => strongest(found, k), [found, k]);
  const score = React.useMemo(() => accuracy(withChange(BASE, copy), TEST), [copy]);
  const whole = React.useMemo(() => accuracy(withChange(BASE, FULL_CHANGE), TEST), []);
  return (
    <Surface variant="card" radius="2xl" className="space-y-5 p-4 sm:p-5">
      <Segmented label="Patterns kept" value={k} onChange={setK} options={CHOICES.map((v) => ({ value: v, label: String(v) }))} />
      <div className="mx-auto grid max-w-2xl grid-cols-2 gap-4">
        <Heat values={FULL_CHANGE} title={`The full change: ${H * H} numbers`} />
        <Heat values={copy} title={k ? `Rebuilt from ${k} ${k === 1 ? "pattern" : "patterns"}: ${2 * H * k} numbers` : "No change kept"} />
      </div>
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">How strong each pattern is, strongest first</p>
        <div className="flex h-24 items-end gap-1.5" role="img" aria-label={`Strengths: ${found.values.slice(0, BARS).map((v) => v.toFixed(1)).join(", ")}, and the other ${H - BARS} are smaller still`}>
          {found.values.slice(0, BARS).map((v, i) => (
            <div key={i} className="min-w-0 flex-1 rounded-t" style={{ height: `${Math.max(3, (v / found.values[0]) * 100)}%`, background: i < k ? C.teal : C.idle, opacity: i < k ? 1 : 0.4 }} />
          ))}
        </div>
      </div>
      <dl className="grid gap-2 sm:grid-cols-2" aria-live="polite">
        <Stat label="Score on the new task" value={pct(score)} tone={score > 0.9 ? C.green : undefined} />
        <Stat label="Score with the full change" value={pct(whole)} />
      </dl>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        Here we trained all {H * H} numbers of the middle matrix, then threw most of the result away. Two patterns already do most of the job. Each pattern is one
        column times one row, which is exactly what one rank of B × A can store. The LoRA paper saw the same thing in GPT-3: the useful part of the change sat in
        a few directions.
      </p>
    </Surface>
  );
};
