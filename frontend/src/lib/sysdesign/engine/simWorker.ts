// Runs simulations off the main thread, so a long run never freezes the page.

import { runSimulation } from "./engine";
import type { Design, Scenario } from "./types";

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<{ id: number; design: Design; scenario: Scenario }>) => void) | null;
  postMessage(message: unknown): void;
};

ctx.onmessage = (e) => {
  const { id, design, scenario } = e.data;
  try {
    ctx.postMessage({ id, result: runSimulation(design, scenario) });
  } catch (err) {
    ctx.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
