// Multiplying two primes vs factoring their product, as the key grows.

import * as React from "react";

import { multiplySteps, trialDivisionSteps } from "../../lib/crypto/rsaToy";
import { bigLabel, log10Big, timeLabel } from "../../lib/ml/pnp";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import { C } from "../ml/colors";

const MAX_BITS = 2048;
const MAX_LOG = log10Big(trialDivisionSteps(MAX_BITS));

const Row: React.FC<{ label: string; steps: bigint; color: string }> = ({ label, steps, color }) => (
  <li className="space-y-1">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
      <span className="font-semibold text-foreground">{label}</span>
      <span className="font-mono tabular-nums text-foreground">{bigLabel(steps)} steps</span>
    </div>
    <div className="h-3 overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={`${label}: ${bigLabel(steps)} steps`}>
      <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.max(1.5, (log10Big(steps) / MAX_LOG) * 100)}%`, background: color }} />
    </div>
    <p className="text-xs text-muted-foreground">
      At a billion steps a second: <strong className="text-foreground">{timeLabel(steps)}</strong>
    </p>
  </li>
);

export default function FactoringRace() {
  const [bits, setBits] = React.useState(64);
  return (
    <Surface variant="card" radius="2xl" className="not-prose my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between">
          <label htmlFor="rsa-bits" className="text-sm font-medium text-muted-foreground">
            Size of n, in bits {bits === 2048 && <span className="text-xs">(a typical real RSA key)</span>}
          </label>
          <span className="font-mono text-lg font-bold tabular-nums text-foreground">{bits}</span>
        </div>
        <Slider id="rsa-bits" value={[bits]} min={16} max={MAX_BITS} step={16} onValueChange={([v]) => setBits(v)} aria-label="Size of n in bits" />
      </div>
      <ul className="space-y-3">
        <Row label="Multiply the two primes" steps={multiplySteps(bits)} color={C.green} />
        <Row label="Factor n back by trial division" steps={trialDivisionSteps(bits)} color={C.red} />
      </ul>
      <p className="text-xs text-muted-foreground">Bars use a log scale: each tick is ×10. Smarter factoring methods exist, but none known to a classical computer is fast.</p>
    </Surface>
  );
}
