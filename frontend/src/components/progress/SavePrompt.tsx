// Asks guests to create an account, at the moments they have something worth
// keeping: a Save button that explains what an account does, and a card after a
// run or a submit. The card can be put away for a week; the button always stays.
// Both render nothing for someone who is signed in.

import { Save, X } from "lucide-react";
import * as React from "react";
import { Link, useLocation } from "react-router-dom";

import { readJson, useAccountId, writeJson } from "../../lib/progress/account";
import { loginHref, signupHref } from "../../lib/returnTo";
import { Surface } from "../ui/surface";

const pill = "inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium";

/** Create a free account, or log in. Both come back to this page. */
export const AccountLinks: React.FC<{ onLeave?: () => void }> = ({ onLeave }) => {
  const { pathname, search } = useLocation();
  return (
    <div className="flex flex-wrap gap-2">
      <Link to={signupHref(pathname + search)} onClick={onLeave} className={`${pill} bg-primary text-primary-foreground`}>
        Create a free account
      </Link>
      <Link to={loginHref(pathname + search)} onClick={onLeave} className={`${pill} glass-pill glass-hover text-foreground`}>
        Log in
      </Link>
    </div>
  );
};

interface GuestSaveProps {
  /** The button's words, e.g. "Save design". */
  label: string;
  /** What an account does here. */
  text: string;
  /** Where the work is until then. */
  note: string;
  /** Keeps the work in this browser before leaving the page. */
  onLeave?: () => void;
}

export const GuestSave: React.FC<GuestSaveProps> = ({ label, text, note, onLeave }) => {
  const account = useAccountId();
  const [open, setOpen] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  const button = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    // Capture: the canvas stops these events before they bubble up here.
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (account !== null) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div ref={box} className={open ? "relative z-30" : "relative"}>
        <button
          ref={button}
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={id}
          className="glass-pill glass-hover inline-flex min-h-9 items-center gap-1.5 px-3 text-sm text-foreground"
        >
          <Save className="h-4 w-4" /> {label}
        </button>
        {open && (
          <div id={id} role="group" aria-label={label} className="absolute left-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] space-y-3 rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl">
            <p className="text-sm leading-relaxed">{text}</p>
            <AccountLinks onLeave={onLeave} />
          </div>
        )}
      </div>
      <span className="text-xs text-muted-foreground">{note}</span>
    </div>
  );
};

const HIDE_KEY = "cq.savePrompt.v1";
const HIDE_MS = 7 * 24 * 60 * 60 * 1000;

export const SaveCard: React.FC<{ title: string; text: string; onLeave?: () => void }> = ({ title, text, onLeave }) => {
  const account = useAccountId();
  const [hidden, setHidden] = React.useState(() => Date.now() - (readJson<{ at?: number }>(HIDE_KEY, {}).at ?? 0) < HIDE_MS);
  if (account !== null || hidden) return null;
  return (
    <Surface variant="card" radius="2xl" className="relative space-y-3 border border-primary/40 p-4 pr-12 sm:p-5 sm:pr-14">
      <div className="space-y-1">
        <p className="text-base font-semibold text-foreground">{title}</p>
        <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
      </div>
      <AccountLinks onLeave={onLeave} />
      <button
        type="button"
        aria-label="Not now"
        title="Not now"
        onClick={() => {
          writeJson(HIDE_KEY, { at: Date.now() });
          setHidden(true);
        }}
        className="absolute right-2 top-2 inline-flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-ink/[0.06] hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </Surface>
  );
};
