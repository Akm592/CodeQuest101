// Labels shared by the canvas pieces, kept apart so the node and the settings
// panel name things the same way as the guided builder.

import type { LbPolicy } from "../../../../lib/sysdesign/engine/types";

export const LB_LABEL: Record<LbPolicy, string> = { roundRobin: "Round robin", random: "Random", leastOutstanding: "Least busy", powerOfTwo: "Best of two" };

export const msLabel = (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${Math.round(x)} ms`);
export const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
