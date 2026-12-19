// Asha's ticks, as WhatsApp draws them.

import * as React from "react";

import type { Ticks } from "../../../lib/sysdesign/whatsapp";
import { C } from "../../ml/colors";

/** Asha's ticks, drawn as WhatsApp draws them: a clock, then one or two check marks. */
export const TickMark: React.FC<{ ticks: Ticks; size?: number }> = ({ ticks, size = 22 }) => {
  const color = ticks === "blue" ? C.sky : C.muted;
  if (ticks === "clock")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx={12} cy={12} r={8} fill="none" stroke={C.muted} strokeWidth={1.8} />
        <path d="M12 7.5V12l3 2" fill="none" stroke={C.muted} strokeWidth={1.8} strokeLinecap="round" />
      </svg>
    );
  return (
    <svg width={size * 1.3} height={size} viewBox="0 0 31 24" aria-hidden="true">
      <path d="M3 13l5 5L19 6" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      {ticks !== "one" && <path d="M12 18L24 6" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" />}
    </svg>
  );
};
