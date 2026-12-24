// The blocks for sending files, and circuit breakers: how they behave in the
// simulator, what they cost, and where they are offered.

import { describe, expect, it } from "vitest";

import { designCost, fixedCost } from "../cost";
import { runSimulation } from "../engine/engine";
import { callsFor, type CallSpec, type CdnNode, type DesignNode, type FileStoreNode, type ServiceNode } from "../engine/types";
import { enforceProblem, problemLocks } from "../problems/grade";
import { PROBLEMS } from "../problems/problems";
import { ALL_CHALLENGES } from "./canvasChallenges";
import { canvasLocks, diagnoseCanvas, enforceCanvasLocks, startOf } from "./challenge";
import { connect, connectionProblem, DELIVERY_PRESETS, disconnect, linksOf, machineCount, makeNode, photoStarter, PRESET_GROUPS, PRESETS, removeNode, starterCanvas, toScenario, validateCanvas, withoutDelivery, type CanvasDesign } from "./model";
import { canvasReviewPayload } from "./review";
import { runCanvas, summariseCanvas } from "./run";
import { decodeCanvas, encodeCanvas } from "./share";

type Fault = { node: string; kind: "crash" | "slow"; atMs: number; untilMs: number; factor?: number };
const sim = (nodes: DesignNode[], faults: Fault[] = [], seed = 1) => runSimulation({ nodes }, { durationMs: 30_000, seed, warmupMs: 3000, faults });
const client = (to: string, rps = 50, extra: object = {}): DesignNode => ({ id: "users", kind: "client", rps, keys: { count: 10_000, skew: 1 }, call: { to }, ...extra });
const cdn = (to: string, extra: Partial<CdnNode> = {}): CdnNode => ({ id: "cdn", kind: "cdn", keepMs: 3_600_000, call: { to }, ...extra });
const files = (extra: Partial<FileStoreNode> = {}): FileStoreNode => ({ id: "files", kind: "fileStore", gb: 500, fileKb: 200, ...extra });
const app = (calls: CallSpec[], extra: Partial<ServiceNode> = {}): ServiceNode => ({ id: "app", kind: "service", workers: 8, service: { kind: "exp", meanMs: 20 }, calls, ...extra });
const other = (extra: Partial<ServiceNode> = {}): ServiceNode => ({ id: "other", kind: "service", workers: 16, service: { kind: "exp", meanMs: 30 }, ...extra });
const hits = (r: ReturnType<typeof sim>) => r.nodes.cdn.totals.hits / (r.nodes.cdn.totals.hits + r.nodes.cdn.totals.misses);

