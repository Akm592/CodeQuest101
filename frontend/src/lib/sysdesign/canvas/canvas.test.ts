import { describe, expect, it } from "vitest";

import { runSimulation } from "../engine/engine";
import { validateDesign } from "../engine/types";
import { push, redo, startHistory, undo } from "./history";
import {
  autoLayout,
  openSpot,
  connect,
  connectionProblem,
  disconnect,
  emptyCanvas,
  linksOf,
  machineCount,
  makeNode,
  removeNode,
  starterCanvas,
  toScenario,
  unreachable,
  updateCall,
  validateCanvas,
  type CanvasDesign,
} from "./model";
import { runCanvas } from "./run";
import { decodeCanvas, encodeCanvas } from "./share";

/** Users → load balancer → two app servers → database, built the way the canvas builds it. */
function built(): CanvasDesign {
  let d = { nodes: [] as CanvasDesign["design"]["nodes"] };
  for (const p of ["users", "loadBalancer", "appServer", "appServer", "database"] as const) d = { nodes: [...d.nodes, makeNode(p, d)] };
  d = connect(d, "users1", "loadBalancer1");
  d = connect(d, "loadBalancer1", "appServer1");
  d = connect(d, "loadBalancer1", "appServer2");
  d = connect(d, "appServer1", "database1");
  d = connect(d, "appServer2", "database1");
  return { design: d, positions: autoLayout(d), faults: {} };
}

describe("canvas model", () => {
  it("gives new blocks unique ids and labels", () => {
    const cd = built();
    const ids = cd.design.nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(cd.design.nodes.map((n) => n.label)).toEqual(["Users", "Load balancer", "App server", "App server 2", "Database"]);
  });

  it("turns connections into links and back", () => {
    const cd = built();
    expect(linksOf(cd.design).map((l) => `${l.source}>${l.target}`)).toEqual([
      "users1>loadBalancer1",
      "loadBalancer1>appServer1",
      "loadBalancer1>appServer2",
      "appServer1>database1",
      "appServer2>database1",
    ]);
    const lb2 = linksOf(cd.design).find((l) => l.target === "appServer2" && l.source === "loadBalancer1")!;
    expect(linksOf(disconnect(cd.design, lb2)).some((l) => l.target === "appServer2" && l.source === "loadBalancer1")).toBe(false);
  });

  it("refuses connections that can't work", () => {
    const { design } = built();
    expect(connectionProblem(design, "database1", "users1")).toMatch(/nothing sends requests to them/);
    expect(connectionProblem(design, "appServer1", "appServer1")).toMatch(/itself/);
    expect(connectionProblem(design, "database1", "loadBalancer1")).toMatch(/loop/);
    expect(connectionProblem(design, "loadBalancer1", "appServer1")).toMatch(/already connected/);
    expect(connect(design, "database1", "users1")).toBe(design);
  });

  it("replaces a single-target block's connection instead of adding a second", () => {
    const { design } = built();
    const d = connect(design, "users1", "appServer1");
    const users = d.nodes.find((n) => n.id === "users1");
    expect(users?.kind === "client" && users.call.to).toBe("appServer1");
  });

  it("removes a block and every connection into it", () => {
    const cd = removeNode({ ...built(), faults: { appServer1: "crash" } }, "appServer1");
    expect(cd.design.nodes.some((n) => n.id === "appServer1")).toBe(false);
    expect(linksOf(cd.design).some((l) => l.target === "appServer1")).toBe(false);
    expect(cd.positions.appServer1).toBeUndefined();
    expect(cd.faults.appServer1).toBeUndefined();
  });

  it("explains what's missing before a run", () => {
    expect(validateCanvas(emptyCanvas()).map((i) => i.message)).toEqual(["Add Users: without them, no requests are sent."]);
    const d = { nodes: [makeNode("users", { nodes: [] })] };
    expect(validateCanvas({ design: d, positions: {}, faults: {} })[0]).toMatchObject({ node: "users1", message: expect.stringMatching(/needs a connection/) });
    expect(validateCanvas(built())).toEqual([]);
  });

  it("finds blocks no request can reach", () => {
    const cd = built();
    const d = { nodes: [...cd.design.nodes, makeNode("cache", cd.design)] };
    expect(unreachable(d)).toEqual(["cache1"]);
  });

  it("counts machines the way v1 does: users and load balancers are free", () => {
    expect(machineCount(built().design)).toBe(3);
  });

  it("lays out left to right by hops from the users", () => {
    const p = built().positions;
    expect(p.users1.x).toBeLessThan(p.loadBalancer1.x);
    expect(p.loadBalancer1.x).toBeLessThan(p.appServer1.x);
    expect(p.appServer1.x).toBe(p.appServer2.x);
    expect(p.appServer1.y).not.toBe(p.appServer2.y);
    expect(p.appServer1.x).toBeLessThan(p.database1.x);
  });

  it("puts a new block in the nearest free place, or to the right of the block it follows", () => {
    const overlaps = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 208 && Math.abs(a.y - b.y) < 84;
    expect(openSpot({}, { x: 103, y: 47 })).toEqual({ x: 100, y: 40 });
    const positions: Record<string, { x: number; y: number }> = {};
    for (let i = 0; i < 150; i++) {
      const p = openSpot(positions, { x: 300, y: 200 }, i % 2 === 0);
      for (const q of Object.values(positions)) expect(overlaps(p, q)).toBe(false);
      if (i % 2 === 0) expect(p.x).toBeGreaterThanOrEqual(300);
      positions[`b${i}`] = p;
    }
  });

  it("starts from v1's default design, which is valid", () => {
    const cd = starterCanvas();
    expect(validateCanvas(cd)).toEqual([]);
    expect(Object.keys(cd.positions).sort()).toEqual(cd.design.nodes.map((n) => n.id).sort());
  });

  it("starts from a design that works: nothing fails and no server is near its limit", async () => {
    const r = await runCanvas(starterCanvas(), [1, 2, 3], (d, sc) => Promise.resolve(runSimulation(d, sc)));
    expect(r.summary.errorRate).toBe(0);
    for (const b of Object.values(r.summary.blocks)) expect(b.util ?? 0).toBeLessThan(0.7);
  });

  it("keeps call settings when editing a link", () => {
    const { design } = built();
    const link = linksOf(design).find((l) => l.source === "appServer1")!;
    const d = updateCall(design, link, { timeoutMs: 500, on: "read" });
    expect(linksOf(d).find((l) => l.source === "appServer1")?.spec).toEqual({ to: "database1", timeoutMs: 500, on: "read" });
  });
});

