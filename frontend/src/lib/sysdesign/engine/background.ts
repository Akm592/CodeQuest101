// Run a simulation in a Web Worker and get the result as a promise. Where
// workers aren't available (tests, very old browsers) it runs inline instead.

import { runSimulation, type SimResult } from "./engine";
import type { Design, Scenario } from "./types";

type Pending = { resolve: (r: SimResult) => void; reject: (e: Error) => void };

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, Pending>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./simWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ id: number; result?: SimResult; error?: string }>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.result) p.resolve(e.data.result);
      else p.reject(new Error(e.data.error ?? "The simulation failed."));
    };
    worker.onerror = (e) => cancelRuns(new Error(e.message || "The simulation failed."));
  }
  return worker;
}

export function runInBackground(design: Design, scenario: Scenario): Promise<SimResult> {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => runSimulation(design, scenario));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, design, scenario });
  });
}

/** Stop whatever is running (say, when the learner changes the design mid-run). */
export function cancelRuns(reason = new Error("Cancelled")): void {
  worker?.terminate();
  worker = null;
  for (const p of pending.values()) p.reject(reason);
  pending.clear();
}