describe("CDN and file storage", () => {
  it("answers from the CDN more often the longer it keeps copies, as the sums say", () => {
    // Each photo asked for r times while a copy lasts is there r / (1 + r) of the time.
    const total = Array.from({ length: 10_000 }, (_, i) => 1 / (i + 1)).reduce((a, b) => a + b, 0);
    const expected = (keepMs: number) => Array.from({ length: 10_000 }, (_, i) => 1 / (i + 1) / total).reduce((a, share) => a + (share * (0.05 * share * keepMs)) / (1 + 0.05 * share * keepMs), 0);
    for (const keepMs of [10_000, 3_600_000, 86_400_000]) {
      const seen = [1, 2, 3].reduce((a, seed) => a + hits(sim([client("cdn"), cdn("files", { keepMs }), files()], [], seed)) / 3, 0);
      expect(Math.abs(seen - expected(keepMs)), String(keepMs)).toBeLessThan(0.03);
    }
  });

  it("answers quickly from a copy and more slowly without one, and fails only when the CDN itself is down", () => {
    const near = sim([client("cdn"), cdn("files", { keepMs: 86_400_000 }), files()]);
    const far = sim([client("files"), files()]);
    expect(near.clients.users.latency.mean).toBeLessThan(26);
    expect(far.clients.users.latency.mean).toBeGreaterThan(95);
    const down = sim([client("cdn"), cdn("files"), files()], [{ node: "files", kind: "crash", atMs: 3000, untilMs: 30_000 }]);
    // File storage is down the whole time, and most photos still arrive.
    expect(down.clients.users.ok / down.clients.users.sent).toBeGreaterThan(0.85);
    expect(sim([client("cdn"), cdn("files"), files()], [{ node: "cdn", kind: "crash", atMs: 0, untilMs: 30_000 }]).clients.users.ok).toBe(0);
  });

  it("passes uploads on and keeps its old copies", () => {
    const r = sim([client("cdn", 50, { writeShare: 0.5 }), cdn("files", { keepMs: 86_400_000 }), files()]);
    expect(r.nodes.files.totals.misses).toBeGreaterThan(600); // files stored
    expect(hits(r)).toBeGreaterThan(0.95);
  });

  it("counts each file sent to a user once, where it was sent from", () => {
    const kb = (nodes: DesignNode[]) => Object.fromEntries(Object.values(sim(nodes).nodes).filter((n) => n.sentKb).map((n) => [n.id, n.sentKb! / 200]));
    const near = (got: Record<string, number>, id: string) => {
      expect(Object.keys(got)).toEqual([id]);
      expect(Math.abs(got[id] / 1500 - 1)).toBeLessThan(0.1);
    };
    near(kb([client("files"), files()]), "files");
    near(kb([client("app"), app([{ to: "files" }], { workers: 32 }), files()]), "app");
    near(kb([client("cdn"), cdn("files"), files()]), "cdn");
    near(kb([client("cdn"), cdn("app"), app([{ to: "files" }], { workers: 32 }), files()]), "cdn");
    near(kb([client("app"), app([{ to: "c" }], { workers: 32 }), { id: "c", kind: "cache", capacity: 1000, policy: "lru", hitMs: 1, call: { to: "files" } }, files()]), "app");
    // Nobody sends files here, so nobody pays to send them.
    expect(kb([client("app"), app([{ to: "other" }]), other()])).toEqual({});
  });

  it("prices what is stored, read, stored anew and sent", () => {
    const month = 730 * 3600;
    expect(fixedCost(files())).toBeCloseTo(11.5, 5);
    const nodes = [client("cdn"), cdn("files"), files()];
    const cost = designCost({ nodes }, undefined, { cdn: { rps: 50, sentKb: 50 * 200 }, files: { rps: 5, files: { read: 4, written: 1 } } });
    const of = (id: string) => cost.items.find((i) => i.id === id)!.monthly!;
    expect(of("cdn")).toBeCloseTo(((50 * month * 200) / 1e6) * 0.085 + (50 * month) / 1e6, 4);
    expect(of("files")).toBeCloseTo(11.5 + ((4 * 0.4 + 1 * 5) * month) / 1e6, 4);
    const before = designCost({ nodes });
    expect(before.items.find((i) => i.id === "cdn")).toMatchObject({ monthly: null, perUse: "Pay per use" });
    expect(before.fixed).toBeCloseTo(11.5, 5);
    expect(machineCount({ nodes })).toBe(0);
  });
});

describe("a server that gets requests for pages and for files", () => {
  const shared = app([{ to: "files" }, { to: "other" }]);
  const nodes = [client("app", 10, { files: true }), { ...client("app", 20), id: "pages" } as DesignNode, shared, files(), other()];

  it("makes only the calls each request needs", () => {
    const r = sim(nodes);
    expect(r.nodes.files.totals.arrivals / r.nodes.users.totals.arrivals).toBeCloseTo(1, 1);
    expect(r.nodes.other.totals.arrivals / r.nodes.pages.totals.arrivals).toBeCloseTo(1, 1);
  });

  it("makes all its calls when nobody asks for files, as before", () => {
    const design = { nodes: [client("app"), shared, files(), other()] };
    expect(callsFor(design, shared, "read", false).map((c) => c.to)).toEqual(["files", "other"]);
    expect(callsFor({ nodes }, shared, "read", false).map((c) => c.to)).toEqual(["other"]);
    expect(callsFor({ nodes }, shared, "read", true).map((c) => c.to)).toEqual(["files"]);
  });
});

