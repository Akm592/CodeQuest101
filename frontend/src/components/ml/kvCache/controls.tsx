import * as React from "react";

import { Slider } from "../../ui/slider";

/** A labelled slider with its value on the right. */
export const Dial: React.FC<{ label: string; value: number; min: number; max: number; step?: number; show?: string; onChange: (v: number) => void }> = ({ label, value, min, max, step = 1, show, onChange }) => (
  <div className="space-y-2">
    <div className="flex justify-between gap-3 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      <span className="font-mono tabular-nums text-foreground">{show ?? value.toLocaleString("en-US")}</span>
    </div>
    <Slider value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} aria-label={label} />
  </div>
);
