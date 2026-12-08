// Tracing a scene: request, run, repair, give up. The programs run on the real
// viz.py with the system's python3, the same file the browser loads into
// Pyodide, so these check that what Python records is a scene this app draws.

import { spawnSync } from "node:child_process";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../api", () => ({ api: { post: vi.fn() } }));

import { shouldFallBack } from "../fetchScene";
import { parseResult, PythonUnavailable, type RunResult } from "./runner";
import { MAX_REPAIRS, TraceFailed, traceScene, type TraceDeps, type TraceProgram, type TraceStage } from "./traceScene";

const HERE = dirname(fileURLToPath(import.meta.url));
const CHILD = "import sys\nsys.path.insert(0, sys.argv[1])\nimport viz\nsys.stdout.write(viz.run(sys.stdin.read()))";

function runPython(source: string): Promise<RunResult> {
  const done = spawnSync("python3", ["-I", "-c", CHILD, HERE], { input: source, encoding: "utf8", timeout: 10_000 });
  if (done.status !== 0) throw new Error(done.stderr);
  return Promise.resolve(parseResult(done.stdout));
}

const GOOD = `import viz
nums = viz.array("nums", [2, 7, 11, 15])
seen = viz.hashmap("seen", {})
for i, x in enumerate(nums):
    viz.step(f"Look at {x}", f"We need {9 - x}.", line=2, hl=[(nums, i, "current")], pointers={"i": (nums, i)})
    if 9 - x in seen:
        viz.step("Found", f"{9 - x} is at index {seen[9 - x]}.", line=3, hl=[(nums, i, "found")])
        break
    seen[x] = i
`;

// An off-by-one the model might make: the loop runs one index too far.
const BROKEN = `import viz
nums = viz.array("nums", [2, 7])
for i in range(len(nums) + 1):
    viz.step("Look", "Next element.", hl=[(nums, i, "current")])
`;

// Runs fine, but its recursion tree is far wider than the panel: 16 leaves with long labels.
const WIDE = `import viz
t = viz.tree("calls")
t.add("r", "solve(all)")
for i in range(4):
    t.add(f"a{i}", f"solve(part {i})", parent="r")
    for j in range(4):
        t.add(f"b{i}{j}", f"leaf({i}, {j})", parent=f"a{i}")
viz.step("All calls", "Every call the recursion makes.", hl=[("calls", "r", "current")])
viz.step("Root", "The first call.", hl=[("calls", "r", "found")])
viz.step("Leaves", "The base cases.", hl=[("calls", "b00", "found")])
`;

function program(source: string): TraceProgram {
  return {
    title: "Two Sum",
    summary: "One pass with a map of what we have seen.",
    code: { language: "python", lines: ["seen = {}", "for i, x in enumerate(nums):", "    if 9 - x in seen:"] },
    program: source,
  };
}

function deps(replies: unknown[], run = runPython) {
  const posts: { path: string; body: Record<string, unknown> }[] = [];
  const fake: TraceDeps = {
    post: (path, body) => {
      posts.push({ path, body: body as Record<string, unknown> });
      return Promise.resolve(replies.shift());
    },
    run,
    preload: vi.fn(),
  };
  return { fake, posts };
}

