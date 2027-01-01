// Room needed on the graphics card for three ways to fine-tune.

import * as React from "react";

import { memoryGB, type Plan } from "../../../lib/ml/lora";
import { C } from "../colors";
import { Segmented } from "../shared";

const MODELS = [
  { size: 7, measured: 5, note: "" },
  { size: 33, measured: 21, note: " To train it on a 24 GB card, they had to let some numbers spill over into the computer's normal memory." },
  { size: 65, measured: 41, note: " They trained it on a single 48 GB card. Full fine-tuning would need more than 780 GB." },
];
const PLANS: { id: Plan; name: string; note: string; color: string }[] = [
  { id: "full", name: "Full fine-tuning", note: "every number, its gradient and Adam's two averages", color: C.amber },
  { id: "lora", name: "LoRA", note: "frozen model at 16 bits, small adapter on top", color: C.violet },
  { id: "qlora", name: "QLoRA", note: "frozen model packed into 4 bits, small adapter on top", color: C.teal },
];
const CARDS = [24, 48, 80];
const gb = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} GB`;
const fits = (v: number) => {
  const card = CARDS.find((c) => v <= c);
  return card ? `one ${card} GB card` : `${Math.ceil(v / 80)} cards of 80 GB`;
};

export const MemoryDemo: React.FC = () => {
  const [size, setSize] = React.useState(65);
  const model = MODELS.find((m) => m.size === size) ?? MODELS[0];
  const most = memoryGB("full", size);
  return (
    <div className="space-y-5">
      <Segmented label="Size of the model" value={size} onChange={setSize} options={MODELS.map((m) => ({ value: m.size, label: `${m.size} billion` }))} />
      <ul className="space-y-4" aria-live="polite">
        {PLANS.map((p) => {
          const v = memoryGB(p.id, size);
          return (
            <li key={p.id} className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                <span className="font-semibold text-foreground">{p.name}</span>
                <span className="text-foreground">
                  <span className="font-mono font-semibold tabular-nums">{gb(v)}</span> <span className="text-muted-foreground">({fits(v)})</span>
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden="true">
                <div className="h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(v / most) * 100}%`, background: p.color }} />
              </div>
              <p className="text-xs text-muted-foreground">{p.note}</p>
            </li>
          );
        })}
      </ul>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        This counts only room for the numbers themselves, so a real run needs more. The QLoRA paper lists {model.measured} GB for its {model.size} billion model, against our{" "}
        {gb(memoryGB("qlora", size))}.{model.note}
      </p>
    </div>
  );
};
