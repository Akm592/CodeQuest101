import { describe, expect, it } from "vitest";

import bubbleSortFixture from "./fixtures/bubbleSort.json";
import twoSumFixture from "./fixtures/twoSum.json";
import { legacyToScene } from "./legacy";
import { SceneError, toOutcome } from "./outcome";
import { parseScene, parseSuggestions } from "./validate";

const twoSum = () => ({
  title: "Two Sum",
  summary: "Look up each complement before storing the value.",
  structures: [
    { id: "nums", type: "array", label: "nums" },
    { id: "seen", type: "hashmap", label: "seen" },
    { id: "vars", type: "variables", label: "variables" },
  ],
  code: { language: "python", lines: ["seen = {}", "for i, x in enumerate(nums):", "    ..."] },
  steps: [
    {
      title: "Store 2",
      explanation: "9 - 2 = 7 is not stored yet, so remember 2 at index 0.",
      code_line: 2,
      states: [
        { structure: "nums", items: ["2", "7"] },
        { structure: "seen", entries: [{ key: "2", value: "0" }] },
      ],
      highlights: [{ structure: "nums", target: "0", role: "current" }],
      pointers: [{ name: "i", structure: "nums", target: "0" }],
      variables: [{ name: "target", value: "9" }],
    },
  ],
});

describe("parseScene", () => {
  it("accepts a well-formed scene", () => {
    const result = parseScene(twoSum());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.steps[0].pointers?.[0].name).toBe("i");
  });

  it("coerces numbers to strings rather than rejecting them", () => {
    const raw = twoSum();
    (raw.steps[0].states[0] as { items: unknown[] }).items = [2, 7];
    const result = parseScene(raw);
    expect(result.ok && result.value.steps[0].states[0].items).toEqual(["2", "7"]);
  });

  it.each([
    ["no steps", (s: ReturnType<typeof twoSum>) => { s.steps = []; }, /no steps/],
    ["an undrawable type", (s: ReturnType<typeof twoSum>) => { s.structures[0].type = "hologram"; }, /hologram/],
    ["an undeclared structure", (s: ReturnType<typeof twoSum>) => { s.steps[0].states[0].structure = "ghost"; }, /isn't declared/],
    ["a blank explanation", (s: ReturnType<typeof twoSum>) => { s.steps[0].explanation = " "; }, /no explanation/],
    ["a hash map without entries", (s: ReturnType<typeof twoSum>) => {
      s.steps[0].states[1] = { structure: "seen", items: ["2"] } as never;
    }, /no entries/],
  ])("rejects %s with a readable message", (_name, mutate, message) => {
    const raw = twoSum();
    mutate(raw);
    const result = parseScene(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(message);
  });

  it("rejects bars holding text, which used to draw NaN-height bars", () => {
    const result = parseScene({
      title: "Sort",
      structures: [{ id: "a", type: "bars", label: "a" }],
      steps: [{ title: "t", explanation: "e", states: [{ structure: "a", items: ["3", "x"] }] }],
    });
    expect(result.ok).toBe(false);
  });

  it("drops an out-of-range code line and junk highlights instead of failing", () => {
    const raw = twoSum();
    raw.steps[0].code_line = 40;
    raw.steps[0].highlights.push({ structure: "ghost", target: "0", role: "current" });
    const result = parseScene(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.steps[0].code_line).toBeUndefined();
      expect(result.value.steps[0].highlights).toHaveLength(1);
    }
  });
});

