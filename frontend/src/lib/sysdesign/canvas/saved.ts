// Keeping playground designs: the last canvas, kept in this browser so a
// refresh never loses it, and named designs in the account (the saved_designs
// table). Both hold a design as a share-link string, checked again on load.

import { localKey, readJson, remoteResult, removeKey, writeJson, type RemoteResult } from "../../progress/account";

/** The most designs an account can hold; the database enforces it too. */
export const MAX_DESIGNS = 50;
export const MAX_NAME = 80;

export interface SavedDesign {
  id: string;
  name: string;
  /** The database's time of the last change, sent back on save to notice a change made elsewhere. */
  updated_at: string;
}

/** What the canvas is showing: the saved design it came from, if any, and the design as last saved or started. */
export interface CanvasDoc {
  saved: SavedDesign | null;
  base: string;
}

// ---------------------------------------------------------------------------
// The last canvas, in this browser

export interface LastCanvas extends CanvasDoc {
  c: string;
  at: number;
}

const KEY = "cq.playgroundCanvas.v1";

function read(account: string | null): LastCanvas | null {
  const r = readJson<Partial<LastCanvas>>(localKey(KEY, account), {});
  if (typeof r.c !== "string") return null;
  const s = r.saved;
  const saved = s && typeof s.id === "string" && typeof s.name === "string" && typeof s.updated_at === "string" ? { id: s.id, name: s.name, updated_at: s.updated_at } : null;
  return { c: r.c, base: typeof r.base === "string" ? r.base : "", saved, at: typeof r.at === "number" ? r.at : 0 };
}

export function keepLastCanvas(account: string | null, c: string, doc: CanvasDoc) {
  writeJson(localKey(KEY, account), { c, base: doc.base, saved: doc.saved, at: Date.now() });
}

/** The last canvas. On signing in, one made as a guest moves into the account when it is the newer. */
export function lastCanvas(account: string | null): LastCanvas | null {
  const mine = read(account);
  if (!account) return mine;
  const guest = read(null);
  if (!guest) return mine;
  removeKey(localKey(KEY, null));
  if (mine && mine.at >= guest.at) return mine;
  writeJson(localKey(KEY, account), guest);
  return guest;
}

/** On sign-out: forget the account's canvas in this browser, unless it has changes that were never saved. */
export function forgetLastCanvas(account: string) {
  const last = read(account);
  if (last && last.c === last.base) removeKey(localKey(KEY, account));
}

// ---------------------------------------------------------------------------
// Named designs, in the account. Row level security limits every query to the signed-in user's rows.

const COLS = "id,name,updated_at";

export const listDesigns = (): Promise<RemoteResult<SavedDesign[]>> => remoteResult<SavedDesign[]>((db) => db.from("saved_designs").select(COLS).order("updated_at", { ascending: false }));

/** Resolves to undefined when the design is no longer there. */
export async function fetchDesign(id: string): Promise<RemoteResult<(SavedDesign & { design: string }) | undefined>> {
  const r = await remoteResult<(SavedDesign & { design: string })[]>((db) => db.from("saved_designs").select(`${COLS},design`).eq("id", id));
  return r.ok ? { ok: true, data: r.data[0] } : r;
}

/** `id` is made by the caller and kept across retries, so a save that timed out but went through is not stored twice. */
export async function createDesign(id: string, name: string, design: string): Promise<RemoteResult<SavedDesign>> {
  const r = await remoteResult<SavedDesign[]>((db) => db.from("saved_designs").upsert({ id, name, design }, { onConflict: "id" }).select(COLS));
  return r.ok ? (r.data[0] ? { ok: true, data: r.data[0] } : { ok: false, message: "not saved" }) : r;
}

/** Saves over a design. Resolves to undefined, changing nothing, when it was changed or deleted elsewhere since `saved` was read. */
export async function updateDesign(saved: SavedDesign, design: string): Promise<RemoteResult<SavedDesign | undefined>> {
  const r = await remoteResult<SavedDesign[]>((db) => db.from("saved_designs").update({ design }).eq("id", saved.id).eq("updated_at", saved.updated_at).select(COLS));
  return r.ok ? { ok: true, data: r.data[0] } : r;
}

/** Resolves to undefined when the design is no longer there. */
export async function renameDesign(id: string, name: string): Promise<RemoteResult<SavedDesign | undefined>> {
  const r = await remoteResult<SavedDesign[]>((db) => db.from("saved_designs").update({ name }).eq("id", id).select(COLS));
  return r.ok ? { ok: true, data: r.data[0] } : r;
}

export const deleteDesign = (id: string) => remoteResult<unknown>((db) => db.from("saved_designs").delete().eq("id", id));

/** What to tell the learner when a request failed. */
export const saveError = (message: string) =>
  /row limit/.test(message) ? `You have ${MAX_DESIGNS} saved designs, which is the most an account can hold. Delete one to save another.` : "Couldn't reach your account. Your canvas is still kept in this browser. Try again.";
