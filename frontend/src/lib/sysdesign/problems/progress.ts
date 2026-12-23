// What the learner has done on each problem: whether it was accepted or tried,
// and the design they were working on.
//
// It is always read from this browser, so the page never waits on the network.
// Signed out, that is all there is. Signed in, the browser copy belongs to the
// account and is kept in step with the problem_progress table in Supabase:
// changes are marked dirty and pushed a moment later, and on sign-in the
// account's rows, the browser copy and any guest progress are merged.

import { accountId, emitProgress, localKey, readJson, remote, removeKey, writeJson } from "../../progress/account";
import { decodeCanvas, encodeCanvas } from "../canvas/share";
import type { CanvasDesign } from "../canvas/model";

export type ProblemStatus = "accepted" | "tried";

export interface Draft {
  /** The design, as a share-link string (validated on load), plus block roles, which share links leave out. */
  c: string;
  roles: Record<string, "app" | "db">;
}

export interface Saved {
  status?: ProblemStatus;
  draft?: Draft;
  /** When the draft last changed (ms), to pick the newer one when merging. */
  at?: number;
  /** Changed here and not yet saved to the account. */
  dirty?: boolean;
}

type Store = Record<string, Saved>;

/** A row of public.problem_progress, as the browser reads and writes it. */
export interface ProblemRow {
  problem_id: string;
  status: ProblemStatus | null;
  draft: Draft | null;
  updated_at?: string;
}

const KEY = "cq.designProblems.v1";
const ID = /^[a-z0-9-]{1,60}$/;
const PUSH_DELAY_MS = 1500;

const read = (key = localKey(KEY)): Store => readJson<Store>(key, {});

function write(id: string, change: (s: Saved) => Saved) {
  const all = read();
  all[id] = change(all[id] ?? {});
  if (accountId()) all[id].dirty = true;
  writeJson(localKey(KEY), all);
  if (accountId()) schedulePush();
  emitProgress();
}

