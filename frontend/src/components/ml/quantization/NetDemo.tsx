// The trained network from the LoRA page, with every weight rounded.

import * as React from "react";

import { accuracy, samples } from "../../../lib/ml/lora";
import { BASE } from "../../../lib/ml/loraWeights";
import { bitsEach, shrinkNet, WEIGHTS } from "../../../lib/ml/quantization";
import { C } from "../colors";
import { TaskMap } from "../lora/parts";
import { Segmented, Stat } from "../shared";

const TEST = samples("old", 2000, 21);
const FULL = accuracy(BASE, TEST);
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const bytes = (bits: number) => `${Math.round((WEIGHTS * bits) / 8).toLocaleString("en-US")} bytes`;

export const NetDemo: React.FC = () => {
  const [bits, setBits] = React.useState(4);
  const [block, setBlock] = React.useState(0);
  const { net, score } = React.useMemo(() => {
    const small = shrinkNet(BASE, bits, block || null);
    return { net: small, score: accuracy(small, TEST) };
  }, [bits, block]);
  const lost = (FULL - score) * 100;
  const verdict =
    lost < 1
      ? "You can hardly tell the two apart."
      : lost < 3
        ? "The border wobbles a little, but nearly every answer is still right."
        : block
          ? "Now the border is breaking up. Small blocks help, but there are too few steps."
          : "The border is falling apart. Try giving each block its own scale.";
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <Segmented label="Bits for each weight" value={bits} onChange={setBits} options={[8, 5, 4, 3, 2].map((v) => ({ value: v, label: String(v) }))} />
        <Segmented
          label="Scale"
          value={block}
          onChange={setBlock}
          options={[
            { value: 0, label: "One for each layer" },
            { value: 8, label: "One for every 8 weights" },
          ]}
        />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        {[
          { title: "The original", n: BASE, s: FULL, size: bytes(16), tone: undefined },
          { title: `Rounded to ${bits} bits`, n: net, s: score, size: bytes(block ? bitsEach(bits, block) : bits), tone: lost >= 3 ? C.redText : C.teal },
        ].map((v) => (
          <div key={v.title} className="mx-auto w-full min-w-0 max-w-sm space-y-3">
            <h3 className="font-semibold text-foreground">{v.title}</h3>
            <TaskMap net={v.n} task="old" label={`${v.title}: right ${pct(v.s)} of the time`} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Right answers" value={pct(v.s)} tone={v.tone} />
              <Stat label="Its weights take" value={v.size} />
            </dl>
          </div>
        ))}
      </div>
      <p className="min-h-[3rem] max-w-3xl text-sm leading-relaxed text-foreground" role="status">
        {verdict}
      </p>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        This is a real network with {WEIGHTS} weights. It decides which side of the dashed line a point is on. Its original size is counted at 16 bits for each weight. If every 8
        weights get a scale of their own, the scales take as much room as 4-bit weights do. Real tools use bigger blocks.
      </p>
    </div>
  );
};
