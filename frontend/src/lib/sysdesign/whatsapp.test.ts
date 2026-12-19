// The WhatsApp page's claims about delivery, ticks, fan-out and load, checked.

import { describe, expect, it } from "vitest";

import { buildChatWalk, DEVICES, fanOut, GROUP_MAX, HOPS, IN_2014, perSpan, photoUpload, SCENARIOS, served, short, STORM, stormRun, type Ticks } from "./whatsapp";

const ORDER: Ticks[] = ["clock", "one", "two", "blue"];

describe("one message", () => {
  const walk = buildChatWalk();

  it("takes twelve hops and ends read, with nothing left on the server", () => {
    expect(walk).toHaveLength(HOPS.length);
    expect(walk).toHaveLength(12);
    expect(walk.at(-1)).toMatchObject({ ticks: "blue", stored: 0, delivered: DEVICES, done: true });
  });

  it("only ever moves the ticks forward", () => {
    for (let i = 1; i < walk.length; i++) expect(ORDER.indexOf(walk[i].ticks)).toBeGreaterThanOrEqual(ORDER.indexOf(walk[i - 1].ticks));
  });

  it("shows each tick only once it is true", () => {
    for (const s of walk) {
      if (s.ticks !== "clock") expect(s.stored + s.delivered, `hop ${s.sent}`).toBe(DEVICES); // the server has every copy
      if (s.ticks === "two" || s.ticks === "blue") expect(s.delivered, `hop ${s.sent}`).toBeGreaterThan(0);
    }
  });

  it("never loses or invents a copy: waiting plus delivered is what was uploaded", () => {
    let uploaded = 0;
    for (const [i, s] of walk.entries()) {
      if (HOPS[i].phase === "send" && HOPS[i].label.startsWith("“Hi”")) uploaded += 1;
      expect(s.stored).toBeGreaterThanOrEqual(0);
      expect(s.stored + s.delivered).toBe(uploaded);
    }
    expect(uploaded).toBe(DEVICES);
  });
});

describe("break it yourself", () => {
  it("calls an outcome good only when Ravi gets it once and Asha's ticks are true", () => {
    for (const s of SCENARIOS)
      for (const c of s.choices)
        for (const w of s.worlds[c.id]) {
          const label = `${s.id} / ${c.id} / ${w.name}`;
          if (w.verdict === "good") expect(w.copies === 1 && w.honest, label).toBe(true);
          if (w.copies > 1 || (w.copies === 0 && !w.honest)) expect(w.verdict, label).toBe("bad");
        }
  });

  it("has exactly one choice per failure that is right in every case, and it is the marked one", () => {
    for (const s of SCENARIOS) {
      const right = s.choices.filter((c) => s.worlds[c.id].every((w) => w.verdict === "good")).map((c) => c.id);
      expect(right, s.id).toEqual([s.right]);
    }
  });

  it("has an outcome for every choice, and a handling that ends", () => {
    for (const s of SCENARIOS) {
      for (const c of s.choices) expect(s.worlds[c.id]?.length, `${s.id} / ${c.id}`).toBeGreaterThan(0);
      expect(s.handling.at(-1)?.done, s.id).toBe(true);
    }
  });

  it("counts six hours of once-a-second retries correctly", () => {
    const push = SCENARIOS.find((s) => s.id === "offline")!.worlds.push[0].text;
    expect(push).toContain((6 * 3600).toLocaleString("en-US"));
  });
});

describe("groups", () => {
  it("costs one upload with a sender key, one per other device without", () => {
    expect(fanOut(GROUP_MAX, 1, false).fromPhone).toBe(1023);
    expect(fanOut(GROUP_MAX, 1, true).fromPhone).toBe(1);
    expect(fanOut(100, 2, false)).toEqual({ fromPhone: 199, fromServer: 199, setup: 0 });
    expect(fanOut(100, 2, true)).toEqual({ fromPhone: 1, fromServer: 199, setup: 199 });
  });

  it("uploads a photo once when it goes to a blob store", () => {
    expect(photoUpload(50, 1, 2, true)).toBe(2);
    expect(photoUpload(50, 1, 2, false)).toBe(98);
  });
});

describe("the reconnect storm", () => {
  const fixed = stormRun("fixed");
  const backoff = stormRun("backoff");

  it("never finishes more logins a second than the servers can handle", () => {
    for (const a of [0, 1, STORM.capacity, 10 * STORM.capacity]) expect(served(a)).toBeLessThanOrEqual(STORM.capacity);
  });

  it("gets everyone back with random, growing waits, and not with a fixed timer", () => {
    expect(backoff.back99).not.toBeNull();
    expect(backoff.back99!).toBeLessThan(STORM.seconds / 2);
    expect(fixed.back99).toBeNull();
    expect(fixed.done.at(-1)!).toBeLessThan(STORM.phones * 0.05);
  });

  it("sends far fewer attempts with random waits", () => {
    expect(backoff.total * 10).toBeLessThan(fixed.total);
  });

  it("never counts more phones back than there are", () => {
    for (const r of [fixed, backoff]) {
      for (let i = 1; i < r.done.length; i++) expect(r.done[i]).toBeGreaterThanOrEqual(r.done[i - 1]);
      expect(r.done.at(-1)!).toBeLessThanOrEqual(STORM.phones + 1);
    }
  });
});

describe("figures", () => {
  it("averages 100 billion a day to about 1.2 million a second", () => {
    expect(short(perSpan("second"))).toBe("1.2 million");
    expect(short(perSpan("day"))).toBe("100 billion");
  });

  it("sent out about twice what came in, in 2014, because of groups", () => {
    expect(IN_2014.outPerDay / IN_2014.inPerDay).toBeCloseTo(2.1, 1);
    expect(IN_2014.peakOutPerS / IN_2014.peakInPerS).toBeCloseTo(2.1, 1);
  });

  it("formats counts", () => {
    expect(short(4200)).toBe("4,200");
    expect(short(1_157_407)).toBe("1.2 million");
    expect(short(69_444_444)).toBe("69 million");
  });
});
