// The UPI page's "Break it yourself", standing alone inside an article.

import * as React from "react";

import { type ActionId, type Scenario, SCENARIOS } from "../../lib/sysdesign/upi";
import BreakIt from "../systemDesign/upi/BreakIt";

export default function UpiBreakIt() {
  const [scenario, setScenario] = React.useState<Scenario>(SCENARIOS.find((s) => s.id === "credit-timeout") ?? SCENARIOS[0]);
  const [action, setAction] = React.useState<ActionId | null>(null);
  return (
    <div className="my-8">
      <BreakIt
        scenario={scenario}
        action={action}
        onScenario={(s) => {
          setScenario(s);
          setAction(null);
        }}
        onAction={setAction}
      />
    </div>
  );
}
