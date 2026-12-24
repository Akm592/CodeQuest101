import { describe, expect, it } from "vitest";

import { challengeCanvas, CHALLENGE_SEEDS, checkCanvasGoals } from "./canvas/challenge";
import { makeNode, starterCanvas, updateNode, type CanvasDesign } from "./canvas/model";
import { runCanvas } from "./canvas/run";
import { decodeCanvas, encodeCanvas } from "./canvas/share";
import { designCost, fixedCost, sizedAs, sizeOf, SIZES, usageCost, usd } from "./cost";
import { runSimulation } from "./engine/engine";
import type { Design, DesignNode, Scenario } from "./engine/types";
import { CHALLENGES, withPatch } from "./playground/challenges";
import { configCost } from "./playground/evaluate";

const inline = (d: Design, s: Scenario) => Promise.resolve(runSimulation(d, s));
const empty: Design = { nodes: [] };
const server = (workers: number): DesignNode => ({ ...makeNode("appServer", empty), workers }) as DesignNode;
const challenge = (id: string) => CHALLENGES.find((c) => c.id === id)!;
const verdict = async (cd: CanvasDesign, id: string) => checkCanvasGoals((await runCanvas(cd, CHALLENGE_SEEDS, inline)).summary, cd, challenge(id).goals);

describe("prices", () => {
  it("prices the starter design: a load balancer, three small app servers and a small database", () => {
    const cd = starterCanvas();
    const c = designCost(cd.design, cd.roles);
    expect(c.fixed).toBeCloseTo((0.0225 + 3 * 0.0816 + 0.168) * 730, 6);
    expect(usd(c.total)).toBe("$318");
    expect([c.measured, c.perMillion, c.top]).toEqual([false, null, "primary"]);
  });

  it("charges for the smallest size that holds the setting", () => {
    expect([1, 4, 5, 8, 9, 16].map((w) => sizeOf(server(w))!.size.name)).toEqual(["Small", "Small", "Medium", "Medium", "Large", "Large"]);
    expect(sizeOf(server(17))).toMatchObject({ size: { name: "Large" }, count: 2 });
    expect(fixedCost(server(64))).toBeCloseTo(4 * 0.3264 * 730, 6);
  });

  it("never gets cheaper as a block gets bigger", () => {
    for (let w = 2; w <= 64; w++) expect(fixedCost(server(w))).toBeGreaterThanOrEqual(fixedCost(server(w - 1)));
  });

  it("knows a database whatever it is called", () => {
    const db = { ...makeNode("database", empty), label: "Orders" } as DesignNode;
    const app = { ...makeNode("appServer", empty), label: "Database proxy" } as DesignNode;
    expect([sizedAs(db), sizedAs(app), sizedAs(app, { [app.id]: "db" })]).toEqual(["db", "app", "db"]);
  });

  it("adds usage for load balancers and queues only", () => {
    const lb = makeNode("loadBalancer", empty);
    const queue = makeNode("queue", empty);
    expect(usageCost(lb, { rps: 200 })).toBeCloseTo(8 * 0.008 * 730, 6);
    // 100 messages a second for 730 hours: 262.8 million, three requests each.
    expect(usageCost(queue, { rps: 100 })).toBeCloseTo(262.8 * 3 * 0.4, 6);
    expect(usageCost(server(4), { rps: 200 })).toBe(0);
    expect(fixedCost(queue)).toBe(0);
    expect(designCost({ nodes: [queue] }).items[0].monthly).toBeNull();
  });

  it("each size costs about twice the one before, for twice the work", () => {
    for (const list of Object.values(SIZES))
      for (let i = 1; i < list.length; i++) {
        expect(list[i].holds).toBe(2 * list[i - 1].holds);
        expect(list[i].hourly / list[i - 1].hourly).toBeCloseTo(2, 1);
      }
  });

  it("marks no block when two cost the same, and copes with an empty canvas", () => {
    const a = server(4);
    expect(designCost({ nodes: [a, { ...a, id: "appServer2" }] }).top).toBeNull();
    expect(designCost(empty)).toMatchObject({ fixed: 0, total: 0, items: [], top: null, perMillion: null });
    expect([usd(0), usd(0.934), usd(9.999), usd(1234.5)]).toEqual(["$0", "$0.93", "$10", "$1,235"]);
  });

  it("measures usage from a run", async () => {
    const cd = starterCanvas();
    const { summary } = await runCanvas(cd, [1], inline);
    expect(summary.blocks.users.rps).toBeGreaterThan(180);
    expect(summary.blocks.users.rps).toBeLessThan(220);
    const c = designCost(cd.design, cd.roles, summary.blocks);
    expect(c.total).toBeCloseTo(c.fixed + usageCost(cd.design.nodes.find((n) => n.id === "lb")!, summary.blocks.lb), 6);
    expect(c.perMillion).toBeCloseTo(c.total / ((summary.blocks.users.rps * 730 * 3600) / 1e6), 6);
  });

  it("gives a design the same price after a trip through a share link", () => {
    const cd = starterCanvas();
    expect(designCost(decodeCanvas(encodeCanvas(cd))!.design)).toEqual(designCost(cd.design));
  });
});

describe("challenge budgets", () => {
  it("cost the same in both builders", () => {
    for (const ch of CHALLENGES)
      for (const c of [ch.start, ch.solution]) {
        const cd = challengeCanvas(c);
        expect(designCost(cd.design, cd.roles).fixed).toBeCloseTo(configCost(c), 6);
      }
  });

  it("the cost goal alone stops buying huge servers", async () => {
    const start = challengeCanvas(withPatch(challenge("scale-out").start, { app: { servers: 4, workers: 16 } }));
    const v = await verdict(start, "scale-out");
    expect(v.checks.filter((k) => !k.ok).map((k) => k.label)).toEqual(["Monthly cost"]);
  }, 30_000);

  it.each([
    ["scale-out", "two medium servers", { app: { servers: 2, workers: 8 } }],
    ["read-heavy", "two read replicas", { db: { replicas: 2 } }],
    ["slow-db", "two read replicas", { db: { replicas: 2 } }],
    ["spike", "medium servers", { app: { servers: 4, workers: 8 } }],
  ])("%s can still be passed another way: %s", async (id, _what, patch) => {
    const v = await verdict(challengeCanvas(withPatch(challenge(id).start, patch)), id);
    expect(v.checks.filter((k) => !k.ok)).toEqual([]);
  }, 30_000);

  it("a bigger database alone is priced", () => {
    const cd = challengeCanvas(challenge("slow-db").start);
    const more = updateNode(cd.design, "primary", { workers: 64 });
    expect(designCost(more, cd.roles).fixed - designCost(cd.design, cd.roles).fixed).toBeCloseTo((0.674 - 0.168) * 730, 6);
  });
});
