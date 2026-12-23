// The topics a signed-in learner has marked as done (the study tracker).
//
// It needs an account: guests are asked to log in, and nothing is kept for
// them. Like the other progress, pages read a copy in this browser and changes
// are pushed to the study_progress table a moment later. A topic that is
// unmarked stays in the copy as "not done" until the account has deleted it.

import { useMemo, useSyncExternalStore } from "react";

import { accountId, emitProgress, localKey, onProgressChange, readJson, remote, removeKey, writeJson } from "./account";

export interface Mark {
  done: boolean;
  /** When it was marked (ms). */
  at: number;
  /** Changed here and not yet saved to the account. */
  dirty?: boolean;
}
type Store = Record<string, Mark>;

/** A row of public.study_progress. A row means done; there is no row otherwise. */
export interface StudyRow {
  topic_id: string;
  done_at: string;
}

const KEY = "cq.study.v1";
const ID = /^[A-Za-z0-9/_.-]{1,120}$/;
const PUSH_DELAY_MS = 1000;

const read = (uid: string): Store => {
  const raw = readJson<Record<string, unknown>>(localKey(KEY, uid), {});
  return Object.fromEntries(
    Object.entries(raw).filter((e): e is [string, Mark] => {
      const m = e[1] as Mark | null;
      return ID.test(e[0]) && !!m && typeof m === "object" && typeof m.done === "boolean" && typeof m.at === "number";
    }),
  );
};

/** Marks a topic as done or not done. Does nothing for a guest. */
export function setDone(topic: string, done: boolean) {
  const uid = accountId();
  if (!uid || !ID.test(topic)) return;
  const all = read(uid);
  if ((all[topic]?.done ?? false) === done) return;
  all[topic] = { done, at: Date.now(), dirty: true };
  writeJson(localKey(KEY, uid), all);
  emitProgress();
  clearTimeout(timer);
  timer = setTimeout(() => void pushStudy(), PUSH_DELAY_MS);
}

/** The account's rows, with changes made here and not saved yet on top. */
export function mergeStudy(rows: StudyRow[], mine: Store): Store {
  const out: Store = {};
  for (const r of rows) if (ID.test(r.topic_id)) out[r.topic_id] = { done: true, at: Date.parse(r.done_at) || 0 };
  // A clean entry the account no longer has was unmarked on another device.
  for (const [id, m] of Object.entries(mine)) if (m.dirty) out[id] = m;
  return out;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let failed = false;

// One request to the account at a time. A push that finished while a sync was
// still waiting for its rows would otherwise look like a topic the account lost.
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
  const next = queue.then(job);
  queue = next.catch(() => undefined);
  return next;
};

function setFailed(v: boolean) {
  if (failed === v) return;
  failed = v;
  emitProgress();
}

/** True while the last try to reach the account failed. */
export const useStudyFailed = () => useSyncExternalStore(onProgressChange, () => failed, () => false);

async function push(uid: string): Promise<boolean> {
  const sent = Object.entries(read(uid)).filter(([, m]) => m.dirty);
  const add = sent.filter(([, m]) => m.done);
  const drop = sent.filter(([, m]) => !m.done);
  const saved: [string, Mark][] = [];
  let ok = true;
  if (add.length) {
    const rows = add.map(([topic_id, m]) => ({ topic_id, done_at: new Date(m.at).toISOString() }));
    const res = await remote((db) => db.from("study_progress").upsert(rows, { onConflict: "user_id,topic_id" }));
    if (res) saved.push(...add);
    else ok = false;
  }
  if (drop.length && accountId() === uid) {
    const res = await remote((db) => db.from("study_progress").delete().in("topic_id", drop.map(([id]) => id)));
    if (res) saved.push(...drop);
    else ok = false;
  }
  if (saved.length) {
    // Leave alone whatever changed again while the request was on its way.
    const now = read(uid);
    for (const [id, m] of saved) {
      if (now[id]?.at !== m.at || now[id].done !== m.done) continue;
      if (m.done) delete now[id].dirty;
      else delete now[id];
    }
    writeJson(localKey(KEY, uid), now);
  }
  return ok;
}

/** Saves every unsaved change. On failure they stay marked and go with the next try. */
export function pushStudy(): Promise<void> {
  return inTurn(async () => {
    const uid = accountId();
    if (!uid) return;
    const ok = await push(uid);
    if (accountId() === uid) setFailed(!ok);
  });
}

/** On sign-in and when the browser comes back online: fetch the account's topics, then save what it is missing. */
export function syncStudy(): Promise<void> {
  return inTurn(async () => {
    const uid = accountId();
    if (!uid) return;
    const rows = await remote<StudyRow[]>((db) => db.from("study_progress").select("topic_id,done_at"));
    if (accountId() !== uid) return;
    if (!rows) return setFailed(true);
    writeJson(localKey(KEY, uid), mergeStudy(rows, read(uid)));
    emitProgress();
    const ok = await push(uid);
    if (accountId() === uid) setFailed(!ok);
  });
}

/** On sign-out: forget the account's copy in this browser, unless some of it is not saved yet. */
export function forgetStudyCopy(uid: string) {
  failed = false;
  if (!Object.values(read(uid)).some((m) => m.dirty)) removeKey(localKey(KEY, uid));
}

/** The done topics as text, so an unchanged list is an equal value between renders. */
const snapshot = () => {
  const uid = accountId();
  if (!uid) return "{}";
  return JSON.stringify(Object.fromEntries(Object.entries(read(uid)).filter(([, m]) => m.done).map(([id, m]) => [id, m.at])));
};

/** The signed-in learner's done topics, with when each was marked. Empty for guests. */
export function useDoneTopics(): ReadonlyMap<string, number> {
  const text = useSyncExternalStore(onProgressChange, snapshot, () => "{}");
  return useMemo(() => new Map(Object.entries(JSON.parse(text) as Record<string, number>)), [text]);
}
