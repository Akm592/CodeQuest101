// The model and everyone's caches, sharing one card.

import * as React from "react";

import { cacheBytesPerToken, fitOnCard, MODELS } from "../../../lib/ml/kvCache";
import { C } from "../colors";
import { Segmented, Stat } from "../shared";
import { Dial } from "./controls";

const LENGTHS = [
  { value: 2048, label: "2,048" },
  { value: 4096, label: "4,096" },
  { value: 32768, label: "32,768" },
  { value: 131072, label: "131,072" },
];
const CARDS = [
  { value: 24, label: "24 GB" },
  { value: 80, label: "80 GB" },
  { value: 320, label: "4 × 80 GB" },
];
const gb = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} GB`;

export const MemoryDemo: React.FC = () => {
  const [modelIndex, setModelIndex] = React.useState(1);
  const [wanted, setWanted] = React.useState(4096);
  const [card, setCard] = React.useState(80);
  const [people, setPeople] = React.useState(20);
  const model = MODELS[modelIndex];
  const lengths = LENGTHS.filter((l) => l.value <= model.longest);
  const tokens = Math.min(wanted, model.longest);
  const fit = fitOnCard(model, tokens, card);
  const cache = fit.each * people;
  const needed = fit.weights + cache;
  const scale = Math.max(card, needed);
  const over = needed > card;
  const part = (v: number) => `${(v / scale) * 100}%`;
  const kb = cacheBytesPerToken(model) / 1024;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <Segmented label="Model" value={modelIndex} onChange={setModelIndex} options={MODELS.map((m, i) => ({ value: i, label: m.name }))} />
        <Segmented label="Words kept for each person" value={tokens} onChange={setWanted} options={lengths} />
        <Segmented label="Graphics memory" value={card} onChange={setCard} options={CARDS} />
      </div>
      <Dial label="People at the same time" value={people} min={1} max={250} onChange={setPeople} />
      <div className="space-y-2">
        <div className="relative h-14 overflow-hidden rounded-xl border border-ink/[0.12] bg-ink/[0.04]" role="img" aria-label={`The model takes ${gb(fit.weights)} and the caches ${gb(cache)}, out of ${card} GB${over ? ". It doesn't fit" : ""}`}>
          <div className="flex h-full">
            <div className="h-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: part(fit.weights), background: C.idle }} />
            <div className="h-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: part(cache), background: over ? C.red : C.teal }} />
          </div>
          {over && <div className="absolute inset-y-0 w-0.5 bg-foreground" style={{ left: part(card) }} />}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
          {[
            [`The model: ${gb(fit.weights)}`, C.idle],
            [`The caches: ${gb(cache)}`, over ? C.red : C.teal],
          ].map(([label, color]) => (
            <li key={label} className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm" style={{ background: color }} aria-hidden="true" />
              {label}
            </li>
          ))}
          {over && <li>The line marks where the memory ends.</li>}
        </ul>
      </div>
      <dl className="grid gap-2 sm:grid-cols-3" aria-live="polite">
        <Stat label="Cache for one word" value={`${kb} KB`} />
        <Stat label="Cache for one person" value={gb(fit.each)} tone={fit.each > fit.weights ? C.redText : undefined} />
        <Stat label="People who fit" value={fit.weights > card ? "Not even the model" : fit.people.toLocaleString("en-US")} tone={over ? C.redText : C.green} />
      </dl>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        For one word, the cache holds 2 (a key and a value) × {model.layers} layers × {model.kvHeads} heads × {model.headDim} numbers × 2 bytes. The model's own numbers take 2 bytes each too. Real servers need some memory for other
        things too, so fewer people fit than this.
      </p>
    </div>
  );
};
