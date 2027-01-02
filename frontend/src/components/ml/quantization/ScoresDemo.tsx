// Published scores for the same model, saved in different ways.

import * as React from "react";

import { fileGB, FILES, type ModelFile } from "../../../lib/ml/quantization";
import { C } from "../colors";
import { Segmented } from "../shared";

type Measure = keyof ModelFile["scores"];
const MEASURES: { value: Measure; label: string }[] = [
  { value: "average", label: "Average of five tests" },
  { value: "maths", label: "School maths" },
  { value: "knowledge", label: "General knowledge" },
];
const SAY: Record<Measure, string> = {
  average: "From F16 down to Q4_K_M, the file shrinks by more than two thirds and the average hardly moves. Then it starts to slip.",
  maths: "Maths shows the damage first. Above 4 bits it stays about level. The smallest file loses more than 9 points.",
  knowledge: "General knowledge fades slowly, and loses the most in the smallest file.",
};

export const ScoresDemo: React.FC = () => {
  const [measure, setMeasure] = React.useState<Measure>("average");
  const full = FILES[0].scores[measure];
  return (
    <div className="space-y-5">
      <Segmented label="Score out of 100" value={measure} onChange={setMeasure} options={MEASURES} />
      <ul className="space-y-3" aria-label="Score for each file">
        {FILES.map((f) => {
          const score = f.scores[measure];
          const change = score - full;
          const low = change < -3;
          return (
            <li key={f.name} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-foreground">
                  <span className="font-mono font-semibold">{f.name}</span> <span className="text-muted-foreground">{fileGB(8, f.bits).toFixed(1)} GB</span>
                </span>
                <span className="tabular-nums text-foreground">
                  <strong>{score.toFixed(1)}</strong>
                  {f.name !== "F16" && (
                    <span className="ml-2 inline-block w-10 text-right" style={{ color: low ? C.redText : C.muted }}>
                      {change >= 0 ? "+" : "−"}
                      {Math.abs(change).toFixed(1)}
                    </span>
                  )}
                  {f.name === "F16" && <span className="ml-2 inline-block w-10 text-right text-muted-foreground">full</span>}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden="true">
                <div className="h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${score}%`, background: low ? C.red : C.teal }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="min-h-[3rem] max-w-3xl text-sm leading-relaxed text-foreground" role="status">
        {SAY[measure]}
      </p>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        These are published results for one model, Llama 3.1 8B Instruct, from{" "}
        <a href="https://arxiv.org/abs/2601.14277" target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-2 hover:underline">
          one study
        </a>
        . A difference of a point or so may be chance, which is why some smaller files seem to do better. Other models can lose more or less.
      </p>
    </div>
  );
};