/** Same roles, whatever the key order: the database's jsonb does not keep it. */
const rolesKey = (r?: Record<string, string> | null) => JSON.stringify(Object.entries(r ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
const sameDraft = (a?: Draft | null, b?: Draft | null) => (!a || !b ? !a === !b : a.c === b.c && rolesKey(a.roles) === rolesKey(b.roles));

const isStatus = (v: unknown): v is ProblemStatus => v === "accepted" || v === "tried";
const isDraft = (v: unknown): v is Draft => !!v && typeof v === "object" && typeof (v as Draft).c === "string";

export function statusOf(id: string): ProblemStatus | undefined {
  const s = read()[id]?.status;
  return isStatus(s) ? s : undefined;
}

/** Accepted stays accepted, whatever later submits do. */
export function recordSubmit(id: string, accepted: boolean) {
  write(id, (s) => ({ ...s, status: accepted || s.status === "accepted" ? "accepted" : "tried" }));
}

export function loadDraft(id: string): CanvasDesign | null {
  const d = read()[id]?.draft;
  if (!isDraft(d)) return null;
  const cd = decodeCanvas(d.c);
  if (!cd) return null;
  const ids = new Set(cd.design.nodes.map((n) => n.id));
  const roles: Record<string, "app" | "db"> = {};
  if (d.roles && typeof d.roles === "object") for (const [k, v] of Object.entries(d.roles)) if (ids.has(k) && (v === "app" || v === "db")) roles[k] = v;
  return { ...cd, roles };
}

export function saveDraft(id: string, cd: CanvasDesign) {
  const roles = Object.fromEntries(Object.entries(cd.roles ?? {}).filter((e): e is [string, "app" | "db"] => e[1] === "app" || e[1] === "db"));
  const draft: Draft = { c: encodeCanvas(cd), roles };
  // Opening a problem saves what it loaded: that is no change, and must not
  // count as newer than a draft saved on another device.
  // Compare after a decode, since loading tidies a stored design.
  const old = read()[id]?.draft;
  const tidy = (c: string) => {
    const d = decodeCanvas(c);
    return d ? encodeCanvas(d) : c;
  };
  if (old && isDraft(old) && sameDraft(old.c === draft.c ? old : { ...old, c: tidy(old.c) }, draft)) return;
  write(id, (s) => ({ ...s, draft, at: Date.now() }));
}

export function clearDraft(id: string) {
  write(id, (s) => ({ status: s.status, at: Date.now() }));
}

// ---------------------------------------------------------------------------
// Merging and syncing with the account

const rank = (s?: ProblemStatus | null) => (s === "accepted" ? 2 : s === "tried" ? 1 : 0);

/**
 * Merges the account's rows, this browser's copy of them and guest progress.
 * Accepted always wins; for the draft, the newest wins. An entry is dirty when
 * the result differs from what the account holds, so it needs pushing.
 */
export function mergeProgress(rows: ProblemRow[], mine: Store, guest: Store): Store {
  const fromRows: Store = {};
  for (const r of rows) {
    if (!ID.test(r.problem_id)) continue;
    fromRows[r.problem_id] = {
      status: isStatus(r.status) ? r.status : undefined,
      draft: isDraft(r.draft) ? r.draft : undefined,
      at: r.updated_at ? Date.parse(r.updated_at) || 0 : 0,
    };
  }
  const out: Store = {};
  const ids = new Set([...Object.keys(fromRows), ...Object.keys(mine), ...Object.keys(guest)].filter((id) => ID.test(id)));
  for (const id of ids) {
    const sources = [fromRows[id], mine[id], guest[id]].filter((s): s is Saved => !!s);
    const status = sources.reduce<ProblemStatus | undefined>((best, s) => (rank(s.status) > rank(best) ? s.status : best), undefined);
    // Newest draft wins (a cleared draft, with a time but no draft, counts too). On a tie, keep a draft.
    const newest = sources.reduce((b, s) => ((s.at ?? 0) > (b.at ?? 0) || ((s.at ?? 0) === (b.at ?? 0) && !b.draft && s.draft) ? s : b));
    const merged: Saved = { status, draft: newest.draft, at: newest.at };
    const row = fromRows[id];
    const same = !!row && row.status === merged.status && sameDraft(row.draft, merged.draft);
    if (!same) merged.dirty = true;
    if (merged.status === undefined) delete merged.status;
    if (merged.draft === undefined) delete merged.draft;
    if (merged.at === undefined) delete merged.at;
    out[id] = merged;
  }
  return out;
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;
let pushing: Promise<void> | null = null;

function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void pushDirty(), PUSH_DELAY_MS);
}

/** Pushes every dirty entry to the account. On failure they stay dirty and go with the next push. */
export async function pushDirty(): Promise<void> {
  const uid = accountId();
  if (!uid) return;
  if (pushing) {
    await pushing;
    return pushDirty();
  }
  pushing = (async () => {
    const key = localKey(KEY, uid);
    const sent = Object.entries(read(key)).filter(([, s]) => s.dirty);
    if (!sent.length) return;
    const rows = sent.map(([problem_id, s]) => ({ problem_id, status: s.status ?? null, draft: s.draft ?? null }));
    const ok = await remote((db) => db.from("problem_progress").upsert(rows, { onConflict: "user_id,problem_id" }));
    if (ok === null || accountId() !== uid) return;
    // Clear the flag only where nothing changed while the push was in flight.
    const now = read(key);
    for (const [id, s] of sent) if (now[id] && JSON.stringify({ ...now[id], dirty: true }) === JSON.stringify({ ...s, dirty: true })) delete now[id].dirty;
    writeJson(key, now);
  })();
  try {
    await pushing;
  } finally {
    pushing = null;
  }
}

/**
 * On sign-in (and when the browser comes back online): fetch the account's
 * rows, merge in this browser's copy and any guest progress, then push what
 * the account is missing. Guest progress is moved into the account once.
 * Resolves true when the account was reached.
 */
export async function syncProblems(): Promise<boolean> {
  const uid = accountId();
  if (!uid) return false;
  const rows = await remote<ProblemRow[]>((db) => db.from("problem_progress").select("problem_id,status,draft,updated_at"));
  if (accountId() !== uid) return false;
  // Not reached (offline, or the tables are not there yet): guest progress
  // stays where it is and is merged on the next sync. Moving it in blind would
  // push it over whatever the account holds, such as a newer draft.
  if (!rows) return false;
  const merged = mergeProgress(rows, read(localKey(KEY, uid)), read(KEY));
  writeJson(localKey(KEY, uid), merged);
  removeKey(KEY);
  emitProgress();
  await pushDirty();
  return true;
}

/** On sign-out: forget the account's copy in this browser, unless some of it is not saved yet. */
export function forgetAccountCopy(uid: string) {
  const key = localKey(KEY, uid);
  if (!Object.values(read(key)).some((s) => s.dirty)) removeKey(key);
}