describe("parseSuggestions", () => {
  it("accepts links to the site's own pages, and only those", () => {
    expect(
      parseSuggestions([
        { title: "Open the interactive page: P vs NP", kind: "page", path: "/visualize/pVsNp" },
        { title: "Read the article: RSA", kind: "page", path: "/articles/is-rsa-built-on-an-np-hard-problem" },
        { title: "Off-site", kind: "page", path: "https://example.com/" },
        { title: "Protocol-relative", kind: "page", path: "//example.com/x" },
        { title: "No path", kind: "page" },
      ]),
    ).toEqual([
      { title: "Open the interactive page: P vs NP", kind: "page", path: "/visualize/pVsNp" },
      { title: "Read the article: RSA", kind: "page", path: "/articles/is-rsa-built-on-an-np-hard-problem" },
    ]);
  });

  it("accepts the single context button the backend now sends", () => {
    expect(parseSuggestions([{ title: "Visualize this with an example", kind: "context" }])).toEqual([
      { title: "Visualize this with an example", kind: "context" },
    ]);
  });

  it("keeps well-formed trace suggestions, at most three", () => {
    const trace = { problem: "p", input: "i", approach: "a" };
    const raw = [
      { title: "A", kind: "trace", trace },
      { title: "", kind: "trace", trace },
      { title: "B", kind: "trace" },
      { title: "C", kind: "builtin", builtin: { key: "x" } },
      ...["D", "E", "F"].map((title) => ({ title, kind: "trace", trace })),
    ];
    expect(parseSuggestions(raw).map((s) => s.title)).toEqual(["A", "D", "E"]);
  });

  it("returns nothing for junk", () => {
    expect(parseSuggestions(null)).toEqual([]);
    expect(parseSuggestions({ title: "x" })).toEqual([]);
  });
});

describe("legacyToScene", () => {
  it("turns an old sorting payload into bars with compare and swap highlights", () => {
    const scene = legacyToScene({
      visualizationType: "sorting",
      algorithm: "bubble_sort",
      array: [3, 1, 2],
      steps: [
        { array: [3, 1, 2], compare: [0, 1], message: "Compare 3 and 1" },
        { array: [1, 3, 2], swap: [0, 1], message: "Swap them" },
      ],
    });
    expect(scene?.structures[0].type).toBe("bars");
    expect(scene?.title).toBe("bubble sort");
    expect(scene?.steps[1].states[0].items).toEqual(["1", "3", "2"]);
    expect(scene?.steps[1].highlights).toEqual([
      { structure: "data", target: "0", role: "swap" },
      { structure: "data", target: "1", role: "swap" },
    ]);
    expect(parseScene(scene).ok).toBe(true);
  });

  it("carries the previous array forward when a step omits it", () => {
    const scene = legacyToScene({
      visualizationType: "array",
      array: ["a", "b"],
      steps: [{ message: "start", pointers: { left: 0, right: 1 } }],
    });
    expect(scene?.steps[0].states[0].items).toEqual(["a", "b"]);
    expect(scene?.steps[0].pointers).toEqual([
      { name: "left", structure: "data", target: "0" },
      { name: "right", structure: "data", target: "1" },
    ]);
  });

  it("orders a linked list by following next pointers", () => {
    const scene = legacyToScene({
      visualizationType: "linked_list",
      nodes: [
        { id: "b", value: 2, next: "c" },
        { id: "a", value: 1, next: "b" },
        { id: "c", value: 3, next: null },
      ],
      steps: [{ message: "at b", highlightedNodes: ["b"] }],
    });
    expect(scene?.steps[0].states[0].items).toEqual(["1", "2", "3"]);
    expect(scene?.steps[0].highlights?.[0].target).toBe("1");
  });

  it("converts an object hash map", () => {
    const scene = legacyToScene({
      visualizationType: "hashmap",
      hashmap: {},
      steps: [{ hashmap: { a: 1 }, message: "insert a" }],
    });
    expect(scene?.steps[0].states[0].entries).toEqual([{ key: "a", value: "1" }]);
  });

  it("leaves graphs and trees to the old renderer", () => {
    expect(legacyToScene({ visualizationType: "graph", nodes: [], edges: [], steps: [{}] })).toBeNull();
    expect(legacyToScene({ visualizationType: "tree", nodes: [], steps: [{}] })).toBeNull();
    expect(legacyToScene(null)).toBeNull();
  });
});