describe("canvas runs", () => {
  it("runs a built design and reports every block", async () => {
    const cd = built();
    expect(validateDesign(cd.design, toScenario(cd, 1))).toEqual([]);
    const r = await runCanvas(cd, [1], async (d, s) => runSimulation(d, s));
    expect(r.summary.sent).toBeGreaterThan(0);
    expect(r.summary.errorRate).toBeLessThan(0.05);
    expect(Object.keys(r.summary.blocks).sort()).toEqual(cd.design.nodes.map((n) => n.id).sort());
    expect(r.summary.blocks.appServer1.util).toBeGreaterThan(0);
    expect(r.summary.blocks.loadBalancer1.util).toBeNull();
  });

  it("turns a block's fault into a scenario fault", () => {
    const cd = { ...built(), faults: { appServer1: "crash" as const, ghost: "slow" as const } };
    expect(toScenario(cd, 1).faults?.map((f) => `${f.node}:${f.kind}`)).toEqual(["appServer1:crash"]);
  });
});

describe("canvas share links", () => {
  it("keep calls made at once, waiting-line limits and retry budgets, clamped", () => {
    const cd = {
      design: {
        nodes: [
          { id: "u", kind: "client" as const, rps: 100, call: { to: "a", timeoutMs: 1000, retry: { max: 2, baseMs: 50, capMs: 1000, jitter: true, budget: 0.1 } } },
          { id: "a", kind: "service" as const, workers: 4, service: { kind: "exp" as const, meanMs: 10 }, calls: [{ to: "b" }, { to: "c" }], parallel: true, queueCap: 5000 },
          { id: "b", kind: "service" as const, workers: 4, service: { kind: "exp" as const, meanMs: 10 }, calls: [] },
          { id: "c", kind: "service" as const, workers: 4, service: { kind: "exp" as const, meanMs: 10 }, calls: [] },
        ],
      },
      positions: {},
      faults: {},
    };
    const back = decodeCanvas(encodeCanvas(cd))!;
    expect(back.design.nodes[0]).toMatchObject({ call: { retry: { max: 2, budget: 0.1 } } });
    expect(back.design.nodes[1]).toMatchObject({ parallel: true, queueCap: 1000 });
    expect(back.design.nodes[2]).not.toHaveProperty("parallel");
    expect(back.design.nodes[2]).not.toHaveProperty("queueCap");
  });

  it("round-trips a design", () => {
    const cd = { ...built(), faults: { database1: "slow" as const } };
    expect(decodeCanvas(encodeCanvas(cd))).toEqual({ ...cd, positions: Object.fromEntries(Object.entries(cd.positions).map(([k, p]) => [k, { x: Math.round(p.x), y: Math.round(p.y) }])) });
  });

  it("clamps numbers and drops junk from untrusted links", () => {
    const evil = btoa(JSON.stringify({ v: 1, d: { nodes: [{ id: "u", kind: "client", rps: 1e9, call: { to: "x" } }, { id: "bad id!", kind: "service" }, { id: "s", kind: "rocket" }] }, f: { u: "explode" } }));
    const cd = decodeCanvas(evil.replace(/=+$/, ""))!;
    expect(cd.design.nodes).toHaveLength(1);
    const u = cd.design.nodes[0];
    expect(u.kind === "client" && u.rps).toBe(5000);
    expect(cd.faults).toEqual({});
    expect(decodeCanvas("not base64 at all%%")).toBeNull();
  });
});

describe("history", () => {
  it("undoes, redoes, and merges drags into one step", () => {
    let h = startHistory(1);
    h = push(h, 2);
    h = push(h, 3);
    h = push(h, 4, true);
    expect(h.present).toBe(4);
    h = undo(h);
    expect(h.present).toBe(2);
    h = redo(h);
    expect(h.present).toBe(4);
    h = push(undo(h), 9);
    expect(h.future).toEqual([]);
  });
});

describe("starter design", () => {
  it("folds a read call and a write call to the same block into one", async () => {
    const { mergeReadWrite } = await import("./model");
    const d = mergeReadWrite({
      nodes: [
        { id: "a", kind: "service", workers: 1, service: { kind: "exp", meanMs: 1 }, calls: [{ to: "db", on: "read" }, { to: "db", on: "write" }, { to: "c", on: "read" }] },
        { id: "db", kind: "service", workers: 1, service: { kind: "exp", meanMs: 1 } },
        { id: "c", kind: "service", workers: 1, service: { kind: "exp", meanMs: 1 } },
      ],
    });
    const a = d.nodes[0];
    expect(a.kind === "service" && a.calls).toEqual([{ to: "db" }, { to: "c", on: "read" }]);
    expect(linksOf(starterCanvas().design).filter((l) => l.source === "app1")).toHaveLength(1);
  });
});
