// How big UPI is: the latest month, averages per second to day, ten years of
// growth, and what the payments are. Every figure is published (see the model).

import * as React from "react";

import { average, countIndian, GROWTH, LATEST, rupeesIndian, type Span } from "../../../lib/sysdesign/upi";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented } from "../../ml/shared";
import { Surface } from "../../ui/surface";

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

const Split: React.FC<{ label: string; shops: number; people: number }> = ({ label, shops, people }) => (
  <div className="space-y-1">
    <p className="text-sm text-muted-foreground">{label}</p>
    <div className="flex h-8 gap-0.5 overflow-hidden rounded-lg text-xs font-semibold text-foreground" role="img" aria-label={`${label}: ${shops}% to shops, ${people}% between people`}>
      <span className="grid place-items-center bg-viz-current/30" style={{ width: `${shops}%` }}>
        Shops {shops}%
      </span>
      <span className="grid place-items-center bg-viz-visited/30" style={{ width: `${people}%` }}>
        People {people}%
      </span>
    </div>
  </div>
);

const ScaleOfUpi: React.FC = () => {
  const [span, setSpan] = React.useState<Span>("second");
  const [metric, setMetric] = React.useState<"payments" | "value">("payments");
  const avg = average(span);
  const bars = GROWTH.map((g) => ({ year: g.year, n: metric === "payments" ? g.crore / 100 : g.value }));
  const top = bars[bars.length - 1].n;
  const show = (n: number) => String(Number(n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2)));

  return (
    <section aria-labelledby="upi-size-title" className="space-y-4">
      <SectionTitle id="upi-size-title" kicker="The real thing" title="How big UPI is">
        <p>
          Before the design, the size of the problem. UPI is the world's largest real-time payment system: by the finance ministry's figures it carries about 84% of
          India's digital payments, and nearly 49% of all real-time payments in the world.
        </p>
      </SectionTitle>

      <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Big value="24.72 billion">payments in November 2026 (2,472 crore)</Big>
        <Big value="₹31.13 lakh crore">moved in the same month</Big>
        <Big value={`₹${Math.round(LATEST.rupees / LATEST.payments).toLocaleString("en-IN")}`}>the average payment</Big>
        <Big value={String(LATEST.banks)}>banks connected, up from 21 at launch in 2016</Big>
      </dl>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h3 className="font-semibold text-foreground">Ten years of growth</h3>
            <Segmented
              label="Show"
              value={metric}
              onChange={setMetric}
              options={[
                { value: "payments", label: "Payments" },
                { value: "value", label: "Value" },
              ]}
            />
          </div>
          <ol className="flex min-h-[14rem] flex-1 items-stretch gap-1 sm:gap-2" aria-label={metric === "payments" ? "Payments a year, in billions" : "Value a year, in lakh crore rupees"}>
            {bars.map((b) => (
              <li key={b.year} className="flex min-w-0 flex-1 flex-col text-center">
                <span className="flex min-h-0 flex-1 flex-col justify-end">
                  <span className="pb-1 font-mono text-[11px] tabular-nums text-foreground sm:text-xs">{show(b.n)}</span>
                  <span className="block min-h-[2px] rounded-t bg-viz-current/80" style={{ height: `${(b.n / top) * 85}%` }} />
                </span>
                <span className="border-t border-ink/20 pt-1 text-[11px] text-muted-foreground sm:text-xs">{b.year}</span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">
            {metric === "payments" ? "Billions of payments a year" : "₹ lakh crore a year (₹1 lakh crore is ₹1 trillion)"}. FY26 runs from April 2025 to March 2026. Payments grew 30% in
            that year alone, and the whole of FY17 would fit into about half an hour of November 2026.
          </p>
        </Surface>

        <div className="flex min-w-0 flex-col gap-4">
          <Surface variant="card" radius="2xl" className="space-y-3 p-4">
            <Segmented label="In an average…" value={span} onChange={setSpan} options={SPANS} />
            <dl aria-live="polite" className="grid grid-cols-2 gap-3">
              <div>
                <dd className="font-mono text-lg font-bold tabular-nums text-foreground">{countIndian(avg.payments)}</dd>
                <dt className="text-sm text-muted-foreground">payments{avg.payments >= 1e6 && ` (${Math.round(avg.payments / 1e6)} million)`}</dt>
              </div>
              <div>
                <dd className="font-mono text-lg font-bold tabular-nums text-foreground">{rupeesIndian(avg.rupees)}</dd>
                <dt className="text-sm text-muted-foreground">moved</dt>
              </div>
            </dl>
            <p className="text-xs text-muted-foreground">Our division of November's totals, nights included. Busy hours run well above this.</p>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex-1 space-y-3 p-4">
            <h3 className="font-semibold text-foreground">Mostly small, mostly shops</h3>
            <Split label="Of all payments (FY26)" shops={63} people={37} />
            <Split label="Of all the money" shops={29} people={71} />
            <p className="text-sm text-muted-foreground">86% of shop payments are under ₹500. So UPI must be cheap and quick for tiny amounts, yet never lose a large one.</p>
          </Surface>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Sources: NPCI's monthly statistics (November 2026) and the finance ministry's ten-year review (September 2026), both under Resources.</p>
    </section>
  );
};

export default ScaleOfUpi;
