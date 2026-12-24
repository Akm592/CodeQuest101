// The model behind the Google Docs case study: shared editing with operational
// transformation (OT), as Google's engineers described it in September 2010.
// A document is a list of changes. A browser sends one change at a time, the
// server puts changes in order, and each change is moved to fit the ones that
// were saved before it.

import type { BaseStep } from "../algorithms/types";

// ---------------------------------------------------------------------------
// Changes. A change is a walk over the text: a positive number keeps that many
// letters, a negative one deletes them, and a string is typed in.

export type Change = (number | string)[];

function add(out: Change, part: number | string) {
  if (!part) return;
  const last = out[out.length - 1];
  if (typeof part === "string" && typeof last === "string") out[out.length - 1] = last + part;
  else if (typeof part === "number" && typeof last === "number" && part > 0 === last > 0) out[out.length - 1] = last + part;
  else out.push(part);
}

const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/** The one change that turns `before` into `after`. */
export function changeBetween(before: string, after: string): Change {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) start++;
  // An emoji is two code units: never keep half of one.
  if (start && (isLow(before.charCodeAt(start)) || isLow(after.charCodeAt(start)))) start--;
  let end = 0;
  while (end < shorter - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  if (end && isLow(before.charCodeAt(before.length - end))) end--;
  const out: Change = [];
  add(out, start);
  add(out, after.slice(start, after.length - end));
  add(out, -(before.length - start - end));
  add(out, end);
  return out;
}

export function applyChange(text: string, change: Change): string {
  let at = 0;
  let out = "";
  for (const part of change) {
    if (typeof part === "string") out += part;
    else if (part > 0) {
      out += text.slice(at, at + part);
      at += part;
    } else at -= part;
  }
  return out + text.slice(at);
}

/**
 * Two changes made to the same text, rewritten so each can follow the other.
 * Where both type at one spot, `first`'s letters go first: `first` is always
 * the one the server saved first, so every copy makes the same choice.
 */
export function transform(first: Change, second: Change): [Change, Change] {
  const outFirst: Change = [];
  const outSecond: Change = [];
  const a = first.slice();
  const b = second.slice();
  let p = a.shift();
  let q = b.shift();
  while (p !== undefined || q !== undefined) {
    if (typeof p === "string") {
      add(outFirst, p);
      add(outSecond, p.length);
      p = a.shift();
    } else if (typeof q === "string") {
      add(outFirst, q.length);
      add(outSecond, q);
      q = b.shift();
    } else if (p === undefined || q === undefined) {
      throw new Error("The two changes were made to texts of different lengths.");
    } else {
      const n: number = Math.min(Math.abs(p), Math.abs(q));
      if (p > 0 && q > 0) {
        add(outFirst, n);
        add(outSecond, n);
      } else if (p < 0 && q > 0) add(outFirst, -n);
      else if (p > 0) add(outSecond, -n);
      // Both deleted the same letters: nothing is left for either to do.
      p = Math.abs(p) === n ? a.shift() : p - Math.sign(p) * n;
      q = Math.abs(q) === n ? b.shift() : q - Math.sign(q) * n;
    }
  }
  return [outFirst, outSecond];
}

/** Where a change starts, counting from 1 as Google's posts do. */
export const positionOf = (change: Change): number => (typeof change[0] === "number" && change[0] > 0 ? change[0] : 0) + 1;

/** Where a cursor ends up after someone else's change. */
export function moveCursor(change: Change, cursor: number): number {
  let at = 0;
  let out = cursor;
  for (const part of change) {
    if (at > cursor) break;
    if (typeof part === "string") {
      if (at < cursor) out += part.length;
    } else if (part > 0) at += part;
    else {
      out -= Math.max(0, Math.min(-part, cursor - at));
      at -= part;
    }
  }
  return out;
}

export function describeChange(change: Change): string {
  const typed = change.filter((x) => typeof x === "string").join("");
  const cut = change.reduce<number>((sum, x) => (typeof x === "number" && x < 0 ? sum - x : sum), 0);
  const what = [cut ? `delete ${cut} ${cut === 1 ? "letter" : "letters"}` : "", typed ? `add “${typed}”` : ""].filter(Boolean).join(", ");
  return `${what} at ${positionOf(change)}`;
}

