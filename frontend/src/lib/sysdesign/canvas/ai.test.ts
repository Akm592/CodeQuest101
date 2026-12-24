// The AI blocks: how LLM APIs, backups, answer caches and searches behave in
// the simulator, what they cost, and where they are offered.

import { describe, expect, it } from "vitest";

import { designCost, llmCallCost } from "../cost";
import { runSimulation } from "../engine/engine";
import { llmRate, validateDesign, type DesignNode, type LlmNode, type ServiceNode, type VectorDbNode } from "../engine/types";
import { enforceProblem, problemLocks } from "../problems/grade";
import { PROBLEMS } from "../problems/problems";
import { ALL_CHALLENGES } from "./canvasChallenges";
import { bottleneckOf, canvasLocks, checkCanvasGoals, diagnoseCanvas, enforceCanvasLocks, startOf } from "./challenge";
import { AI_PRESETS, chatbotStarter, connect, connectionProblem, linksOf, machineCount, makeNode, removeNode, starterCanvas, validateCanvas, withoutAi, type CanvasDesign } from "./model";
import { canvasReviewPayload } from "./review";
import { runCanvas } from "./run";
import { decodeCanvas, encodeCanvas } from "./share";

const inline = (d: Parameters<typeof runSimulation>[0], s: Parameters<typeof runSimulation>[1]) => Promise.resolve(runSimulation(d, s));
const scenario = { durationMs: 30_000, seed: 1, warmupMs: 3000 };
const client = (rps: number, to: string): DesignNode => ({ id: "users", kind: "client", rps, call: { to } });
const app = (extra: Partial<ServiceNode> = {}): ServiceNode => ({ id: "app", kind: "service", workers: 4, service: { kind: "exp", meanMs: 20 }, calls: [{ to: "llm" }], ...extra });
const llm = (extra: Partial<LlmNode> = {}): LlmNode => ({ id: "llm", kind: "llm", model: "large", requestsPerMin: 4000, outputPerMin: 2_000_000, promptTokens: 600, answerTokens: 300, call: { to: "" }, ...extra });
const docs = (extra: Partial<VectorDbNode> = {}): VectorDbNode => ({ id: "docs", kind: "vectorDb", gb: 2, passages: 3, ...extra });
const cache = (to: string): DesignNode => ({ id: "cache", kind: "cache", capacity: 100, policy: "lru", hitMs: 1, call: { to } });
const sim = (nodes: DesignNode[], faults: { node: string; kind: "crash" | "slow"; atMs: number; untilMs: number; factor?: number }[] = []) => runSimulation({ nodes }, { ...scenario, faults });

