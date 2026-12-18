// What the learner has done on each problem, kept in this browser only:
// whether it was accepted or tried, and the design they were working on.

import { decodeCanvas, encodeCanvas } from "../canvas/share";
import type { CanvasDesign } from "../canvas/model";

export type ProblemStatus = "accepted" | "tried";

interface Saved {
  status?: ProblemStatus;
  /** The design, as a share-link string (validated on load), plus block roles, which share links leave out. */
  draft?: { c: string; roles: Record<string, "app" | "db"> };
}

const KEY = "cq.designProblems.v1";

function readAll(): Record<string, Saved> {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function write(id: string, change: (s: Saved) => Saved) {
  if (typeof window === "undefined") return;
  try {
    const all = readAll();
    all[id] = change(all[id] ?? {});
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage full or blocked: progress just isn't kept.
  }
}

export function statusOf(id: string): ProblemStatus | undefined {
  const s = readAll()[id]?.status;
  return s === "accepted" || s === "tried" ? s : undefined;
}

/** Accepted stays accepted, whatever later submits do. */
export function recordSubmit(id: string, accepted: boolean) {
  write(id, (s) => ({ ...s, status: accepted || s.status === "accepted" ? "accepted" : "tried" }));
}

export function loadDraft(id: string): CanvasDesign | null {
  const d = readAll()[id]?.draft;
  if (!d || typeof d.c !== "string") return null;
  const cd = decodeCanvas(d.c);
  if (!cd) return null;
  const ids = new Set(cd.design.nodes.map((n) => n.id));
  const roles: Record<string, "app" | "db"> = {};
  if (d.roles && typeof d.roles === "object") for (const [k, v] of Object.entries(d.roles)) if (ids.has(k) && (v === "app" || v === "db")) roles[k] = v;
  return { ...cd, roles };
}

export function saveDraft(id: string, cd: CanvasDesign) {
  const roles = Object.fromEntries(Object.entries(cd.roles ?? {}).filter((e): e is [string, "app" | "db"] => e[1] === "app" || e[1] === "db"));
  write(id, (s) => ({ ...s, draft: { c: encodeCanvas(cd), roles } }));
}

export function clearDraft(id: string) {
  write(id, (s) => ({ status: s.status }));
}
