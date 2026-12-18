// The UPI page's claims about money, load and volume, checked.

import { describe, expect, it } from "vitest";

import { ACTIONS, AMOUNT, average, BANKS, buildUpiWalk, countIndian, GROWTH, LATEST, MESSAGES, PAID, PEAK, rupeesIndian, SCENARIOS, settle, START, STORM, storm, TOTAL } from "./upi";

describe("one payment", () => {
  const walk = buildUpiWalk();

  it("sends ten messages, all through the switch", () => {
    expect(walk).toHaveLength(10);
    for (const m of MESSAGES) expect([m.from, m.to].filter((l) => l === 2)).toHaveLength(1);
  });

  it("never creates or loses money, and ends with Ravi paid", () => {
    for (const s of walk) expect(s.asha + s.ravi + s.between).toBe(TOTAL);
    expect(walk.at(-1)).toMatchObject({ asha: START.asha - AMOUNT, ravi: START.ravi + AMOUNT, between: 0, done: true });
  });

  it("debits before it credits, with the money in between for messages 5 and 6 only", () => {
    expect(walk.filter((s) => s.between > 0).map((s) => s.sent)).toEqual([5, 6]);
  });
});

describe("break it yourself", () => {
  const settled = [`${START.asha},${START.ravi}`, `${START.asha - AMOUNT},${START.ravi + AMOUNT}`];

  it("calls an outcome good only when the payment is fully done or fully undone", () => {
    for (const s of SCENARIOS)
      for (const a of ACTIONS)
        for (const w of s.worlds[a.id]) {
          const label = `${s.id} / ${a.id} / ${w.name}`;
          if (w.verdict === "bad") expect(w.asha + w.ravi, label).not.toBe(TOTAL);
          else expect(settled, label).toContain(`${w.asha},${w.ravi}`);
        }
  });

  it("has exactly one action per failure that is right in every case, and it is the marked one", () => {
    for (const s of SCENARIOS) {
      const right = ACTIONS.filter((a) => s.worlds[a.id].every((w) => w.verdict === "good")).map((a) => a.id);
      expect(right, s.id).toEqual([s.right]);
    }
  });

  it("has two possible worlds exactly when a bank didn't reply", () => {
    for (const s of SCENARIOS) for (const a of ACTIONS) expect(s.worlds[a.id], s.id).toHaveLength(s.id.endsWith("timeout") ? 2 : 1);
  });

  it("creates ₹500 by reversing a credit that had gone through", () => {
    const w = SCENARIOS.find((s) => s.id === "credit-timeout")!.worlds.reverse[0];
    expect(w.asha + w.ravi).toBe(TOTAL + AMOUNT);
  });

  it("tells the truth about what UPI does: the right action's stage is in its handling", () => {
    const stage = { fail: "tell", reverse: "reverse", wait: "wait" } as const;
    for (const s of SCENARIOS) {
      expect(s.handling.map((h) => h.phase), s.id).toContain(stage[s.right]);
      expect(s.handling.at(-1)!.done).toBe(true);
    }
  });
});

describe("the retry storm", () => {
  it("is endless at 5 seconds and capped at 3 checks per payment", () => {
    expect(storm("forever").peak).toBeCloseTo(STORM.stuck / STORM.everyS);
    expect(storm("forever").total).toBeGreaterThan(5.3e6);
    expect(storm("forever").total).toBeLessThan(5.4e6);
    expect(storm("limited").total).toBeCloseTo(STORM.stuck * STORM.maxChecks);
    expect(storm("limited").peak).toBeCloseTo(STORM.stuck / STORM.stuckOverS);
  });

  it("sends nothing in the first minute or the last when limited", () => {
    const { buckets } = storm("limited");
    expect(buckets).toHaveLength(30);
    expect(buckets.slice(0, 6).concat(buckets.slice(24)).every((b) => b === 0)).toBe(true);
    expect(buckets.slice(6, 24).every((b) => b > 0)).toBe(true);
  });
});

describe("settlement", () => {
  it("nets to zero across all banks and moves far less than the payments", () => {
    const s = settle(PAID);
    expect(s.rows).toHaveLength(BANKS.length);
    expect(s.rows.reduce((a, r) => a + r.net, 0)).toBe(0);
    expect(s.rows.map((r) => r.net)).toEqual([-23, 13, 4, 6]);
    expect([s.gross, s.moved]).toEqual([322, 23]);
  });
});

describe("the published volume", () => {
  it("gives the averages NPCI and the press report for November 2026", () => {
    const day = average("day");
    expect(day.payments / 1e6).toBeCloseTo(823.8, 1);
    expect(countIndian(day.payments)).toBe("82.4 crore");
    expect(rupeesIndian(day.rupees)).toBe("₹1.04 lakh crore");
    expect(Math.round(LATEST.rupees / LATEST.payments)).toBe(1260);
  });

  it("reads well for every span", () => {
    expect(countIndian(average("second").payments)).toBe("9,500");
    expect(rupeesIndian(average("second").rupees)).toBe("₹1.2 crore");
    expect(countIndian(average("minute").payments)).toBe("5.7 lakh");
    expect(countIndian(average("hour").payments)).toBe("3.4 crore");
    expect(rupeesIndian(average("hour").rupees)).toBe("₹4,323 crore");
  });

  it("grows every year, by 30% in the latest one", () => {
    for (let i = 1; i < GROWTH.length; i++) expect(GROWTH[i].crore).toBeGreaterThan(GROWTH[i - 1].crore);
    expect(GROWTH.at(-1)!.crore / GROWTH.at(-2)!.crore).toBeCloseTo(1.3, 2);
  });

  it("peaks at about 2.5 times the all-day average, with about 10 requests a payment", () => {
    expect(PEAK.paymentsPerS / average("second").payments).toBeCloseTo(2.5, 1);
    expect(PEAK.requestsPerS / PEAK.paymentsPerS).toBe(10);
  });
});