describe("circuit breaker", () => {
  const slow: Fault[] = [{ node: "other", kind: "slow", atMs: 10_000, untilMs: 20_000, factor: 100 }];
  const run = (call: Partial<CallSpec>, faults = slow) => sim([client("app", 20, { call: { to: "app", timeoutMs: 2000 } }), app([{ to: "other", timeoutMs: 1000, ...call }]), other()], faults);
  const breaker = { failShare: 0.5, waitMs: 2000 };

  it("stops calls soon after they start failing, and lets them through again when the block is back", () => {
    const r = run({ breaker, fallback: true });
    const calls = r.nodes.other.series.arrivals;
    // A lucky trial call can close it for a moment while the block is still slow.
    expect(r.nodes.app.breakers!.other.opened).toBeGreaterThanOrEqual(1);
    expect(r.nodes.app.breakers!.other.opened).toBeLessThanOrEqual(3);
    // About 140 requests in these seven seconds, and few of them call it.
    expect(calls.slice(13, 20).reduce((a, b) => a + b, 0)).toBeLessThan(50);
    expect(calls.slice(24, 29).reduce((a, b) => a + b, 0)).toBeGreaterThan(60);
    expect(r.clients.users.ok / r.clients.users.sent).toBeGreaterThan(0.99);
    expect(r.nodes.app.breakers!.other.stopped).toBeGreaterThan(100);
  });

  it("needs both halves: without it pages wait, and without leaving the part out they fail", () => {
    const share = (r: ReturnType<typeof run>) => r.clients.users.ok / r.clients.users.sent;
    expect(share(run({ fallback: true }))).toBeLessThan(0.8);
    expect(share(run({ breaker }))).toBeLessThan(0.8);
  });

  it("counts answers with a part left out, and leaves a healthy block alone", () => {
    const r = run({ breaker, fallback: true });
    expect(r.clients.users.partial! / r.clients.users.sent).toBeGreaterThan(0.25);
    expect(r.clients.users.partialSeries!.slice(0, 10)).toEqual(new Array(10).fill(0));
    const well = run({ breaker, fallback: true }, []);
    expect(well.clients.users.partial).toBeUndefined();
    expect(well.nodes.app.breakers!.other).toEqual({ opened: 0, stopped: 0 });
  });

  it("only opens past the share it is set to", () => {
    // Crashing on and off: about a third of the calls fail in each stretch.
    const flaky: Fault[] = Array.from({ length: 9 }, (_, i) => ({ node: "other", kind: "crash" as const, atMs: 3000 + i * 3000, untilMs: 3300 + i * 3000 }));
    expect(run({ breaker: { failShare: 0.9, waitMs: 1000 } }, flaky).nodes.app.breakers!.other.opened).toBe(0);
    expect(run({ breaker: { failShare: 0.1, waitMs: 1000 } }, flaky).nodes.app.breakers!.other.opened).toBeGreaterThan(2);
  });
});

describe("on the canvas", () => {
  it("connects a CDN to file storage or servers, and file storage to nothing", () => {
    let cd: CanvasDesign = photoStarter();
    for (const p of ["cdn", "database", "cache"] as const) cd = { ...cd, design: { nodes: [...cd.design.nodes, makeNode(p, cd.design)] } };
    expect(connectionProblem(cd.design, "cdn1", "fileStore1")).toBeNull();
    expect(connectionProblem(cd.design, "cdn1", "appServer1")).toBeNull();
    expect(connectionProblem(cd.design, "cdn1", "cache1")).toMatch(/fetches from file storage/);
    expect(connectionProblem(cd.design, "fileStore1", "database1")).toMatch(/sends nothing on/);
    expect(validateCanvas(cd).map((i) => i.node)).toContain("cdn1");
    const linked = connect(connect(cd.design, "users1", "cdn1"), "cdn1", "fileStore1");
    expect(linksOf(linked).filter((l) => l.source === "cdn1").map((l) => l.target)).toEqual(["fileStore1"]);
    expect(linksOf(disconnect(linked, { source: "cdn1", index: 0 })).some((l) => l.source === "cdn1")).toBe(false);
    expect(linksOf(removeNode({ ...cd, design: linked }, "fileStore1").design).some((l) => l.target === "fileStore1")).toBe(false);
  });

  it("lists every block in exactly one group", () => {
    expect(PRESET_GROUPS.flatMap((g) => g.presets).sort()).toEqual(PRESETS.map((p) => p.preset).sort());
  });

  it("keeps everything through a share link, and clamps what a link asks for", () => {
    const start = photoStarter();
    const nodes = start.design.nodes.map((n): DesignNode => (n.id === "appServer1" && n.kind === "service" ? { ...n, calls: n.calls!.map((c) => (c.to === "appServer2" ? { ...c, fallback: true, breaker: { failShare: 0.3, waitMs: 4000 } } : c)) } : n));
    const cd = { ...start, design: { nodes: [...nodes, cdn("fileStore1", { label: "CDN", keepMs: 10_000 })] }, positions: { ...start.positions, cdn: { x: 0, y: 0 } } };
    expect(decodeCanvas(encodeCanvas(cd))).toEqual(cd);
    const wild = { ...cd, design: { nodes: cd.design.nodes.map((n) => (n.kind === "cdn" ? { ...n, keepMs: 5 } : n.kind === "fileStore" ? { ...n, gb: 1e9, fileKb: -4 } : n.kind === "service" ? { ...n, calls: n.calls!.map((c) => ({ ...c, breaker: { failShare: 9, waitMs: 0 } })) } : n)) as DesignNode[] } };
    const back = decodeCanvas(encodeCanvas(wild))!.design.nodes;
    expect(back.find((n) => n.kind === "cdn")).toMatchObject({ keepMs: 3_600_000 });
    expect(back.find((n) => n.kind === "fileStore")).toMatchObject({ gb: 5000, fileKb: 10 });
    expect(back.find((n) => n.id === "appServer1")).toMatchObject({ calls: [{ breaker: { failShare: 0.9, waitMs: 1000 } }, {}, {}] });
  });

  it("starts from a design that fails, and gets better with each fix", async () => {
    const share = (cd: CanvasDesign) => {
      const s = summariseCanvas(runSimulation(cd.design, toScenario(cd, 1)));
      return { photos: s.clients.users1.ok / s.clients.users1.sent, pages: s.clients.users2.ok / s.clients.users2.sent, notes: diagnoseCanvas(cd, s).join(" ") };
    };
    const start = photoStarter();
    expect(validateCanvas(start)).toEqual([]);
    const a = share(start);
    expect(a.photos).toBeLessThan(0.7);
    expect(a.pages).toBeLessThan(0.7);
    expect(a.notes).toMatch(/passed every file along itself/);
    const withCdn = { ...start, design: connect(connect({ nodes: [...start.design.nodes, makeNode("cdn", start.design)] }, "users1", "cdn1"), "cdn1", "fileStore1") };
    const b = share(withCdn);
    expect(b.photos).toBeGreaterThan(0.99);
    expect(b.pages).toBeLessThan(0.9);
    expect(b.notes).toMatch(/a circuit breaker stops calling/);
    const fixed = { ...withCdn, design: { nodes: withCdn.design.nodes.map((n): DesignNode => (n.id === "appServer1" && n.kind === "service" ? { ...n, calls: n.calls!.map((c) => (c.to === "appServer2" ? { ...c, fallback: true, breaker: { failShare: 0.5, waitMs: 2000 } } : c)) } : n)) } };
    const c = share(fixed);
    expect(c.pages).toBeGreaterThan(0.99);
    expect(c.notes).toMatch(/opened .* and stopped/);

    const { summary } = await runCanvas(fixed, [1], (d, s) => Promise.resolve(runSimulation(d, s)));
    const { blocks } = canvasReviewPayload(fixed, summary, undefined, 0).canvas;
    expect(blocks.find((x) => x.id === "cdn1")).toMatchObject({ kind: "cache", variant: "cdn", keep_s: 3600 });
    expect(blocks.find((x) => x.id === "fileStore1")).toMatchObject({ kind: "service", variant: "fileStore", gb: 500, file_kb: 200 });
    expect(blocks.find((x) => x.id === "users1")).toMatchObject({ asks_files: true });
    expect(blocks.find((x) => x.id === "appServer1")).toMatchObject({ breaker_to: ["appServer2"], optional_to: ["appServer2"] });
  });
});

