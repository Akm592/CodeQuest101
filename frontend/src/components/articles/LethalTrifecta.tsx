// Give an AI email assistant abilities and see what a hidden instruction could do with them.

import * as React from "react";

import { ABILITIES, type Ability, assess, type Risk } from "../../lib/security/lethalTrifecta";
import { C } from "../ml/colors";
import { Surface } from "../ui/surface";

const RISK: Record<Risk, { label: string; color: string }> = {
  high: { label: "High risk", color: C.red },
  medium: { label: "Some risk", color: C.amber },
  low: { label: "Low risk", color: C.green },
};

export default function LethalTrifecta() {
  const [on, setOn] = React.useState<ReadonlySet<Ability>>(() => new Set(ABILITIES.map((a) => a.id)));
  const result = assess(on);
  const { label, color } = RISK[result.risk];

  const toggle = (id: Ability) => {
    const next = new Set(on);
    if (!next.delete(id)) next.add(id);
    setOn(next);
  };

  return (
    <Surface variant="card" radius="2xl" className="my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <p className="font-semibold text-foreground">You are building an AI email assistant. What can it do?</p>
      <ul className="space-y-2">
        {ABILITIES.map((a) => (
          <li key={a.id}>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-ink/[0.03] p-3">
              <input type="checkbox" checked={on.has(a.id)} onChange={() => toggle(a.id)} className="mt-0.5 h-5 w-5 shrink-0 rounded text-primary focus:ring-primary" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{a.label}</span>
                <span className="block text-xs text-muted-foreground">{a.example}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="rounded-xl border-l-4 bg-ink/[0.04] p-4" style={{ borderColor: color }} aria-live="polite">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 font-semibold text-foreground">{result.title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{result.detail}</p>
      </div>
    </Surface>
  );
}