// ---------------------------------------------------------------------------
// Two browsers and a server.

export type Who = "meera" | "arjun";
export const PEOPLE: Who[] = ["meera", "arjun"];
export const NAME: Record<Who, string> = { meera: "Meera", arjun: "Arjun" };

export interface Browser {
  text: string;
  /** The text without the changes still waiting to be sent. */
  base: string;
  /** The last change it has heard about from the server. */
  seen: number;
  /** Sent, and not answered yet. Never more than one. */
  sent: Change | null;
  waiting: Change[];
  note: string;
  online: boolean;
  /** Saved changes the server has sent that haven't arrived: indexes into the list. */
  inbox: number[];
}

export interface Saved {
  who: Who;
  change: Change;
  /** Where it was, when the server had to move it. */
  movedFrom: number | null;
}

export interface Session {
  browsers: Record<Who, Browser>;
  /** The server's document, and its list of changes. */
  text: string;
  list: Saved[];
  /** On their way to the server. `seen` is what the sender had heard about when it sent. */
  outbox: { who: Who; change: Change; seen: number }[];
}

const newBrowser = (text: string): Browser => ({ text, base: text, seen: 0, sent: null, waiting: [], note: "", online: true, inbox: [] });
export const newSession = (text = ""): Session => ({ browsers: { meera: newBrowser(text), arjun: newBrowser(text) }, text, list: [], outbox: [] });

/** Someone types: it shows on their own screen at once, and waits to be sent. */
export function typeText(s: Session, who: Who, after: string) {
  const b = s.browsers[who];
  if (after === b.text) return;
  const together = changeBetween(b.base, after);
  // Letters typed in a row wait together, and go as one change.
  if (b.waiting.length === 1 && !together.some((x) => typeof x === "number" && x < 0)) b.waiting = [together];
  else {
    if (!b.waiting.length) b.base = b.text;
    b.waiting.push(changeBetween(b.text, after));
  }
  b.text = after;
  b.note = "";
}

/** Sends the next waiting change, unless one is still unanswered. */
export function sendNext(s: Session, who: Who): boolean {
  const b = s.browsers[who];
  if (b.sent || !b.waiting.length || !b.online) return false;
  b.sent = b.waiting.shift()!;
  b.base = applyChange(b.base, b.sent);
  s.outbox.push({ who, change: b.sent, seen: b.seen });
  return true;
}

/** The server takes a change, moves it past everything its sender hadn't seen, saves it and tells both browsers. */
export function serverTakes(s: Session, who: Who, move: boolean) {
  const i = s.outbox.findIndex((m) => m.who === who);
  if (i < 0) return;
  const [m] = s.outbox.splice(i, 1);
  let change = m.change;
  if (move) for (const saved of s.list.slice(m.seen)) change = transform(saved.change, change)[1];
  const from = positionOf(m.change);
  s.text = applyChange(s.text, change);
  s.list.push({ who, change, movedFrom: positionOf(change) === from ? null : from });
  for (const p of PEOPLE) s.browsers[p].inbox.push(s.list.length - 1);
}

/**
 * The next message from the server arrives. For the browser's own change it is
 * the reply. Someone else's change is moved past the browser's own unsaved
 * ones, and they are moved past it. Returns the change made to the text, if any.
 */
export function hear(s: Session, who: Who, move: boolean): Change | null {
  const b = s.browsers[who];
  const index = b.inbox.shift();
  if (index === undefined) return null;
  const saved = s.list[index];
  b.seen++;
  if (saved.who === who) {
    b.sent = null;
    b.note = "The server has saved my change.";
    return null;
  }
  let change = saved.change;
  let moved = "";
  const pass = (mine: Change): Change => {
    const [theirs, next] = transform(change, mine);
    if (positionOf(next) !== positionOf(mine)) {
      const typed = mine.find((x) => typeof x === "string");
      moved = ` My own ${typed ? `“${typed}”` : "delete"} moves from ${positionOf(mine)} to ${positionOf(next)}.`;
    }
    change = theirs;
    return next;
  };
  if (move && b.sent) b.sent = pass(b.sent);
  b.base = applyChange(b.base, change);
  if (move) b.waiting = b.waiting.map(pass);
  b.text = applyChange(b.text, change);
  b.note = `Got ${NAME[saved.who]}’s change: ${describeChange(change)}.${moved}`;
  return change;
}

