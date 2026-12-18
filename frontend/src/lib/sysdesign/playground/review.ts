// The AI tutor's review of a playground run. The page has already decided
// pass or fail and diagnosed the run; this sends those facts (typed, in the
// backend's snake_case shape) to POST /playground/review, where the tutor
// explains them. See backend/app/llm/playground_review.py.

import { api } from "../../api";
import type { Challenge } from "./challenges";
import { serverCount, type PlaygroundConfig } from "./config";
import { checkGoals, diagnose, type RunSummary } from "./evaluate";

export interface ReviewPayload {
  design: {
    users: { rps: number; write_pct: number; timeout_ms: number; retries: number };
    lb_policy: PlaygroundConfig["lb"]["policy"];
    app: { servers: number; workers: number; ms: number };
    cache: { enabled: boolean; size: number; policy: PlaygroundConfig["cache"]["policy"] };
    db: { workers: number; ms: number; replicas: number };
    faults: { crash_app: boolean; slow_db: boolean; spike: boolean };
    machines: number;
  };
  results: {
    p50_ms: number;
    p99_ms: number;
    error_rate: number;
    timeouts: number;
    errors: number;
    rejected: number;
    goodput_rps: number;
    retry_share: number;
    hit_rate: number | null;
    app: { util: number; max_queue: number };
    db: { util: number; max_queue: number };
  };
  challenge?: {
    id: string;
    title: string;
    brief: string;
    passed: boolean;
    checks: { label: string; ok: boolean; actual: string; target: string }[];
    hints_seen: number;
    hints_total: number;
  };
  diagnosis: string[];
  question?: string;
}

export interface Review {
  summary: string;
  why: string[];
  try_next: string;
  interview_tip: string;
  answer?: string;
}

export const MAX_QUESTION = 400;

/** Any review request: the guided builder's above, or a canvas design (lib/sysdesign/canvas/review.ts). */
export type AnyReviewPayload = ReviewPayload | (Omit<ReviewPayload, "design" | "results"> & { canvas: unknown; results: Omit<ReviewPayload["results"], "app" | "db"> });

const round = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

export function reviewPayload(c: PlaygroundConfig, s: RunSummary, challenge: Challenge | undefined, hintsSeen: number, question?: string): ReviewPayload {
  const verdict = challenge ? checkGoals(s, c, challenge.goals) : null;
  const tier = (t: "app" | "db") => ({ util: round(s.tiers[t]?.util ?? 0), max_queue: Math.round(s.tiers[t]?.maxQueue ?? 0) });
  const q = question?.trim().slice(0, MAX_QUESTION);
  return {
    design: {
      users: { rps: c.users.rps, write_pct: c.users.writePct, timeout_ms: c.users.timeoutMs, retries: c.users.retries },
      lb_policy: c.lb.policy,
      app: { ...c.app },
      cache: { ...c.cache },
      db: { ...c.db },
      faults: { crash_app: c.faults.crashApp, slow_db: c.faults.slowDb, spike: c.faults.spike },
      machines: serverCount(c),
    },
    results: {
      p50_ms: round(s.p50, 1),
      p99_ms: round(s.p99, 1),
      error_rate: round(s.errorRate, 4),
      timeouts: Math.round(s.timeouts),
      errors: Math.round(s.errors),
      rejected: Math.round(s.rejected),
      goodput_rps: round(s.goodputRps, 1),
      retry_share: round(s.retryShare),
      hit_rate: s.hitRate == null ? null : round(s.hitRate),
      app: tier("app"),
      db: tier("db"),
    },
    ...(challenge && verdict
      ? {
          challenge: {
            id: challenge.id,
            title: challenge.title,
            brief: challenge.brief,
            passed: verdict.passed,
            checks: verdict.checks.map(({ label, ok, actual, target }) => ({ label, ok, actual, target })),
            hints_seen: Math.min(hintsSeen, challenge.hints.length),
            hints_total: challenge.hints.length,
          },
        }
      : {}),
    diagnosis: diagnose(s, c),
    ...(q ? { question: q } : {}),
  };
}

type HttpError = { response?: { data?: { detail?: unknown }; status?: number }; code?: string };

export class ReviewError extends Error {}

function readable(error: unknown): ReviewError {
  const { response: res, code } = error as HttpError;
  if (res?.status === 429) return new ReviewError(typeof res.data?.detail === "string" ? res.data.detail : "Too many requests. Try again later.");
  if (res?.status === 422) return new ReviewError("The tutor couldn't read this run. Run it again and retry.");
  if (typeof res?.data?.detail === "string") return new ReviewError(res.data.detail);
  if (code === "ECONNABORTED") return new ReviewError("The tutor took too long to answer. Try again.");
  return new ReviewError("Couldn't reach the AI tutor. Check your connection and try again.");
}

// The same run and question reviewed twice in one visit costs one request.
const cache = new Map<string, Promise<Review>>();

export function fetchReview(payload: AnyReviewPayload): Promise<Review> {
  const key = JSON.stringify(payload);
  const hit = cache.get(key);
  if (hit) return hit;
  const p = api
    .post("/playground/review", payload, { timeout: 60_000 })
    .then((res) => res.data as Review)
    .catch((e) => {
      cache.delete(key);
      throw readable(e);
    });
  cache.set(key, p);
  return p;
}
