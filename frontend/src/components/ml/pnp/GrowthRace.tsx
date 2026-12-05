// Fast vs slow: how many steps an n²-algorithm and a brute-force one need as the input grows.

import * as React from "react";

import { bigLabel, GROWTH, log10Big, stepsFor, timeLabel, tourCount } from "../../../lib/ml/pnp";
import { Slider } from "../../ui/slider";
import { Surface } from "../../ui/surface";
import { C } from "../colors";

const MAX_LOG = 82; // 60! is about 10^82
const COLOR = { n2: C.green, "2n": C.amber, nfact: C.red } as const;

const GrowthRace: React.FC = () => {
  const [n, setN] = React.useState(10);
  const routes = tourCount(n);

  return (
    <Surface variant="card" radius="2xl" className="min-w-0 space-y-4 p-4 sm:p-5">
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between">
          <label htmlFor="pnp-n" className="text-sm font-medium text-muted-foreground">
            Size of the problem (n): towns, items, cells…
          </label>
          <span className="font-mono text-lg font-bold tabular-nums text-foreground">{n}</span>
        </div>
        <Slider id="pnp-n" value={[n]} min={3} max={60} step={1} onValueChange={([v]) => setN(v)} aria-label="Problem size n" />
      </div>

      <ul className="space-y-3">
        {GROWTH.map((g) => {
          const steps = stepsFor(g.key, n);
          const width = Math.max(1.5, (log10Big(steps) / MAX_LOG) * 100);
          return (
            <li key={g.key} className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="font-semibold text-foreground">
                  {g.label} <span className="font-normal text-muted-foreground">({g.formula})</span>
                  <span className="ml-2 rounded-full px-2 py-0.5 text-[11px]" style={{ background: g.fast ? "hsl(var(--viz-found) / 0.18)" : "hsl(var(--viz-swap) / 0.18)", color: g.fast ? C.green : C.redText }}>
                    {g.fast ? "polynomial: fast" : "grows explosively"}
                  </span>
                </span>
                <span className="font-mono tabular-nums text-foreground">{bigLabel(steps)} steps</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={`${g.label}: ${bigLabel(steps)} steps`}>
                <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${width}%`, background: COLOR[g.key] }} />
              </div>
              <p className="text-xs text-muted-foreground">On a computer doing a billion steps a second: <strong className="text-foreground">{timeLabel(steps)}</strong></p>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">Bars use a log scale (each tick is ×10 more), otherwise only the biggest one would be visible.</p>
      <div className="rounded-xl border border-white/[0.06] bg-black/20 p-3 text-sm leading-relaxed text-muted-foreground">
        <strong className="text-foreground">Back to the delivery route:</strong> with {n} towns there are {bigLabel(routes)} different round trips. Checking one takes about {2 * n} steps. Trying them all takes{" "}
        <strong className="text-foreground">{timeLabel(routes)}</strong>.
      </div>
    </Surface>
  );
};

export default GrowthRace;
