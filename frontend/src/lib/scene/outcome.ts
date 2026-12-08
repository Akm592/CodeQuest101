// The response of POST /chat/visualize, as the player needs it. Separate from
// fetchScene so it can be tested without the network client.

import type { SceneOutcome, TraceRequest } from "./types";
import { parseScene } from "./validate";

export class SceneError extends Error {}

const MAX_FOLLOW_UP_CHARS = 300;

/**
 * The reply's tiny case to trace next, or undefined. Optional, so a missing or
 * malformed one is dropped rather than failing the scene it came with.
 */
export function readFollowUp(body: Record<string, unknown>): TraceRequest | undefined {
  const raw = body.follow_up;
  if (typeof raw !== "object" || raw === null) return undefined;
  const parts = raw as Record<string, unknown>;
  const text = (key: string) => {
    const value = parts[key];
    return typeof value === "string" && value.trim() ? value.trim().slice(0, MAX_FOLLOW_UP_CHARS) : null;
  };
  const problem = text("problem");
  const input = text("input");
  const approach = text("approach");
  return problem && input && approach ? { problem, input, approach } : undefined;
}

/** Turn the endpoint's JSON into an outcome, or throw a readable SceneError. */
export function toOutcome(data: unknown): SceneOutcome {
  const body = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
  // The model judged this can't be traced faithfully, and said why. Not an error.
  if (body.feasible === false) {
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason : "";
    return { feasible: false, reason: reason || "This one doesn't break down into clear steps on a small example." };
  }
  const parsed = parseScene(body.scene);
  if (!parsed.ok) throw new SceneError(parsed.error);
  const followUp = readFollowUp(body);
  return { feasible: true, scene: parsed.value, ...(followUp && { followUp }) };
}
