// Fetch the trace for a clicked "Visualize this" button.
//
// Nothing is generated until the click. Generation takes several seconds and
// costs a model call, so the result is kept for the rest of the visit:
// closing the player and reopening the same button is instant. The backend
// caches too; this saves the round trip.
//
// The scene is traced first (the model writes a program, the browser runs
// it: see trace/traceScene.ts). If that can't work here, the model writes the
// scene directly, as before.

import { api } from "../api";
import { SceneError, toOutcome } from "./outcome";
import { PythonUnavailable } from "./trace/runner";
import { TraceFailed, traceScene, type TraceStage } from "./trace/traceScene";
import type { SceneOutcome, TraceRequest } from "./types";

const cache = new Map<string, Promise<SceneOutcome>>();
// Who wants to hear a request's stage, and the latest one. A second caller of
// the same request (React's StrictMode re-runs effects; reopening the player
// mid-trace) joins the first one's request, so it must hear its stages too.
const stages = new Map<string, { latest: TraceStage; listeners: Set<(stage: TraceStage) => void> }>();
const MAX_CONTEXT_CHARS = 12000;

type HttpError = { response?: { data?: { detail?: unknown }; status?: number }; code?: string };

/**
 * Whether asking for the scene directly could succeed where tracing failed.
 * Not for a used-up quota or a rate limit: the direct way would hit the same.
 */
export function shouldFallBack(error: unknown): boolean {
  if (error instanceof TraceFailed || error instanceof PythonUnavailable) return true;
  const res = (error as HttpError).response;
  if (res?.status === 404 || res?.status === 422) return true; // an older backend, or a program it refused
  return res?.status === 502 && typeof res.data?.detail === "string" && res.data.detail.startsWith("Couldn't build");
}

function readableError(error: unknown): SceneError {
  if (error instanceof SceneError) return error;
  const { response: res, code } = error as HttpError;
  if (res?.status === 429) return new SceneError("Too many requests. Wait a minute and try again.");
  if (typeof res?.data?.detail === "string") return new SceneError(res.data.detail);
  if (code === "ECONNABORTED") return new SceneError("The visualization took too long to build. Try again.");
  return new SceneError("Couldn't reach the visualization service. Check your connection and try again.");
}

function directScene(body: { context: string; trace?: TraceRequest }): Promise<SceneOutcome> {
  return api.post("/chat/visualize", body, { timeout: 120_000 }).then((res) => toOutcome(res.data));
}

export function fetchScene(
  context: string,
  trace?: TraceRequest,
  onStage?: (stage: TraceStage) => void,
): Promise<SceneOutcome> {
  const body = { context: context.slice(0, MAX_CONTEXT_CHARS), ...(trace && { trace }) };
  const key = JSON.stringify(body);
  const hit = cache.get(key);
  if (hit) {
    const live = stages.get(key);
    if (live && onStage) {
      live.listeners.add(onStage);
      onStage(live.latest);
    }
    return hit;
  }

  const live = { latest: "writing" as TraceStage, listeners: new Set(onStage ? [onStage] : []) };
  stages.set(key, live);
  const announce = (stage: TraceStage) => {
    live.latest = stage;
    live.listeners.forEach((listen) => listen(stage));
  };

  const request = traceScene(body.context, trace, announce)
    .catch((error: unknown) => {
      if (!shouldFallBack(error)) throw error;
      announce("writing");
      return directScene(body);
    })
    .catch((error: unknown) => {
      cache.delete(key); // a failure must stay retryable
      throw readableError(error);
    })
    .finally(() => stages.delete(key));

  cache.set(key, request);
  return request;
}
