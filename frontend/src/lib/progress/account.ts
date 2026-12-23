// Who the learner's progress belongs to right now, and a change signal for
// views that show it.
//
// Signed out, progress lives under a "guest" key in this browser, as it always
// has. Signed in, it lives under a key for that account, which is a local copy
// of the rows in Supabase: the page reads it straight away and works offline,
// and the copy is pushed to the account in the background.

import { useSyncExternalStore } from "react";

import { supabase } from "../supabaseClient";

let uid: string | null = null;
// False until auth has loaded and, when signed in, the first sync with the
// account has finished (or failed). A view that writes progress as soon as it
// opens, like a problem's draft, waits for it: before then it would read the
// wrong copy, and its write would look newer than the account's.
let ready = false;
// False until auth has loaded: before that, nobody knows whose progress to show.
let known = false;
const listeners = new Set<() => void>();

export const accountId = () => uid;

/** Set by ProgressSync once auth has loaded, and whenever the signed-in user changes. */
export function setAccountId(id: string | null) {
  if (id === uid && ready) return;
  uid = id;
  known = true;
  ready = !id;
  emitProgress();
}

/** Called by ProgressSync when the first sync for this account is done. */
export function markReady(id: string) {
  if (uid !== id || ready) return;
  ready = true;
  emitProgress();
}

/** Whose progress to show: an account id, null for a guest, or undefined until auth has loaded. */
export const useAccountId = () => useSyncExternalStore(onProgressChange, () => (known ? uid : undefined), () => undefined);

export const useProgressReady = () => useSyncExternalStore(onProgressChange, () => ready, () => false);

/** The localStorage key for this kind of progress: the guest key, or the account's copy. */
export const localKey = (base: string, id: string | null = uid) => (id ? `${base}.u.${id}` : base);

export function onProgressChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitProgress() {
  for (const fn of [...listeners]) fn();
}

export function readJson<T extends object>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "null");
    return raw && typeof raw === "object" && Array.isArray(raw) === Array.isArray(fallback) ? (raw as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: progress just isn't kept in this browser.
  }
}

export function removeKey(key: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Blocked storage: nothing to remove.
  }
}

const REMOTE_TIMEOUT_MS = 8000;

export type RemoteResult<T> = { ok: true; data: T } | { ok: false; message: string };

/** Runs one Supabase query with a time limit, and says why it failed. */
export async function remoteResult<T>(query: (db: typeof supabase) => PromiseLike<{ data: T | null; error: unknown }>): Promise<RemoteResult<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), REMOTE_TIMEOUT_MS);
    });
    const res = await Promise.race([Promise.resolve(query(supabase)), timeout]);
    if (!res) return { ok: false, message: "timeout" };
    if (res.error) return { ok: false, message: String((res.error as { message?: unknown }).message ?? res.error) };
    return { ok: true, data: (res.data ?? ([] as unknown)) as T };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  } finally {
    clearTimeout(timer);
  }
}

/** The rows, or null when the query failed or took too long: callers keep their local copy and try again later. */
export async function remote<T>(query: (db: typeof supabase) => PromiseLike<{ data: T | null; error: unknown }>): Promise<T | null> {
  const res = await remoteResult(query);
  return res.ok ? res.data : null;
}
