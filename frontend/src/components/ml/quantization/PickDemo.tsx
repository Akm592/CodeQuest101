// Which file fits: model size and memory in, a suggestion out.

import * as React from "react";

import { advise, fileGB, FILES, SPARE_GB } from "../../../lib/ml/quantization";
import { C } from "../colors";
import { Segmented } from "../shared";

const SIZES = [3, 8, 14, 32, 70].map((v) => ({ value: v, label: `${v}B` }));
const MEMORY = [8, 12, 16, 24, 48].map((v) => ({ value: v, label: `${v} GB` }));
const gb = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} GB`;

export const PickDemo: React.FC = () => {
  const [billions, setBillions] = React.useState(8);
  const [memory, setMemory] = React.useState(8);
  const advice = advise(billions, memory);
  const say =
    advice.kind === "file"
      ? advice.file.name === "Q8_0"
        ? "Start with Q8_0. In the test above it scored about the same as the full model, at just over half the size."
        : `Start with ${advice.file.name}. It's the largest of these that fits, with room to spare.`
      : advice.kind === "smaller"
        ? "Only the smallest files would squeeze in, with hardly any room left. A smaller model at 4 bits or more is usually the better choice."
        : "This model is too big for that memory, however far you squeeze it here. Pick a smaller one.";
  const most = Math.max(memory, fileGB(billions, 16) + SPARE_GB);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <Segmented label="Size of the model (billions of numbers)" value={billions} onChange={setBillions} options={SIZES} />
        <Segmented label="Your graphics memory" value={memory} onChange={setMemory} options={MEMORY} />
      </div>
      <p className="rounded-xl border border-border bg-ink/[0.03] p-3 font-semibold text-foreground" role="status">
        {say}
      </p>
      <ul className="space-y-2.5" aria-label="Files and whether they fit">
        {FILES.map((f) => {
          const size = fileGB(billions, f.bits);
          const state = size + SPARE_GB <= memory ? "fits" : size <= memory ? "too tight" : "too big";
          const best = advice.kind === "file" && advice.file.name === f.name;
          return (
            <li key={f.name} className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="font-mono font-semibold text-foreground">
                  {f.name}{" "}
                  {best && <span className="ml-2 font-sans text-xs text-primary">start here</span>}
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {gb(size)}, {state}
                </span>
              </div>
              <div className="relative h-2.5 rounded-full bg-ink/[0.06]" aria-hidden="true">
                <div className="h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(size / most) * 100}%`, background: state === "fits" ? C.teal : state === "too tight" ? C.amber : C.red }} />
                <div className="absolute -inset-y-0.5 w-0.5 bg-foreground" style={{ left: `calc(${(memory / most) * 100}% - 1px)` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        The upright line is your memory. A file is “too tight” if it leaves less than {SPARE_GB} GB for the{" "}
        <a href="/visualize/kvCache" className="text-primary underline-offset-2 hover:underline">
          KV cache
        </a>{" "}
        and the rest. That's a rough guess, and long chats need more. Sizes are worked out from Llama 3.1 8B's files, so others will differ a little.
      </p>
    </div>
  );
};
