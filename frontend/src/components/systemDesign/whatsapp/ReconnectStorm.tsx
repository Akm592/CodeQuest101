// The reconnect storm: 20 million phones lose their connection at once. Retry
// every five seconds, or wait a random time that doubles after each failure.

import * as React from "react";

import { short, STORM, stormRun, type StormMode } from "../../../lib/sysdesign/whatsapp";
import { cn } from "../../../lib/utils";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented, Stat } from "../../ml/shared";
import { Surface } from "../../ui/surface";
import { Note } from "../upi/parts";

const MODES: { value: StormMode; label: string }[] = [
  { value: "fixed", label: `Retry every ${STORM.retryS} seconds` },
  { value: "backoff", label: "Wait a random time, doubling it" },
];
const BUCKET = 10;
const minutes = (s: number) => (s < 60 ? `${s} seconds` : `${(s / 60).toFixed(1)} minutes`);

const ReconnectStorm: React.FC = () => {
  const [mode, setMode] = React.useState<StormMode>("fixed");
  const r = React.useMemo(() => stormRun(mode), [mode]);
  const buckets: number[] = [];
  for (let i = 0; i < r.done.length; i += BUCKET) buckets.push(r.done[Math.min(i + BUCKET - 1, r.done.length - 1)] / STORM.phones);
  const backoff = mode === "backoff";
  return (
    <section aria-labelledby="wa-storm-title" className="space-y-4">
      <SectionTitle id="wa-storm-title" kicker="When everyone comes back at once" title="The reconnect storm">
        <p>A network fault cuts off millions of phones, then the network recovers. Every phone wants its connection back. How they retry decides whether the servers recover.</p>
      </SectionTitle>
      <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
        <Segmented label="How each phone retries" value={mode} onChange={setMode} options={MODES} />
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
          <div>
            <p className="pb-1 text-xs text-muted-foreground">Phones connected again</p>
            <div
              role="img"
              aria-label={`Share of ${short(STORM.phones)} phones connected again over ten minutes: ${Math.round((r.done.at(-1)! / STORM.phones) * 100)}% at the end.`}
              className="flex h-48 items-end gap-0.5 border-b border-t border-b-ink/25 border-t-ink/15"
            >
              {buckets.map((b, i) => (
                <span key={i} className={cn("flex-1 rounded-t-sm", backoff ? "bg-viz-found" : "bg-viz-swap/80")} style={{ height: `${Math.max(b * 100, 0.5)}%` }} />
              ))}
            </div>
            <div className="flex justify-between gap-2 pt-1 text-xs text-muted-foreground">
              <span>0 min</span>
              <span>100% at the top</span>
              <span>10 min</span>
            </div>
          </div>
          <div className="space-y-3" aria-live="polite">
            <dl className="space-y-2">
              <Stat label="99% connected again after" value={r.back99 === null ? "not in 10 minutes" : minutes(r.back99)} />
              <Stat label="Login attempts in 10 minutes" value={short(r.total)} />
            </dl>
            <p className="text-sm text-foreground">
              {backoff
                ? "Retries spread out, the servers work below their limit, and nearly every login succeeds."
                : "Every phone tries at once, the servers are swamped, and failed phones retry together five seconds later. Almost nobody gets in."}
            </p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          A model, not WhatsApp's figures: {short(STORM.phones)} phones, servers that can finish {STORM.capacity.toLocaleString("en-US")} logins a second, and work wasted on every attempt above
          that. In 2014 WhatsApp's busiest moment saw about 230,000 logins a second.
        </p>
      </Surface>
      <Note title="It really happened: 22 February 2014">
        A router fault cut many WhatsApp servers off from each other at once. When they reconnected, the messages servers send to keep track of each other multiplied, and queues went from zero
        to four million within seconds. WhatsApp was down for about three and a half hours, and the fix was to stop everything and start it again.
      </Note>
    </section>
  );
};

export default ReconnectStorm;
