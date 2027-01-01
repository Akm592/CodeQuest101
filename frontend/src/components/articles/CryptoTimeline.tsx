// Move through the years and see what NIST's schedule says about each algorithm.

import * as React from "react";

import { ALGORITHMS, FIRST_YEAR, LAST_YEAR, type Status, statusIn } from "../../lib/crypto/transitions";
import { C } from "../ml/colors";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";

const STATUS: Record<Status, { label: string; color: string }> = {
  acceptable: { label: "Acceptable", color: C.green },
  deprecated: { label: "Deprecated", color: C.amber },
  disallowed: { label: "Disallowed", color: C.red },
};

export default function CryptoTimeline() {
  const [year, setYear] = React.useState(FIRST_YEAR);
  return (
    <Surface variant="card" radius="2xl" className="my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between">
          <label htmlFor="crypto-year" className="text-sm font-medium text-muted-foreground">
            Year
          </label>
          <span className="font-mono text-lg font-bold tabular-nums text-foreground">{year}</span>
        </div>
        <Slider id="crypto-year" value={[year]} min={FIRST_YEAR} max={LAST_YEAR} step={1} onValueChange={([v]) => setYear(v)} aria-label="Year" />
      </div>
      <ul className="space-y-2" aria-live="polite">
        {ALGORITHMS.map((a) => {
          const status = statusIn(a, year);
          return (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-border bg-ink/[0.03] p-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{a.label}</p>
                <p className="text-xs text-muted-foreground">{a.job}</p>
                {status !== "acceptable" && <p className="mt-1 text-xs text-muted-foreground">Move to: {a.replacement}</p>}
              </div>
              <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS[status].color }} aria-hidden="true" />
                {STATUS[status].label}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        Status for protecting new data, from NIST&apos;s page of 30 December 2026. Checking older signatures stays allowed for longer. The 2033 dates are described as planned.
      </p>
    </Surface>
  );
}
