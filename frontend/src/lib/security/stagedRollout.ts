// A bad change reaching a cloud's regions: all at once, or in growing groups.
// A simplified model. The region count is Microsoft's for 13 December 2026.

export const REGIONS = 57;
/** Regions reached after each group, when a change goes out in stages. */
const REACHED = [1, 4, 13, 33, REGIONS];

export type Plan = "once" | "hourly" | "daily";
/** Hours between one group and the next. */
const GAP: Record<Plan, number> = { once: 0, hourly: 1, daily: 24 };

export const PLANS: { value: Plan; label: string }[] = [
  { value: "once", label: "Everywhere at once" },
  { value: "hourly", label: "A new group every hour" },
  { value: "daily", label: "A new group every day" },
];
export const NOTICED: { value: number; label: string }[] = [
  { value: 0.5, label: "30 minutes" },
  { value: 2, label: "2 hours" },
  { value: 30, label: "30 hours" },
];

/** Regions that already have the bad change when someone notices and stops it. */
export function regionsHit(plan: Plan, noticedAfter: number): number {
  if (plan === "once") return REGIONS;
  const groups = Math.ceil(noticedAfter / GAP[plan]);
  return REACHED[Math.min(groups, REACHED.length) - 1];
}
