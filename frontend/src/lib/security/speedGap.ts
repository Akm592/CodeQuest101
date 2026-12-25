// How far an intruder gets before anyone responds, at the median pace between
// commands that Unit 42 measured for human operators and for AI agents.

export const GAP_SECONDS = { human: 23.9, ai: 1.4 } as const;
export type Operator = keyof typeof GAP_SECONDS;

/** Commands finished in the time the defender takes to respond. */
export const commandsBefore = (who: Operator, responseSeconds: number) => Math.floor(responseSeconds / GAP_SECONDS[who]);

export const RESPONSES = [
  { value: 10, label: "10 seconds" },
  { value: 60, label: "1 minute" },
  { value: 900, label: "15 minutes" },
  { value: 3600, label: "1 hour" },
];