describe("LLM API in the simulator", () => {
  it("answers no more than its limit, by tokens or by requests, whichever is lower", () => {
    expect(llmRate(llm({ outputPerMin: 200_000 }))).toBeCloseTo(11.11, 2);
    expect(llmRate(llm({ requestsPerMin: 300 }))).toBe(5);
    const r = sim([client(40, "llm"), llm({ outputPerMin: 200_000 })]);
    expect(r.nodes.llm.llm!.served / 30).toBeCloseTo(11.11, 0);
    expect(r.nodes.llm.llm!.served + r.nodes.llm.llm!.refused).toBe(r.nodes.llm.totals.arrivals);
    expect(r.clients.users.failed.rejected).toBeGreaterThan(600);
  });

  it("doesn't hold a server's worker while it waits, but does hold a function's copy", () => {
    const chat = sim([client(10, "app"), app(), llm()]);
    expect(chat.clients.users.ok).toBe(chat.clients.users.sent);
    expect(chat.nodes.app.utilisation).toBeLessThan(0.1);
    const fn = sim([client(10, "app"), app({ workers: 1000, serverless: { coldMs: 100 } }), llm()]);
    expect(fn.nodes.app.series.busy[20]).toBeGreaterThan(35);
  });

  it("is asked once for each step of an agent, one after another", () => {
    const r = sim([client(3, "app"), app({ llmCalls: 3 }), llm()]);
    expect(r.nodes.llm.llm!.served).toBe(3 * r.nodes.users.totals.arrivals);
    expect(r.clients.users.latency.mean).toBeGreaterThan(3 * 5000);
    expect(r.clients.users.latency.mean).toBeLessThan(3 * 6000);
  });

  it("hands what it refuses to its backup, and everything while it is down", () => {
    const nodes = [client(20, "llm"), llm({ outputPerMin: 200_000, call: { to: "small" } }), llm({ id: "small", model: "small" })];
    const r = sim(nodes);
    expect(r.clients.users.ok).toBe(r.clients.users.sent);
    expect(r.nodes.small.totals.arrivals).toBe(r.nodes.llm.llm!.refused);
    const out = sim(nodes, [{ node: "llm", kind: "crash", atMs: 10_000, untilMs: 20_000 }]);
    expect(out.clients.users.ok).toBe(out.clients.users.sent);
    expect(out.nodes.llm.llm!.whileDown).toBeGreaterThan(150);
    expect(out.nodes.llm.llm!.series.served.slice(10, 20)).toEqual(new Array(10).fill(0));
  });

  it("isn't asked repeat questions behind a cache, about 3 in 10, until that cache crashes", () => {
    const nodes = [client(50, "cache"), cache("llm"), llm()];
    const hits = (r: ReturnType<typeof sim>) => r.nodes.cache.totals.hits / (r.nodes.cache.totals.hits + r.nodes.cache.totals.misses);
    expect(hits(sim(nodes))).toBeCloseTo(0.3, 1);
    expect(sim(nodes, [{ node: "cache", kind: "crash", atMs: 10_000, untilMs: 20_000 }]).nodes.cache.series.hits.slice(11).every((h) => h === 0)).toBe(true);
  });

  it("gets the passages a search found in every prompt, whichever line was drawn first", () => {
    for (const calls of [[{ to: "docs" }, { to: "llm" }], [{ to: "llm" }, { to: "docs" }]])
      for (const parallel of [false, true]) {
        const r = sim([client(3, "app"), app({ calls, parallel, llmCalls: 2 }), docs(), llm()]);
        expect(r.nodes.llm.llm!.inputTokens).toBe(r.nodes.llm.llm!.served * (600 + 3 * 300));
        expect(r.nodes.docs.totals.arrivals).toBe(r.nodes.users.totals.arrivals);
      }
    // With no search, only the prompt itself.
    const bare = sim([client(3, "app"), app(), llm()]).nodes.llm.llm!;
    expect(bare.inputTokens).toBe(bare.served * 600);
  });
});

describe("what AI blocks cost", () => {
  it("charges for tokens and searches, and nothing before a run", async () => {
    expect(llmCallCost(llm(), 1500)).toBeCloseTo(0.006, 10);
    expect(llmCallCost(llm({ model: "small" }), 1500)).toBeCloseTo(0.0003, 10);
    const d: CanvasDesign = { design: { nodes: [client(3, "app"), app({ calls: [{ to: "docs" }, { to: "llm" }] }), docs(), llm()] }, positions: {}, faults: {} };
    const before = designCost(d.design);
    expect(before.items.filter((i) => i.monthly === null).map((i) => [i.id, i.perUse]).sort()).toEqual([["docs", "Pay per search"], ["llm", "Pay per token"]]);
    const { summary } = await runCanvas(d, [1], inline);
    const after = designCost(d.design, undefined, summary.blocks);
    const month = 730 * 3600;
    const of = (id: string) => after.items.find((i) => i.id === id)!.monthly!;
    expect(of("llm")).toBeCloseTo((summary.blocks.llm.llm!.served / 30) * month * 0.006, 4);
    expect(of("docs")).toBeCloseTo(((summary.blocks.docs.rps * month) / 1e6) * 32 + 0.66, 4);
    expect(after.top).toBe("llm");
    expect(machineCount(d.design)).toBe(1);
  });
});

