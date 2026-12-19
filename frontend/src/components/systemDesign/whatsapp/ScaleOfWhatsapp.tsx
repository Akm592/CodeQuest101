// How big WhatsApp is: the latest official figures, an average per second to
// day, and what the system looked like in 2014, the last time WhatsApp
// published its server numbers. Every figure is in the model with its source.

import * as React from "react";

import { IN_2014, INDIA_USERS, MESSAGES_PER_DAY, ONE_SERVER_2012, perSpan, short, type Span, USERS } from "../../../lib/sysdesign/whatsapp";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented } from "../../ml/shared";
import { Surface } from "../../ui/surface";
import { DataTable } from "../upi/parts";

const SPANS: { value: Span; label: string }[] = [
  { value: "second", label: "Second" },
  { value: "minute", label: "Minute" },
  { value: "hour", label: "Hour" },
  { value: "day", label: "Day" },
];

const Big: React.FC<{ value: string; children: React.ReactNode }> = ({ value, children }) => (
  <div className="rounded-xl border border-ink/[0.06] bg-well/20 px-4 py-3">
    <dd className="font-mono text-xl font-bold tabular-nums text-primary sm:text-2xl">{value}</dd>
    <dt className="mt-0.5 text-sm text-muted-foreground">{children}</dt>
  </div>
);

const n = (x: number) => x.toLocaleString("en-US");

const ScaleOfWhatsapp: React.FC = () => {
  const [span, setSpan] = React.useState<Span>("second");
  const ratio = IN_2014.outPerDay / IN_2014.inPerDay;
  return (
    <section aria-labelledby="wa-size-title" className="space-y-4">
      <SectionTitle id="wa-size-title" kicker="The real thing" title="How big WhatsApp is">
        <p>Before the design, the size of the problem. These are Meta's own figures where they exist; the rest are marked.</p>
      </SectionTitle>

      <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Big value={`${short(USERS.monthly)}+`}>people a month (Meta, 2025)</Big>
        <Big value={`${short(USERS.daily)}+`}>people a day (Meta, January 2026)</Big>
        <Big value={`~${short(MESSAGES_PER_DAY)}`}>messages a day, the last official count (2020)</Big>
        <Big value={`~${Math.round(INDIA_USERS / 1e6)} million`}>people in India, the largest country (DataReportal estimate, 2025)</Big>
      </dl>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Surface variant="card" radius="2xl" className="space-y-3 p-4">
          <Segmented label="In an average…" value={span} onChange={setSpan} options={SPANS} />
          <dl aria-live="polite">
            <dd className="font-mono text-2xl font-bold tabular-nums text-foreground">{short(perSpan(span))}</dd>
            <dt className="text-sm text-muted-foreground">messages</dt>
          </dl>
          <p className="text-xs text-muted-foreground">Our division of 100 billion a day, nights included. Busy hours, New Year's Eve and big football matches run well above this.</p>
        </Surface>

        <div className="min-w-0 space-y-2">
          <h3 className="font-semibold text-foreground">In 2014, the last time WhatsApp gave server numbers</h3>
          <DataTable
            caption="WhatsApp's system in 2014"
            head={["", "2014"]}
            rows={[
              ["People a month", short(IN_2014.monthlyUsers)],
              ["Phones connected at the busiest moment", short(IN_2014.peakConnections)],
              ["Messages a second at peak", `${n(IN_2014.peakInPerS)} in, ${n(IN_2014.peakOutPerS)} out`],
              ["Servers", `about ${n(IN_2014.servers)}, ${n(IN_2014.chatServers)} of them chat servers`],
              ["Processor cores", `over ${n(IN_2014.cores)}`],
              ["Connections per chat server", `about ${short(IN_2014.connectionsPerServer)}`],
            ]}
          />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Surface variant="card" radius="2xl" className="space-y-1.5 p-4">
          <h3 className="font-semibold text-foreground">Out is about {ratio.toFixed(1)}× in</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            In 2014, {short(IN_2014.inPerDay)} messages came in a day and {short(IN_2014.outPerDay)} went out. One group message comes in once and goes out to every member, so the sending side is
            the one to size for.
          </p>
        </Surface>
        <Surface variant="card" radius="2xl" className="space-y-1.5 p-4">
          <h3 className="font-semibold text-foreground">{n(ONE_SERVER_2012)} connections on one server</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            WhatsApp's own blog, January 2012: one machine running Erlang on FreeBSD held over 2 million open connections. By 2014 they ran about 1 million per server on purpose, to leave room
            for the busy moments.
          </p>
        </Surface>
      </div>
      <p className="text-xs text-muted-foreground">
        Sources: Meta's earnings call (2025) and announcement (January 2026), DataReportal (2025), WhatsApp's blog (2012) and Rick Reed's 2014 talk as reported by High Scalability. All under
        Resources.
      </p>
    </section>
  );
};

export default ScaleOfWhatsapp;
