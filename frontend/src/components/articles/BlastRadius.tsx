// The same incidents ranked by money, by time and by banks affected.

import * as React from "react";

import { type Measure, MEASURES, ranked, share } from "../../lib/security/blastRadius";
import { C } from "../ml/colors";
import { Segmented } from "../ml/shared";
import { Surface } from "../ui/surface";

export default function BlastRadius() {
  const [id, setId] = React.useState<Measure>("money");
  const measure = MEASURES.find((m) => m.id === id) ?? MEASURES[0];
  return (
    <Surface variant="card" radius="2xl" className="my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <p className="font-semibold text-foreground">Change the ruler, and the worst incident changes</p>
      <Segmented label="Measure the damage by" value={id} options={MEASURES.map((m) => ({ value: m.id, label: m.label }))} onChange={setId} />
      <div>
        <p className="text-sm text-muted-foreground">{measure.question}</p>
        <ol className="mt-3 space-y-3" aria-label={measure.question}>
          {ranked(id).map((i, n) => {
            const r = i.readings[id];
            return (
              <li key={i.id} className="min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="text-foreground">
                    {i.name} <span className="text-xs text-muted-foreground">{i.when}</span>
                  </span>
                  <span className={r.value === null ? "text-muted-foreground" : "font-semibold text-foreground"}>{r.text}</span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden="true">
                  <div className="h-full rounded-full transition-all duration-300" style={{ width: `${share(id, r.value) * 100}%`, background: n === 0 ? C.red : C.teal }} />
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="text-sm text-foreground" aria-live="polite">
        {measure.lesson}
      </p>
      <p className="text-xs text-muted-foreground">As reported by 1 January 2027. "Not reported" means we found no published figure. It doesn't mean zero.</p>
    </Surface>
  );
}
