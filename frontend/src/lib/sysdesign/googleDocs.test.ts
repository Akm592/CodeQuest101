// The Google Docs page's claims about merging, checked.

import { describe, expect, it } from "vitest";

import {
  applyChange,
  buildDocsWalk,
  type Change,
  changeBetween,
  COPY_EVERY,
  describeChange,
  EDIT_COUNTS,
  hear,
  match,
  moveCursor,
  newSession,
  opening,
  PEOPLE,
  positionOf,
  SCENARIOS,
  sendNext,
  serverTakes,
  transform,
  typeText,
} from "./googleDocs";

/** A small seeded generator, so a failure can be run again. */
const randomFrom = (seed: number) => (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const LETTERS = ["a", "bc", "def", " ", "😀", "", ""];

function randomEdit(text: string, pick: (n: number) => number): string {
  const chars = Array.from(text);
  const at = pick(chars.length + 1);
  chars.splice(at, pick(4), LETTERS[pick(LETTERS.length)]);
  return chars.join("");
}

describe("changes", () => {
  it("turns one text into another, and never splits an emoji", () => {
    const pick = randomFrom(11);
    for (let i = 0; i < 3000; i++) {
      const before = "We 😀 meet 😁 on Monday";
      const after = i % 2 ? randomEdit(before, pick) : before.replace("😀", ["😂", "", "😀😂"][pick(3)]);
      const change = changeBetween(before, after);
      expect(applyChange(before, change)).toBe(after);
      for (const part of change) if (typeof part === "string") expect(() => encodeURIComponent(part)).not.toThrow();
    }
  });

  it("gives the same text whichever change goes first", () => {
    const pick = randomFrom(5);
    for (let i = 0; i < 5000; i++) {
      const text = "Hello world".slice(0, pick(12));
      const a = changeBetween(text, randomEdit(text, pick));
      const b = changeBetween(text, randomEdit(text, pick));
      const [a2, b2] = transform(a, b);
      expect(applyChange(applyChange(text, a), b2)).toBe(applyChange(applyChange(text, b), a2));
    }
  });

  it("moves a delete past letters typed in front, as in Google's “EASY AS 123” example", () => {
    const text = "EASY AS 123";
    const erase = changeBetween(text, "EASY AS ");
    const typed = changeBetween(text, "IT" + text);
    expect(positionOf(erase)).toBe(9);
    const moved = transform(typed, erase)[1];
    expect(positionOf(moved)).toBe(11);
    expect(applyChange("IT" + text, moved)).toBe("ITEASY AS ");
    expect(describeChange(erase)).toBe("delete 3 letters at 9");
  });

  it("keeps a cursor next to the same letters", () => {
    expect(moveCursor(["Hi "], 4)).toBe(7);
    expect(moveCursor([6, " there"], 4)).toBe(4);
    expect(moveCursor([1, -2, 5], 6)).toBe(4);
    expect(moveCursor([1, -5], 3)).toBe(1);
    // Typing at the cursor itself goes after it, so your own next letter stays with your words.
    expect(moveCursor([4, "x"], 4)).toBe(4);
  });
});

/** Two people type at random while messages arrive in any order; then everything is delivered. */
function randomSession(seed: number, move: boolean) {
  const pick = randomFrom(seed);
  const s = newSession("We meet on Monday");
  for (let i = 0; i < 40; i++) {
    const who = PEOPLE[pick(2)];
    const b = s.browsers[who];
    [
      () => typeText(s, who, randomEdit(b.text, pick)),
      () => typeText(s, who, randomEdit(b.text, pick)),
      () => sendNext(s, who),
      () => serverTakes(s, who, move),
      () => hear(s, who, move),
      () => (b.online = !b.online),
    ][pick(6)]();
  }
  for (const p of PEOPLE) s.browsers[p].online = true;
  for (let i = 0; match(s) === "travelling" && i < 500; i++)
    for (const p of PEOPLE) {
      sendNext(s, p);
      serverTakes(s, p, move);
      for (const q of PEOPLE) while (s.browsers[q].inbox.length) hear(s, q, move);
    }
  return s;
}

describe("two people typing", () => {
  it("ends with three equal copies in 3,000 random sessions, and never sends two changes at once", () => {
    for (let seed = 1; seed <= 3000; seed++) {
      const s = randomSession(seed, true);
      expect(match(s), `seed ${seed}`).toBe("same");
      // The server's document is its list of changes, played from the start.
      expect(s.list.reduce((text, x) => applyChange(text, x.change), "We meet on Monday")).toBe(s.text);
    }
  });

  it("almost always ends with different copies when positions aren't moved", () => {
    let different = 0;
    for (let seed = 1; seed <= 500; seed++) if (match(randomSession(seed, false)) === "different") different++;
    expect(different).toBeGreaterThan(400);
  });

  it("sends letters typed in a row as one change", () => {
    const s = newSession("on Monday");
    typeText(s, "meera", "Xon Monday");
    sendNext(s, "meera");
    for (const t of ["Xon Monday ", "Xon Monday a", "Xon Monday at"]) typeText(s, "meera", t);
    expect(s.browsers.meera.waiting).toEqual([[10, " at"] satisfies Change]);
  });
});

describe("the guided example", () => {
  it("ends as in Google's post: “Hello world!”, with “!” moved from 6 to 12", () => {
    const last = buildDocsWalk().at(-1)!;
    expect(last.session.text).toBe("Hello world!");
    expect(match(last.session)).toBe("same");
    expect(last.session.list.map((x) => [describeChange(x.change), x.movedFrom])).toEqual([
      ["add “Hello” at 1", null],
      ["add “ world” at 6", null],
      ["add “!” at 12", 6],
    ]);
  });

  it("ends with the copies its text describes when nothing is moved", () => {
    const { session } = buildDocsWalk(false).at(-1)!;
    expect(session.text).toBe("!Hello world");
    expect(session.browsers.meera.text).toBe("!Hello world");
    expect(session.browsers.arjun.text).toBe("Hello world!");
    expect(match(session)).toBe("different");
  });
});

describe("break it yourself", () => {
  it("has one good choice per problem, the marked one, and a handling that ends", () => {
    for (const s of SCENARIOS) {
      expect(s.choices.filter((c) => c.verdict === "good").map((c) => c.id), s.id).toEqual([s.right]);
      expect(s.handling.at(-1)?.done, s.id).toBe(true);
    }
  });
});

describe("opening a long document", () => {
  it("never plays as many changes as there are between two full copies", () => {
    expect(opening(50_000, 0)).toEqual({ play: 50_000, copies: 0 });
    expect(opening(50_000, 1000)).toEqual({ play: 999, copies: 50 });
    for (const edits of EDIT_COUNTS) for (const every of COPY_EVERY.filter(Boolean)) expect(opening(edits, every).play).toBeLessThan(every);
  });
});
