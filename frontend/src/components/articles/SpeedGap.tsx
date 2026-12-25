// How many commands an intruder runs before the defender reacts: human pace against AI pace.

import * as React from "react";

import { commandsBefore, GAP_SECONDS, type Operator, RESPONSES } from "../../lib/security/speedGap";
import { C } from "../ml/colors";
import { Segmented } from "../ml/shared";
import { Surface } from "../ui/surface";

const ROWS: { who: Operator; label: string; color: string }[] = [
  { who: "human", label: "Human attacker", color: C.sky },
  { who: "ai", label: "AI agent", color: C.red },
];

export default function SpeedGap() {
  const [response, setResponse] = React.useState(900);
  const most = commandsBefore("ai", response);
  return (
    <Surface variant="card" radius="2xl" className="my-6 min-w-0 space-y-5 p-4 sm:p-5">
      <div className="space-y-2">
        <p className="font-semibold text-foreground">Someone is inside your server. How fast do you respond?</p>
        <Segmented label="Time until you respond" value={response} onChange={setResponse} options={RESPONSES} />
      </div>
      <ul className="space-y-4" aria-live="polite">
        {ROWS.map(({ who, label, color }) => {
          const n = commandsBefore(who, response);
          return (
            <li key={who} className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="font-semibold text-foreground">{label}</span>
                <span className="font-mono tabular-nums text-foreground">
                  {n.toLocaleString("en-US")} {n === 1 ? "command" : "commands"}
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden="true">
                <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${(n / most) * 100}%`, background: color }} />
              </div>
              <p className="text-xs text-muted-foreground">One every {GAP_SECONDS[who]} seconds</p>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        A simple model: it uses the median gap between commands that Unit 42 reported and assumes a steady pace. Real intrusions pause and restart.
      </p>
    </Surface>
  );
}