/** The page's two ways to treat a change that arrives late. */
export const MOVE_OPTIONS = [
  { value: "yes", label: "Move positions (OT)" },
  { value: "no", label: "Don't move them" },
];

export type Match = "travelling" | "same" | "different";

/** Whether all three copies agree, once nothing is on its way. */
export function match(s: Session): Match {
  if (s.outbox.length || PEOPLE.some((p) => s.browsers[p].sent || s.browsers[p].waiting.length || s.browsers[p].inbox.length)) return "travelling";
  return PEOPLE.every((p) => s.browsers[p].text === s.text) ? "same" : "different";
}

// ---------------------------------------------------------------------------
// Google's own example from September 2010, with our names.

export type DocsPhase = "type" | "send" | "order" | "save" | "reply" | "receive" | "load";

export interface DocsStep extends BaseStep {
  phase: DocsPhase;
  title: string;
  session: Session;
}

export function buildDocsWalk(move = true): DocsStep[] {
  const s = newSession();
  const steps: DocsStep[] = [];
  const step = (phase: DocsPhase, title: string, explanation: string, done = false) =>
    steps.push({ phase, title, explanation, session: structuredClone(s), ...(done ? { done } : {}) });

  typeText(s, "meera", "Hello");
  sendNext(s, "meera");
  step("type", "Meera types “Hello”", "It shows on her screen at once. She doesn't wait for the server. The change is on its way.");

  typeText(s, "meera", "Hello world");
  typeText(s, "arjun", "!");
  step("type", "Both keep typing", "Meera adds “ world”. It waits, because a browser sends only one change at a time. Arjun types “!” into what is still an empty page for him.");

  serverTakes(s, "meera", move);
  hear(s, "meera", move);
  hear(s, "arjun", move);
  step(
    "save",
    "The server saves change 1",
    move
      ? "Meera gets a reply. Arjun gets “Hello”. His own “!” was at 1, but five letters now sit in front of it, so his browser moves it to 6."
      : "Meera gets a reply. Arjun gets “Hello”. His own “!” still says position 1, though five letters now sit in front of it.",
  );

  sendNext(s, "meera");
  sendNext(s, "arjun");
  serverTakes(s, "meera", move);
  step("send", "Both send at the same moment", "Meera's “ world” reaches the server first, so it becomes change 2. Arjun's “!” is still on its way.");

  hear(s, "meera", move);
  hear(s, "arjun", move);
  step(
    "receive",
    "Everyone hears about change 2",
    move ? "Arjun's “!” still has no reply, so his browser moves it again, past “ world”." : "Arjun's “!” still has no reply. On his own screen it happens to sit in the right place.",
  );

  serverTakes(s, "arjun", move);
  step(
    "order",
    "Arjun's “!” reaches the server",
    move
      ? "He sent it before he had seen change 2. The server makes the same move his browser made, from 6 to 12, and saves it as change 3."
      : "It still says position 1, so the server puts it in front of everything.",
  );

  hear(s, "meera", move);
  hear(s, "arjun", move);
  step(
    "receive",
    "Everyone has the last change",
    move ? "Three copies, no locks, and nobody waited to type." : "Meera and the server have “!Hello world”. Arjun has “Hello world!”. Nothing more is coming to put it right.",
    true,
  );
  return steps;
}

// ---------------------------------------------------------------------------
// Break it yourself.

export type Verdict = "good" | "meh" | "bad";

export interface DocsChoice {
  id: string;
  name: string;
  verdict: Verdict;
  result: string;
  why: string;
}

export interface DocsHandling extends BaseStep {
  phase: DocsPhase;
}

