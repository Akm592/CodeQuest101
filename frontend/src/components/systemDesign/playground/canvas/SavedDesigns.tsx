// The panel under the canvas's Save button: save the design to the account by
// name, and open, rename or delete saved ones. Guests are asked for an account.

import { FolderOpen, Loader2, Pencil, Save, Trash2 } from "lucide-react";
import * as React from "react";

import type { CanvasDesign } from "../../../../lib/sysdesign/canvas/model";
import { createDesign, deleteDesign, fetchDesign, listDesigns, MAX_DESIGNS, MAX_NAME, renameDesign, saveError, updateDesign, type CanvasDoc, type SavedDesign } from "../../../../lib/sysdesign/canvas/saved";
import { decodeCanvas } from "../../../../lib/sysdesign/canvas/share";
import { C } from "../../../ml/colors";
import { AccountLinks } from "../../../progress/SavePrompt";
import { Input } from "../../../ui/input";
import { Surface } from "../../../ui/surface";
import { toolBtn } from "./editorState";

interface Props {
  account: string | null;
  /** The canvas now, encoded. */
  c: string;
  empty: boolean;
  doc: CanvasDoc;
  onDoc: (doc: CanvasDoc) => void;
  onOpen: (cd: CanvasDesign, saved: SavedDesign) => void;
  /** Keeps the canvas in this browser before leaving for the login page. */
  onLogin: () => void;
}

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

const NameForm: React.FC<{ label: string; initial: string; busy: boolean; onSubmit: (name: string) => void; onCancel: () => void }> = ({ label, initial, busy, onSubmit, onCancel }) => {
  const [name, setName] = React.useState(initial);
  const id = React.useId();
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && !busy) onSubmit(name.trim());
      }}
    >
      <div className="min-w-0 flex-1 basis-56 space-y-1">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
        <Input id={id} autoFocus value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} />
      </div>
      <button type="submit" className={toolBtn} disabled={busy || !name.trim()}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
      </button>
      <button type="button" className={toolBtn} onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
};

type Ask = { id: string; what: "open" | "rename" | "delete" } | null;

