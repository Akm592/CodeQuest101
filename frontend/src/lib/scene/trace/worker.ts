/// <reference lib="webworker" />
// Runs trace programs: Python the model wrote, executed with viz.py.
//
// Pyodide (CPython compiled to WebAssembly) is downloaded from the CDN the
// first time a trace is run, about 12 MB, then cached by the browser. It runs
// here, off the main thread, so a slow or endless program can't freeze the
// page: runner.ts terminates this worker when a run takes too long.
//
// The program is untrusted. viz.run checks it (no imports beyond a short
// list, no introspection, no eval/open) and runs it with trimmed builtins.
// Once Python has loaded, this worker also removes its own network and
// storage APIs, so even a program that got past those checks has nothing to
// reach. The worker never touches the page, its cookies or localStorage.

import vizSource from "./viz.py?raw";

const PYODIDE_VERSION = "314.0.8";
const INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

export type WorkerRequest = { type: "run"; id: number; source: string };
export type WorkerResponse =
  | { type: "ready" }
  | { type: "failed"; error: string }
  | { type: "result"; id: number; json: string };

interface Pyodide {
  FS: { writeFile(path: string, data: string): void };
  runPython(code: string): unknown;
  pyimport(name: string): { run(source: string): string };
}

const scope = self as unknown as DedicatedWorkerGlobalScope;

async function start(): Promise<(source: string) => string> {
  const url = `${INDEX_URL}pyodide.mjs`;
  const { loadPyodide } = (await import(/* @vite-ignore */ url)) as {
    loadPyodide(options: { indexURL: string; stdout?: (s: string) => void; stderr?: (s: string) => void }): Promise<Pyodide>;
  };
  const pyodide = await loadPyodide({ indexURL: INDEX_URL, stdout: () => {}, stderr: () => {} });
  pyodide.FS.writeFile("/home/pyodide/viz.py", vizSource);
  pyodide.runPython("import sys\nsys.path.insert(0, '/home/pyodide')\nimport viz");
  const viz = pyodide.pyimport("viz");
  lockDown();
  return (source) => viz.run(source);
}

/** Remove every way out of this worker. Python is loaded; nothing else is needed. */
function lockDown() {
  const names = [
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "WebTransport",
    "EventSource",
    "importScripts",
    "indexedDB",
    "caches",
    "BroadcastChannel",
    "Request",
  ];
  for (const name of names) {
    try {
      Object.defineProperty(scope, name, { value: undefined, configurable: false, writable: false });
    } catch {
      // Not every browser has every API; a missing one needs no removing.
    }
  }
}

const ready = start();

ready.then(
  () => scope.postMessage({ type: "ready" } satisfies WorkerResponse),
  (error: unknown) =>
    scope.postMessage({ type: "failed", error: error instanceof Error ? error.message : String(error) } satisfies WorkerResponse),
);

scope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;
  if (message.type !== "run") return;
  const run = await ready;
  let json: string;
  try {
    json = run(message.source);
  } catch (error) {
    // viz.run reports program errors itself; reaching here means Python itself broke.
    json = JSON.stringify({ ok: false, error: `Python failed: ${error instanceof Error ? error.message : String(error)}` });
  }
  scope.postMessage({ type: "result", id: message.id, json } satisfies WorkerResponse);
};
