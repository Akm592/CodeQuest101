// "Is it right for your data?": the same card near the top of every model
// page. The content lives in lib/ml/dataFit.

import { Check, Minus, X } from "lucide-react";
import * as React from "react";

import { DATA_FIT, DATA_KINDS, type Fit, FIT_LABEL } from "../../lib/ml/dataFit";
import { allVisualizations, type VisualizationKey } from "../homepage/catalog";
import { Surface } from "../ui/surface";
import { C } from "./colors";

const FIT_STYLE: Record<Fit, { color: string; Icon: React.ComponentType<{ className?: string }> }> = {
  good: { color: C.green, Icon: Check },
  work: { color: C.amber, Icon: Minus },
  poor: { color: C.redText, Icon: X },
};

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid gap-1 border-t border-white/[0.06] py-2.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
    <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</dt>
    <dd className="text-sm leading-relaxed text-foreground">{children}</dd>
  </div>
);

export const DataFitCard: React.FC<{ page: VisualizationKey }> = ({ page }) => {
  const fit = DATA_FIT[page];
  if (!fit) return null;
  const titleOf = (k: VisualizationKey) => allVisualizations.find((v) => v.key === k)?.title ?? k;
  return (
    <section aria-labelledby={`fit-${page}`} className="scroll-mt-20">
      <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-6">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Before you start</p>
          <h2 id={`fit-${page}`} className="text-xl font-bold tracking-tight text-foreground">
            Is it right for your data?
          </h2>
          <p className="text-sm text-muted-foreground">{fit.task}</p>
        </div>

        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4" aria-label="How well it suits each kind of data">
          {DATA_KINDS.map((kind) => {
            const s = fit.suits[kind.key];
            const { color, Icon } = FIT_STYLE[s.fit];
            return (
              <li key={kind.key} className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{kind.label}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color }}>
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                    {FIT_LABEL[s.fit]}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{kind.examples}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{s.note}</p>
              </li>
            );
          })}
        </ul>

        <dl>
          <Row label="How much data">{fit.size}</Row>
          <Row label="Preparation">{fit.prep}</Row>
          <Row label="What it can learn">{fit.patterns}</Row>
          <Row label="Explainable?">{fit.explain}</Row>
        </dl>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border p-3" style={{ borderColor: `color-mix(in srgb, ${C.green} 35%, transparent)` }}>
            <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: C.green }}>
              Use it when
            </p>
            <p className="mt-1 text-sm leading-relaxed text-foreground">{fit.useWhen}</p>
          </div>
          <div className="rounded-xl border p-3" style={{ borderColor: `color-mix(in srgb, ${C.redText} 35%, transparent)` }}>
            <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: C.redText }}>
              Avoid it when
            </p>
            <p className="mt-1 text-sm leading-relaxed text-foreground">{fit.avoidWhen}</p>
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">If not this, try: </span>
          {fit.instead.map((alt, i) => (
            <React.Fragment key={alt.key}>
              {i > 0 && " · "}
              <a href={`/visualize/${alt.key}`} className="text-primary underline-offset-2 hover:underline">
                {titleOf(alt.key)}
              </a>{" "}
              ({alt.why})
            </React.Fragment>
          ))}
        </p>
      </Surface>
    </section>
  );
};

export default DataFitCard;