export const SavedDesigns: React.FC<Props> = ({ account, c, empty, doc, onDoc, onOpen, onLogin }) => {
  const [naming, setNaming] = React.useState<string | null>(null); // the new design's id while its name is asked for
  const [listing, setListing] = React.useState(false);
  const [list, setList] = React.useState<SavedDesign[] | null>(null);
  const [ask, setAsk] = React.useState<Ask>(null);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);

  // The canvas can move on to another design while a request is out: its answer must not be tied to the new one.
  const live = React.useRef(doc);
  live.current = doc;
  const unsaved = c !== doc.base && !empty;

  if (!account)
    return (
      <div className="space-y-3">
        <p className="text-sm leading-relaxed">Create a free account or log in to save this design. You can keep up to 50 and open them on any device.</p>
        <AccountLinks onLeave={onLogin} />
        <p className="text-xs text-muted-foreground">Kept in this browser only for now.</p>
      </div>
    );

  const request = async (job: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    await job();
    setBusy(false);
  };

  const load = async () => {
    const r = await listDesigns();
    if (r.ok) setList(r.data);
    else setMessage("Couldn't load your designs. Try again.");
  };

  const save = () => {
    const saved = doc.saved;
    if (!saved) return setNaming(crypto.randomUUID());
    void request(async () => {
      const r = await updateDesign(saved, c);
      if (!r.ok) return setMessage(saveError(r.message));
      if (r.data) {
        if (live.current === doc) onDoc({ saved: r.data, base: c });
      } else if (live.current === doc) {
        onDoc({ saved: null, base: "" });
        setMessage(`“${saved.name}” was changed or deleted somewhere else, so it was left alone. Save this canvas as a new design to keep it.`);
        setNaming(crypto.randomUUID());
      }
      if (listing) await load();
    });
  };

  const saveNew = (name: string) => {
    const id = naming;
    if (!id) return;
    void request(async () => {
      const r = await createDesign(id, name, c);
      if (!r.ok) return setMessage(saveError(r.message));
      if (live.current === doc) onDoc({ saved: r.data, base: c });
      setNaming(null);
      if (listing) await load();
    });
  };

  const toggleList = () => {
    setListing(!listing);
    setAsk(null);
    if (!listing) void request(load);
  };

  const open = (d: SavedDesign) =>
    void request(async () => {
      const r = await fetchDesign(d.id);
      if (!r.ok) return setMessage("Couldn't open that design. Try again.");
      const cd = r.data && decodeCanvas(r.data.design);
      if (!r.data || !cd) {
        setMessage(r.data ? "That design couldn't be read." : `“${d.name}” is no longer there.`);
        return load();
      }
      const { id, name, updated_at } = r.data;
      onOpen(cd, { id, name, updated_at });
      setNaming(null);
      setAsk(null);
      setListing(false);
    });

  const rename = (d: SavedDesign, name: string) =>
    void request(async () => {
      const r = await renameDesign(d.id, name);
      if (!r.ok) return setMessage("Couldn't rename it. Try again.");
      const now = live.current;
      // Only the name moves on: if the design itself changed elsewhere, the next save must still notice.
      if (r.data && now.saved?.id === d.id) onDoc({ ...now, saved: { ...now.saved, name, updated_at: now.saved.updated_at === d.updated_at ? r.data.updated_at : now.saved.updated_at } });
      setAsk(null);
      await load();
    });

  const remove = (d: SavedDesign) =>
    void request(async () => {
      const r = await deleteDesign(d.id);
      if (!r.ok) return setMessage("Couldn't delete it. Try again.");
      if (live.current.saved?.id === d.id) onDoc({ saved: null, base: "" });
      setAsk(null);
      await load();
    });

  const small = "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm text-foreground hover:bg-ink/[0.06] disabled:opacity-50";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={toolBtn} onClick={save} disabled={busy || empty || naming !== null || (!!doc.saved && !unsaved)}>
          <Save className="h-4 w-4" /> {doc.saved ? "Save changes" : "Save design"}
        </button>
        {doc.saved && (
          <button type="button" className={toolBtn} onClick={() => setNaming(crypto.randomUUID())} disabled={busy || empty || naming !== null}>
            Save as new
          </button>
        )}
        <button type="button" className={toolBtn} onClick={toggleList} aria-expanded={listing}>
          <FolderOpen className="h-4 w-4" /> My designs
        </button>
        <span role="status" className="min-w-0 break-words text-xs text-muted-foreground">
          {doc.saved ? `“${doc.saved.name}” · ${unsaved ? "Unsaved changes" : "Saved to your account"}` : empty ? "" : "Not saved to your account"}
        </span>
      </div>

      {message && (
        <p role="alert" className="text-sm" style={{ color: C.redText }}>
          {message}
        </p>
      )}

      {naming !== null && (
        <Surface variant="card" radius="2xl" className="p-4">
          <NameForm key={naming} label="Name this design" initial="" busy={busy} onSubmit={saveNew} onCancel={() => setNaming(null)} />
        </Surface>
      )}

      {listing && (
        <Surface variant="card" radius="2xl" className="space-y-3 p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold text-foreground">My designs</h3>
            {list && (
              <span className="text-xs text-muted-foreground">
                {list.length} of {MAX_DESIGNS}
              </span>
            )}
          </div>
          {!list && (busy ? <p className="text-sm text-muted-foreground">Loading your designs…</p> : <button type="button" className={toolBtn} onClick={() => void request(load)}>Try again</button>)}
          {list?.length === 0 && <p className="text-sm text-muted-foreground">Nothing saved yet. Build something and press “Save design”.</p>}
          {!!list?.length && (
            <ul className="divide-y divide-ink/[0.08]">
              {list.map((d) => {
                const what = ask?.id === d.id ? ask.what : null;
                return (
                  <li key={d.id} className="space-y-2 py-2.5">
                    {what === "rename" ? (
                      <NameForm label="New name" initial={d.name} busy={busy} onSubmit={(name) => rename(d, name)} onCancel={() => setAsk(null)} />
                    ) : (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <div className="min-w-0 flex-1 basis-48">
                          <p className="break-words text-sm font-medium text-foreground">{d.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {day(d.updated_at)}
                            {doc.saved?.id === d.id && " · On the canvas"}
                          </p>
                        </div>
                        <div className="flex gap-1">
                          <button type="button" className={small} disabled={busy} aria-label={`Open ${d.name}`} onClick={() => (unsaved ? setAsk({ id: d.id, what: "open" }) : open(d))}>
                            Open
                          </button>
                          <button type="button" className={small} disabled={busy} aria-label={`Rename ${d.name}`} onClick={() => setAsk({ id: d.id, what: "rename" })}>
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button type="button" className={small} disabled={busy} aria-label={`Delete ${d.name}`} onClick={() => setAsk({ id: d.id, what: "delete" })}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}
                    {(what === "open" || what === "delete") && (
                      <div className="flex flex-wrap items-center gap-2 text-sm text-foreground">
                        <span>{what === "open" ? "Your canvas has unsaved changes. Opening this will replace it." : "Delete this design? This can't be undone."}</span>
                        <button type="button" className={toolBtn} disabled={busy} onClick={() => (what === "open" ? open(d) : remove(d))}>
                          {what === "open" ? "Open anyway" : "Delete"}
                        </button>
                        <button type="button" className={toolBtn} onClick={() => setAsk(null)}>
                          Cancel
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Surface>
      )}
    </div>
  );
};