describe("where they are offered", () => {
  const extras = (d: CanvasDesign): CanvasDesign => ({ ...d, design: { nodes: [...d.design.nodes.map((n): DesignNode => (n.kind === "service" && n.calls ? { ...n, calls: n.calls.map((c) => ({ ...c, fallback: true, breaker: { failShare: 0.5, waitMs: 2000 } })) } : n.kind === "client" ? { ...n, files: true } : n)), makeNode("cdn", d.design), makeNode("fileStore", d.design)] } });

  /** Removing a block leaves an empty list of calls where there was none, which means the same. */
  const same = (d: CanvasDesign) => d.design.nodes.map((n) => (n.kind === "service" && !n.calls?.length ? { ...n, calls: [] } : n));

  it("leaves designs without them untouched, and strips them from challenges and older problems", () => {
    const web = starterCanvas();
    expect(withoutDelivery(web)).toBe(web);
    for (const ch of ALL_CHALLENGES) {
      expect(DELIVERY_PRESETS.every((x) => canvasLocks(ch).noAdd.has(x)), ch.id).toBe(true);
      const clean = enforceCanvasLocks(startOf(ch), ch);
      expect(same(enforceCanvasLocks(extras(clean), ch)), ch.id).toEqual(same(clean));
    }
    for (const p of PROBLEMS) {
      expect(DELIVERY_PRESETS.some((x) => problemLocks(p).noAdd.has(x)), p.id).toBe(!p.files);
      if (!p.files) expect(same(enforceProblem(extras(p.reference()), p)), p.id).toEqual(same(enforceProblem(p.reference(), p)));
    }
  });

  it("holds what a problem about files fixes, and leaves the CDN's setting to the learner", () => {
    const p = PROBLEMS.find((x) => x.files)!;
    const wild = { ...p.reference(), design: { nodes: p.reference().design.nodes.map((n): DesignNode => (n.kind === "fileStore" ? { ...n, gb: 1, fileKb: 1 } : n.kind === "cdn" ? { ...n, keepMs: 10_000 } : n.kind === "client" ? { ...n, files: undefined } : n)) } };
    const held = enforceProblem(wild, p).design.nodes;
    expect(held.find((n) => n.kind === "fileStore")).toMatchObject({ gb: 500, fileKb: 200 });
    expect(held.find((n) => n.kind === "cdn")).toMatchObject({ keepMs: 10_000 });
    expect(held.find((n) => n.id === "photos")).toMatchObject({ files: true });
  });
});
