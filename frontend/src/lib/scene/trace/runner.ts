// Run a trace program in the Python worker, with a time limit.
//
// One worker is kept for the visit: loading Python takes a few seconds the
// first time, then each run is quick. A run that goes over the time limit
// (an endless loop) terminates the worker; the next run starts a new one.

import type { WorkerRequest, WorkerResponse } from "./worker";

/** A run's time limit, once Python has loaded. The eval uses the same (evals/run_program.py). */
export const RUN_TIME_LIMIT_MS = 10_000;
/** How long loading Python may take: a 12 MB download on a slow connection. */
export const LOAD_TIME_LIMIT_MS = 90_000;

export type RunResult = { ok: true; scene: unknown } | { ok: false; error: string };

/** Python could not be loaded here (offline, CDN blocked, very old browser). */
export class PythonUnavailable extends Error {}

interface Live {
  worker: Worker;
  ready: Promise<void>;
}

let live: Live | null = null;
let nextId = 1;

function startWorker(): Live {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new PythonUnavailable("Python took too long to load.")), LOAD_TIME_LIMIT_MS);
    const onMessage = (event: MessageEvent<WorkerResponse>) => {
      if (event.data.type === "ready") resolve();
      else if (event.data.type === "failed") reject(new PythonUnavailable(event.data.error));
      else return;
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", (event) => {
      clearTimeout(timer);
      reject(new PythonUnavailable(event.message || "The Python worker failed to start."));
    });
  });
  const started = { worker, ready };
  // A worker that failed to load is not kept: the next run tries again.
  ready.catch(() => {
    if (live === started) stop();
  });
  return started;
}

function stop() {
  live?.worker.terminate();
  live = null;
}

/** Start loading Python now, so it is ready by the time a program arrives. */
export function preloadPython(): void {
  if (typeof Worker === "undefined") return;
  if (!live) live = startWorker();
  live.ready.catch(() => {}); // reported by the run that needs it
}

/** Run a program; resolves with what viz.run returned. Rejects only with PythonUnavailable. */
export async function runProgram(source: string): Promise<RunResult> {
  if (typeof Worker === "undefined") throw new PythonUnavailable("This browser can't run Python.");
  if (!live) live = startWorker();
  const current = live;
  await current.ready;

  const id = nextId++;
  return new Promise<RunResult>((resolve) => {
    const timer = setTimeout(() => {
      current.worker.removeEventListener("message", onMessage);
      if (live === current) stop();
      resolve({ ok: false, error: `the program ran for more than ${RUN_TIME_LIMIT_MS / 1000} seconds (an endless loop?)` });
    }, RUN_TIME_LIMIT_MS);
    const onMessage = (event: MessageEvent<WorkerResponse>) => {
      if (event.data.type !== "result" || event.data.id !== id) return;
      clearTimeout(timer);
      current.worker.removeEventListener("message", onMessage);
      resolve(parseResult(event.data.json));
    };
    current.worker.addEventListener("message", onMessage);
    current.worker.postMessage({ type: "run", id, source } satisfies WorkerRequest);
  });
}

/** viz.run's JSON, checked for shape. */
export function parseResult(json: string): RunResult {
  try {
    const data = JSON.parse(json) as { ok?: unknown; scene?: unknown; error?: unknown };
    if (data.ok === true) return { ok: true, scene: data.scene };
    if (typeof data.error === "string") return { ok: false, error: data.error };
  } catch {
    // fall through
  }
  return { ok: false, error: "the program's result could not be read" };
}