describe("fixture scenes", () => {
  // The same files are validated by the backend's Pydantic model, which keeps
  // the two sides of the wire format honest with each other.
  it.each([
    ["two sum", twoSumFixture],
    ["bubble sort", bubbleSortFixture],
  ])("%s parses", (_name, fixture) => {
    const result = parseScene(fixture);
    expect(result.ok, result.ok ? "" : result.error).toBe(true);
  });
});

describe("toOutcome", () => {
  it("passes a decline through as a normal result, not an error", () => {
    expect(toOutcome({ feasible: false, reason: "A proof, not a process." })).toEqual({
      feasible: false,
      reason: "A proof, not a process.",
    });
  });

  it("gives a decline without a reason a sensible one", () => {
    const outcome = toOutcome({ feasible: false });
    expect(outcome.feasible === false && outcome.reason.length).toBeGreaterThan(10);
  });

  it("validates a feasible scene", () => {
    const outcome = toOutcome({ feasible: true, scene: twoSumFixture });
    expect(outcome.feasible && outcome.scene.steps.length).toBe(7);
  });

  it("accepts the first version's response, which had no `feasible`", () => {
    expect(toOutcome({ scene: twoSumFixture }).feasible).toBe(true);
  });

  it("throws a readable error for a malformed scene", () => {
    expect(() => toOutcome({ feasible: true, scene: { title: "x" } })).toThrow(SceneError);
  });

  it("carries a complete follow-up and drops a broken one without failing the scene", () => {
    const followUp = { problem: "attention", input: "2 tokens", approach: "softmax of q.k" };
    const kept = toOutcome({ feasible: true, scene: twoSumFixture, follow_up: followUp });
    expect(kept.feasible && kept.followUp).toEqual(followUp);
    for (const broken of [{ ...followUp, input: " " }, { problem: 1 }, "trace it", null]) {
      const outcome = toOutcome({ feasible: true, scene: twoSumFixture, follow_up: broken });
      expect(outcome.feasible && "followUp" in outcome).toBe(false);
    }
  });
});

describe("graph, tree and board scenes", () => {
  it.each(["dijkstra", "bstInsert", "nQueens4"])("the %s fixture parses without losing anything", async (name) => {
    const raw = (await import(`./fixtures/${name}.json`)).default;
    const parsed = parseScene(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.steps).toHaveLength(raw.steps.length);
    expect(JSON.parse(JSON.stringify(parsed.value.steps[0].states))).toEqual(raw.steps[0].states);
  });

  it("drops edges to missing nodes, duplicate nodes and missing parents", () => {
    const parsed = parseScene({
      title: "g",
      structures: [{ id: "g", type: "graph", label: "g", directed: true, layout: "nonsense" }, { id: "t", type: "tree", label: "t" }],
      steps: [
        {
          explanation: "x",
          states: [
            { structure: "g", nodes: [{ id: "A" }, { id: "A" }, { id: 2, x: 1, y: 2 }], edges: [{ source: "A", target: 2, weight: 3 }, { source: "A", target: "Z" }] },
            { structure: "t", nodes: [{ id: "r" }, { id: "c", parent: "nope" }] },
          ],
        },
      ],
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.structures[0]).toEqual({ id: "g", type: "graph", label: "g", directed: true });
    const [g, t] = parsed.value.steps[0].states;
    expect(g.nodes).toEqual([{ id: "A" }, { id: "2", x: 1, y: 2 }]);
    expect(g.edges).toEqual([{ source: "A", target: "2", weight: "3" }]);
    expect(t.nodes).toEqual([{ id: "r" }, { id: "c" }]);
  });

  it("rejects a graph with no nodes", () => {
    const parsed = parseScene({
      title: "g",
      structures: [{ id: "g", type: "graph", label: "g" }],
      steps: [{ explanation: "x", states: [{ structure: "g", items: ["A"] }] }],
    });
    expect(parsed).toEqual({ ok: false, error: 'Step 1: the graph "g" has no nodes.' });
  });
});
