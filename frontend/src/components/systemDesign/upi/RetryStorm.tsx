// The status-check storm: the same 100,000 stuck payments, asked about every
// five seconds forever, or at most three times a minute apart.

import * as React from "react";

import { STORM, storm, type StormMode } from "../../../lib/sysdesign/upi";
import { cn } from "../../../lib/utils";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented, Stat } from "../../ml/shared";
import { Surface } from "../../ui/surface";
import { Note } from "./parts";

const MODES: { value: StormMode; label: string }[] = [
  { value: "forever", label: `Ask every ${STORM.everyS} seconds, forever` },
  { value: "limited", label: `Wait ${STORM.waitS} seconds, ask ${STORM.maxChecks} times at most` },
];
const PEAK = STORM.stuck / STORM.everyS;
const millions = (n: number) => `${(n / 1e6).toFixed(1)} million`;

const RetryStorm: React.FC = () => {
  const [mode, setMode] = React.useState<StormMode>("forever");
  const s = React.useMemo(() => storm(mode), [mode]);
  const limited = mode === "limited";
  return (
    <section aria-labelledby="upi-storm-title" className="space-y-4">
      <SectionTitle id="upi-storm-title" kicker="When checking makes it worse" title="The retry storm">
        <p>A bank stops answering, so everyone waiting asks again. And again. Compare two ways of asking.</p>
      </SectionTitle>
      <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
        <Segmented label="How to ask about a stuck payment" value={mode} onChange={setMode} options={MODES} />
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
          <div>
            <p className="pb-1 text-xs text-muted-foreground">{PEAK.toLocaleString("en-US")} checks a second</p>
            <div
              role="img"
              aria-label={`Checks a second over five minutes. Total ${Math.round(s.total).toLocaleString("en-US")}, at most ${Math.round(s.peak).toLocaleString("en-US")} in a second.`}
              className="flex h-48 items-end gap-0.5 border-b border-t border-b-ink/25 border-t-ink/15"
            >
              {s.buckets.map((b, i) => (
                <span key={i} className={cn("flex-1 rounded-t-sm", limited ? "bg-viz-found" : "bg-viz-swap/80")} style={{ height: `${(b / PEAK) * 100}%` }} />
              ))}
            </div>
            <div className="flex justify-between gap-2 pt-1 text-xs text-muted-foreground">
              <span>0 min</span>
              <span>the bank is down the whole time</span>
              <span>5 min</span>
            </div>
          </div>
          <div className="space-y-3" aria-live="polite">
            <dl className="space-y-2">
              <Stat label="Checks sent in 5 minutes" value={limited ? Math.round(s.total).toLocaleString("en-US") : millions(s.total)} />
              <Stat label="Busiest second" value={(Math.round(s.peak / 100) * 100).toLocaleString("en-US")} />
            </dl>
            <p className="text-sm text-foreground">{limited ? "The bank gets room to recover, and then the asking stops." : "The load never drops, so a bank that is struggling can't get back up."}</p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          A small model: {STORM.stuck.toLocaleString("en-US")} payments get stuck over one minute. The {STORM.waitS}-second wait and the limit of {STORM.maxChecks} are UPI's real rules; the one-minute
          gap between checks is our assumption.
        </p>
      </Surface>
      <Note title="It really happened: 12 April 2025">
        Some banks kept asking about old payments without waiting for replies. Success fell to about 50% for nearly two hours, then stayed near 80% for three more. Having several live data centres
        didn't help, because the flood hit them all.
      </Note>
    </section>
  );
};

export default RetryStorm;