describe("AI blocks on the canvas", () => {
  const withBoth = (): CanvasDesign => {
    let d = starterCanvas();
    for (const p of [...AI_PRESETS, "llm" as const]) d = { ...d, design: { nodes: [...d.design.nodes, makeNode(p, d.design)] } };
    return d;
  };

  it("lets an LLM send only to another LLM, and a vector database to nothing", () => {
    const { design } = withBoth();
    expect(connectionProblem(design, "llm1", "primary")).toMatch(/only send on to another LLM API/);
    expect(connectionProblem(design, "vectorDb1", "llm1")).toMatch(/only answers searches/);
    const linked = connect(design, "llm1", "llm2");
    expect(linksOf(linked).filter((l) => l.source === "llm1").map((l) => l.target)).toEqual(["llm2"]);
    expect(connectionProblem(linked, "llm2", "llm1")).toMatch(/loop/);
    expect(linksOf(removeNode({ design: linked, positions: {}, faults: {} }, "llm2").design).some((l) => l.source === "llm1")).toBe(false);
    expect(design.nodes.filter((n) => n.kind === "llm").map((n) => n.kind === "llm" && n.model)).toEqual(["large", "small"]);
    // An LLM with no backup is a finished block.
    expect(validateDesign(design)).toEqual([]);
  });

  it("carries every setting in a link, and holds a tampered one to its limits", () => {
    const d = chatbotStarter();
    expect(decodeCanvas(encodeCanvas(d))!.design).toEqual(d.design);
    const wild = { ...d, design: { nodes: d.design.nodes.map((n) => (n.kind === "llm" ? { ...n, model: "huge", outputPerMin: 1e12, answerTokens: 0 } : n.kind === "vectorDb" ? { ...n, gb: -1, passages: 99 } : n.kind === "service" ? { ...n, llmCalls: 1e6 } : n)) } } as unknown as CanvasDesign;
    const nodes = decodeCanvas(encodeCanvas(wild))!.design.nodes;
    expect(nodes.find((n) => n.kind === "llm")).toMatchObject({ model: "large", outputPerMin: 2_000_000, answerTokens: 50 });
    expect(nodes.find((n) => n.kind === "vectorDb")).toMatchObject({ gb: 1, passages: 10 });
    expect(nodes.find((n) => n.kind === "service")).toMatchObject({ llmCalls: 10 });
  });

  it("starts the chatbot with the LLM as the bottleneck, says why, and tells the tutor", async () => {
    const d = chatbotStarter();
    expect(validateCanvas(d)).toEqual([]);
    const { summary } = await runCanvas(d, [1], inline);
    expect(summary.errorRate).toBeGreaterThan(0.2);
    expect(bottleneckOf(d, summary)).toBe("llm1");
    expect(diagnoseCanvas(d, summary).join(" ")).toMatch(/LLM API refused calls: .* at its limit\. 200,000 output tokens a minute is only about 11\.1 calls a second.*More app servers won't help/);
    const p = canvasReviewPayload(d, summary, undefined, 0);
    // A backend that doesn't know these blocks must still accept them.
    expect(p.canvas.blocks.find((b) => b.id === "llm1")).toMatchObject({ kind: "service", variant: "llm", workers: 1, ms: 5500, model: "large" });
    expect(p.canvas.blocks.find((b) => b.id === "vectorDb1")).toMatchObject({ kind: "service", variant: "vectorDb", passages: 3 });
    expect(p.canvas.blocks.find((b) => b.id === "appServer1")).toMatchObject({ llm_calls: 3 });
    expect(checkCanvasGoals(summary, d, { answered: [{ share: 0.99 }] }).passed).toBe(false);
  });

  it("are left out of every challenge, and every problem that isn't about AI, whatever a link says", () => {
    const isAi = (n: DesignNode) => n.kind === "llm" || n.kind === "vectorDb" || (n.kind === "service" && n.llmCalls !== undefined);
    const add = (d: CanvasDesign): CanvasDesign => ({ ...d, design: { nodes: [...d.design.nodes.map((n) => (n.kind === "service" ? { ...n, llmCalls: 9 } : n)), makeNode("llm", d.design), makeNode("vectorDb", d.design)] } });
    for (const ch of ALL_CHALLENGES) {
      expect(AI_PRESETS.every((p) => canvasLocks(ch).noAdd.has(p)), ch.id).toBe(true);
      expect(enforceCanvasLocks(add(startOf(ch)), ch).design.nodes.some(isAi), ch.id).toBe(false);
    }
    for (const p of PROBLEMS) {
      expect(AI_PRESETS.some((x) => problemLocks(p).noAdd.has(x)), p.id).toBe(!p.ai);
      expect(enforceProblem(add(starterCanvas()), p).design.nodes.some(isAi), p.id).toBe(!!p.ai);
    }
    const plain = starterCanvas();
    expect(withoutAi(plain)).toBe(plain);
  });

  it("holds the plan a problem sets, but not the choice of model", () => {
    const p = PROBLEMS.find((x) => x.ai)!;
    const wild = { ...p.reference(), design: { nodes: p.reference().design.nodes.map((n): DesignNode => (n.kind === "llm" ? { ...n, model: "small", outputPerMin: 2_000_000, answerTokens: 50 } : n.kind === "service" ? { ...n, llmCalls: 1 } : n.kind === "vectorDb" ? { ...n, passages: 1 } : n)) } };
    const nodes = enforceProblem(wild, p).design.nodes;
    expect(nodes.find((n) => n.id === "llm1")).toMatchObject({ model: "small", outputPerMin: 200_000, answerTokens: 300 });
    expect(nodes.find((n) => n.id === "app1")).toMatchObject({ llmCalls: 3 });
    expect(nodes.find((n) => n.id === "docs")).toMatchObject({ passages: 3 });
  });
});