describe("traceScene", () => {
  it("runs the program and shows what it recorded, with the solution the model wrote", async () => {
    const { fake, posts } = deps([{ feasible: true, trace: program(GOOD) }]);
    const stages: TraceStage[] = [];

    const outcome = await traceScene("Question: two sum", undefined, (s) => stages.push(s), fake);

    expect(outcome.feasible).toBe(true);
    if (!outcome.feasible) return;
    expect(outcome.scene.title).toBe("Two Sum");
    expect(outcome.scene.code?.lines[1]).toContain("enumerate");
    expect(outcome.scene.steps.map((s) => s.title)).toEqual(["Look at 2", "Look at 7", "Found"]);
    // The map holds 2 -> 0 by the time 7 is looked at: recorded, not typed.
    expect(outcome.scene.steps[1].states.find((s) => s.structure === "seen")?.entries).toEqual([{ key: "2", value: "0" }]);
    expect(posts.map((p) => p.path)).toEqual(["/chat/visualize/program"]);
    expect(fake.preload).toHaveBeenCalled();
    expect(stages).toEqual(["writing", "running"]);
  });

  it("sends a failing program back with its error, then runs the fix", async () => {
    const { fake, posts } = deps([
      { feasible: true, trace: program(BROKEN) },
      { feasible: true, trace: program(GOOD) },
    ]);
    const stages: TraceStage[] = [];

    const outcome = await traceScene("ctx", undefined, (s) => stages.push(s), fake);

    expect(outcome.feasible).toBe(true);
    expect(posts[1].path).toBe("/chat/visualize/repair");
    expect(posts[1].body.error).toMatch(/index 2 is out of range for 'nums' \(length 2\).*line 4/);
    expect((posts[1].body.trace as TraceProgram).program).toBe(BROKEN);
    expect(stages).toEqual(["writing", "running", "fixing", "running"]);
  });

  it("passes a decline through without running anything", async () => {
    const run = vi.fn();
    const { fake } = deps([{ feasible: false, reason: "This is a proof, not a process." }], run);
    expect(await traceScene("ctx", undefined, undefined, fake)).toEqual({
      feasible: false,
      reason: "This is a proof, not a process.",
    });
    expect(run).not.toHaveBeenCalled();
  });

  it(`gives up after ${MAX_REPAIRS} repairs`, async () => {
    const replies = Array.from({ length: MAX_REPAIRS + 1 }, () => ({ feasible: true, trace: program(BROKEN) }));
    const { fake, posts } = deps(replies);
    await expect(traceScene("ctx", undefined, undefined, fake)).rejects.toBeInstanceOf(TraceFailed);
    expect(posts.filter((p) => p.path.endsWith("/repair"))).toHaveLength(MAX_REPAIRS);
  });

  it("treats a recording this app can't draw as a failure to repair", async () => {
    const { fake, posts } = deps(
      [
        { feasible: true, trace: program(GOOD) },
        { feasible: true, trace: program(GOOD) },
      ],
      vi.fn<(s: string) => Promise<RunResult>>()
        .mockResolvedValueOnce({ ok: true, scene: { structures: [], steps: [] } })
        .mockImplementation(runPython),
    );
    const outcome = await traceScene("ctx", undefined, undefined, fake);
    expect(outcome.feasible).toBe(true);
    expect(posts[1].body.error).toMatch(/recorded scene is invalid/);
  });

  it("sends a picture with layout problems back for repair, and shows the fix", async () => {
    const { fake, posts } = deps([
      { feasible: true, trace: program(WIDE) },
      { feasible: true, trace: program(GOOD) },
    ]);
    const stages: TraceStage[] = [];
    const outcome = await traceScene("ctx", undefined, (s) => stages.push(s), fake);
    expect(outcome.feasible && outcome.scene.title).toBe("Two Sum");
    expect(outcome.feasible && outcome.scene.structures[0].type).toBe("array");
    expect(posts[1].path).toBe("/chat/visualize/repair");
    expect(posts[1].body.error).toMatch(/picture has problems a learner would see[\s\S]*tree 'calls' is \d+px wide/);
    expect(stages).toEqual(["writing", "running", "fixing", "running"]);
  });

  it("keeps the best picture when the repairs don't help", async () => {
    const replies = [{ feasible: true, trace: program(WIDE) }, { feasible: true, trace: program(BROKEN) }, { feasible: true, trace: program(BROKEN) }];
    const { fake, posts } = deps(replies);
    const outcome = await traceScene("ctx", undefined, undefined, fake);
    // Cramped beats nothing: the wide tree is shown, not an error.
    expect(outcome.feasible && outcome.scene.structures[0].type).toBe("tree");
    expect(posts.filter((p) => p.path.endsWith("/repair"))).toHaveLength(MAX_REPAIRS);
  });

  it("keeps the best picture when a repair request fails", async () => {
    let calls = 0;
    const fake: TraceDeps = {
      post: () => (calls++ === 0 ? Promise.resolve({ feasible: true, trace: program(WIDE) }) : Promise.reject(new Error("quota"))),
      run: runPython,
      preload: vi.fn(),
    };
    const outcome = await traceScene("ctx", undefined, undefined, fake);
    expect(outcome.feasible && outcome.scene.structures[0].type).toBe("tree");
  });

  it("keeps the first reply's follow-up through repairs", async () => {
    const followUp = { problem: "two sum", input: "[2, 7], target 9", approach: "map of complements" };
    const { fake } = deps([
      { feasible: true, trace: program(BROKEN), follow_up: followUp },
      { feasible: true, trace: program(GOOD) },
    ]);
    const outcome = await traceScene("ctx", undefined, undefined, fake);
    expect(outcome.feasible && outcome.followUp).toEqual(followUp);
  });

  it("passes the specific trace request on", async () => {
    const { fake, posts } = deps([{ feasible: false, reason: "x" }]);
    const trace = { problem: "Two Sum", input: "[2,7]", approach: "map" };
    await traceScene("ctx", trace, undefined, fake);
    expect(posts[0].body).toEqual({ context: "ctx", trace });
  });

  it("refuses an incomplete reply instead of running it", async () => {
    const { fake } = deps([{ feasible: true, trace: { title: "x" } }]);
    await expect(traceScene("ctx", undefined, undefined, fake)).rejects.toBeInstanceOf(TraceFailed);
  });
});

describe("falling back to a directly written scene", () => {
  it("happens when tracing can't work here", () => {
    expect(shouldFallBack(new TraceFailed("x"))).toBe(true);
    expect(shouldFallBack(new PythonUnavailable("offline"))).toBe(true);
    expect(shouldFallBack({ response: { status: 404 } })).toBe(true);
    expect(shouldFallBack({ response: { status: 502, data: { detail: "Couldn't build a valid visualization (x)." } } })).toBe(true);
  });

  it("doesn't happen when the direct way would fail the same way", () => {
    expect(shouldFallBack({ response: { status: 429 } })).toBe(false);
    expect(
      shouldFallBack({ response: { status: 502, data: { detail: "The visualization service has reached its usage limit for now." } } }),
    ).toBe(false);
    expect(shouldFallBack({ code: "ECONNABORTED" })).toBe(false);
  });
});

describe("parseResult", () => {
  it("reads viz.run's JSON and rejects anything else", () => {
    expect(parseResult('{"ok": true, "scene": {"steps": []}}')).toEqual({ ok: true, scene: { steps: [] } });
    expect(parseResult('{"ok": false, "error": "boom"}')).toEqual({ ok: false, error: "boom" });
    expect(parseResult("not json").ok).toBe(false);
    expect(parseResult("{}").ok).toBe(false);
  });
});
