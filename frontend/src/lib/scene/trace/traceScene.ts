// Build a scene by running the model's program, not by trusting typed-in states.
//
// 1. POST /chat/visualize/program: the model returns the solution to show and
//    a Python program that runs it on an example with viz.py.
// 2. The program runs in the Python worker; viz.step records the real
//    contents of every structure at each step.
// 3. If it fails (an exception, a bad highlight, an endless loop) the error
//    goes to POST /chat/visualize/repair, up to MAX_REPAIRS times.
// 4. If it runs, check.ts measures the picture. Problems a learner would see
//    (a drawing shrunk until unreadable, text spilling out of its box) go to
//    the same repair endpoint. If a repair makes things worse or fails, the
//    best picture so far is shown: a slightly cramped scene beats none.
//
// If it still fails, or Python can't load here, this throws TraceFailed or
// PythonUnavailable and fetchScene falls back to the older way: the model
// writing the scene directly.

import { api } from "../../api";
import type { Scene, SceneOutcome, TraceRequest } from "../types";
import { checkScene, repairNote } from "../check";
import { readFollowUp } from "../outcome";
import { parseScene } from "../validate";
import { preloadPython, runProgram, type RunResult } from "./runner";

/** As the eval (backend/evals/viz_eval.py). */
export const MAX_REPAIRS = 2;

export interface TraceProgram {
  title: string;
  summary: string;
  code: { language: string; lines: string[] };
  program: string;
}

/** What the trace is doing now, for the loading screen. */
export type TraceStage = "writing" | "running" | "fixing";

/** The program kept failing after every repair. */
export class TraceFailed extends Error {}

export interface TraceDeps {
  post(path: string, body: unknown): Promise<unknown>;
  run(source: string): Promise<RunResult>;
  preload(): void;
}

const defaultDeps: TraceDeps = {
  post: (path, body) => api.post(path, body, { timeout: 120_000 }).then((res) => res.data as unknown),
  run: runProgram,
  preload: preloadPython,
};

type Reply = { feasible: false; reason: string } | { feasible: true; trace: TraceProgram };

function readReply(data: unknown): Reply {
  const body = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
  if (body.feasible === false) {
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason : "";
    return { feasible: false, reason: reason || "This one doesn't break down into clear steps on a small example." };
  }
  const t = body.trace as Partial<TraceProgram> | undefined;
  if (
    !t ||
    typeof t.program !== "string" ||
    typeof t.title !== "string" ||
    !t.code ||
    !Array.isArray(t.code.lines)
  ) {
    throw new TraceFailed("the trace program came back incomplete");
  }
  return { feasible: true, trace: t as TraceProgram };
}

/** A recorded run plus the solution it traced, as a checked scene. */
export function sceneFrom(trace: TraceProgram, recorded: unknown): { ok: true; scene: Scene } | { ok: false; error: string } {
  const parts = (typeof recorded === "object" && recorded !== null ? recorded : {}) as Record<string, unknown>;
  const parsed = parseScene({ title: trace.title, summary: trace.summary, code: trace.code, ...parts });
  return parsed.ok ? { ok: true, scene: parsed.value } : { ok: false, error: `the recorded scene is invalid: ${parsed.error}` };
}

export async function traceScene(
  context: string,
  trace?: TraceRequest,
  onStage?: (stage: TraceStage) => void,
  deps: TraceDeps = defaultDeps,
): Promise<SceneOutcome> {
  // Python downloads while the model writes the program.
  deps.preload();
  onStage?.("writing");
  const first = await deps.post("/chat/visualize/program", { context, ...(trace && { trace }) });
  let reply = readReply(first);
  // Offered with whatever scene is shown in the end; repairs don't repeat it.
  const followUp = readFollowUp((typeof first === "object" && first !== null ? first : {}) as Record<string, unknown>);
  const shown = (scene: Scene): SceneOutcome => ({ feasible: true, scene, ...(followUp && { followUp }) });

  // The best scene that ran so far, with how many fixable problems it has.
  let best: { scene: Scene; problems: number } | null = null;
  for (let repairs = 0; ; repairs++) {
    if (!reply.feasible) {
      if (best) return shown(best.scene);
      return reply;
    }
    onStage?.("running");
    const ran = await deps.run(reply.trace.program);
    const built = ran.ok ? sceneFrom(reply.trace, ran.scene) : ran;
    let error: string;
    if (built.ok) {
      const problems = checkScene(built.scene);
      const note = repairNote(problems);
      const count = problems.filter((p) => p.fix).length;
      if (!best || count < best.problems) best = { scene: built.scene, problems: count };
      if (note === null) return shown(built.scene);
      error = note;
    } else {
      error = built.error;
    }
    if (repairs >= MAX_REPAIRS) {
      if (best) return shown(best.scene);
      throw new TraceFailed(error);
    }
    onStage?.("fixing");
    try {
      reply = readReply(await deps.post("/chat/visualize/repair", { context, trace: reply.trace, error: error.slice(0, 2000) }));
    } catch (e) {
      // A failed repair costs the polish, not the picture.
      if (best) return shown(best.scene);
      throw e;
    }
  }
}