export interface DocsScenario {
  id: string;
  name: string;
  what: string;
  know: string;
  choices: DocsChoice[];
  right: string;
  /** Whether Google has described this, or it is the usual design. */
  source: "published" | "standard";
  handling: DocsHandling[];
}

export const SCENARIOS: DocsScenario[] = [
  {
    id: "lost-reply",
    name: "The reply gets lost",
    what: "Meera sends “Hello”. The server saves it, but its reply never arrives.",
    know: "Her browser can't tell whether the change was saved.",
    choices: [
      { id: "again", name: "Send it again as a new change", verdict: "bad", result: "The words appear twice", why: "The server saved it the first time, and now it saves it again." },
      { id: "same-id", name: "Send it again with the same ID", verdict: "good", result: "Saved once", why: "The server sees an ID it already has, changes nothing, and repeats the reply." },
      { id: "assume", name: "Assume it was saved", verdict: "bad", result: "The words may be gone", why: "If it was the request that got lost, nobody else ever sees them." },
    ],
    right: "same-id",
    source: "standard",
    handling: [
      { phase: "send", explanation: "Every change gets an ID in the browser before it is sent." },
      { phase: "save", explanation: "The server saves the ID together with the change." },
      { phase: "reply", explanation: "No reply for a while: the browser sends the same change with the same ID. The server finds the ID and only repeats its reply.", done: true },
    ],
  },
  {
    id: "offline",
    name: "An hour offline",
    what: "Arjun edits on a train for an hour. Meera edits the same document in the office.",
    know: "His changes were made to a version that is now an hour old.",
    choices: [
      { id: "newer", name: "Keep the newer copy", verdict: "bad", result: "One of them loses an hour of work", why: "Finished copies don't say who changed what, so one simply replaces the other." },
      { id: "move", name: "Move his changes past hers", verdict: "good", result: "Both kept", why: "It works the same after an hour as after a second. If both rewrote one sentence, every letter is there, but it may read badly: someone still has to look." },
      { id: "copy", name: "Save a second copy", verdict: "meh", result: "Nothing lost, but now there are two", why: "Someone has to join them by hand." },
    ],
    right: "move",
    source: "standard",
    handling: [
      { phase: "type", explanation: "Offline, his changes wait in his browser." },
      { phase: "receive", explanation: "Back online, his browser gets everything it missed, and moves his own waiting changes past it." },
      { phase: "send", explanation: "Then it sends his changes, one at a time, waiting for each reply." },
      { phase: "order", explanation: "The server moves each one past anything newer, and everyone gets it.", done: true },
    ],
  },
  {
    id: "crash",
    name: "The server crashes",
    what: "The server looking after this document stops while people type.",
    know: "Another server can take over, but it has only what was saved.",
    choices: [
      { id: "reply-first", name: "Reply first, save later", verdict: "bad", result: "Changes people think are safe are lost", why: "Their browsers got a reply, so they won't send those changes again." },
      { id: "save-first", name: "Save first, then reply", verdict: "good", result: "Nothing lost", why: "A change with no reply is still in the browser, which sends it again. In return, each reply takes slightly longer." },
      { id: "two", name: "Let two servers accept changes", verdict: "bad", result: "Two different change 57s", why: "With two orders for the same list, the copies drift apart." },
    ],
    right: "save-first",
    source: "standard",
    handling: [
      { phase: "save", explanation: "A change is written to storage on several machines before anyone gets a reply." },
      { phase: "load", explanation: "The new server loads the last full copy and plays the changes saved after it." },
      { phase: "reply", explanation: "Browsers connect again and resend anything without a reply. IDs stop a change being saved twice.", done: true },
    ],
  },
];

// ---------------------------------------------------------------------------
// Opening a long document.

/** The size limit in Google Drive Help. */
export const MAX_CHARACTERS = 1_020_000;
export const EDIT_COUNTS = [1_000, 10_000, 50_000, 200_000];
/** 0: never save a full copy. */
export const COPY_EVERY = [0, 1_000, 100];

/** The most changes played when a document is opened, and the full copies stored. */
export const opening = (edits: number, every: number) => ({
  play: every ? Math.min(edits, every - 1) : edits,
  copies: every ? Math.floor(edits / every) : 0,
});
