// Designs that were once Accepted without solving the problem: no app servers,
// a database doing their job, or a spare server that took the crash instead.

import { describe, expect, it } from "vitest";

import type { CanvasDesign } from "../canvas/model";
import { runSimulation } from "../engine/engine";
import type { CallSpec, Design, DesignNode, Scenario } from "../engine/types";
import { enforceProblem, gradeDesign, runScenario, scenarioFor, structureProblems } from "./grade";
import { layered, lbOf, PROBLEMS, problemById } from "./problems";
import type { Problem } from "./types";

const run = (d: Design, s: Scenario) => Promise.resolve(runSimulation(d, s));
const pages = (p: Problem) => p.requests.filter((r) => !r.files);

/** The official answer without its app servers and the balancers in front of them: every page goes to `route`. */
function noApps(p: Problem, route: (id: string) => string, calls?: Record<string, CallSpec[]>): CanvasDesign {
  const ref = p.reference();
  const app = (n: DesignNode) => ref.roles?.[n.id] === "app";
  const apps = new Set(ref.design.nodes.filter(app).map((n) => n.id));
  const nodes = ref.design.nodes
    .filter((n) => !app(n) && !(n.kind === "loadBalancer" && n.to.every((t) => apps.has(t))))
    .map((n): DesignNode => {
      if (n.kind === "client" && !n.files) return { ...n, call: { ...n.call, to: route(n.id) } };
      return n.kind === "service" && calls?.[n.id] ? { ...n, calls: calls[n.id] } : n;
    });
  return { ...ref, design: { nodes } };
}

const STRAIGHT: Record<string, Record<string, string>> = {
  "url-shortener": { redirects: "cache1", newLinks: "db1" },
  "login-sessions": { pages: "cache1", logins: "db1" },
  "search-autocomplete": { suggest: "cache1" },
  "flash-sale-orders": { checks: "db1", orders: "orderq" },
  "live-score": { comments: "db1" },
  "driver-locations": { northLoc: "northDb", northNear: "northDb", southLoc: "southDb", southNear: "southDb" },
};

const DATABASE_CALLS: Record<string, CallSpec[]> = {
  "signup-emails": [{ to: "mail" }],
  "webhook-delivery": [{ to: "stockQ" }, { to: "accountsQ" }, { to: "deliveryQ" }],
  notifications: [{ to: "sms", on: "read" }, { to: "later", on: "write" }],
};

describe("design problems without app servers", () => {
  for (const [id, route] of Object.entries(STRAIGHT)) {
    const p = problemById(id)!;
    it(`${id}: says every request type skips the app servers`, () => {
      const says = structureProblems(enforceProblem(noApps(p, (r) => route[r]), p), p);
      for (const r of pages(p)) expect(says).toContain(`Some ${r.label.toLowerCase()} never pass through an app server, which is where your code runs. Send them to one first.`);
    });
  }

  for (const [id, calls] of Object.entries(DATABASE_CALLS)) {
    const p = problemById(id)!;
    it(`${id}: refuses a database that calls everything itself`, () => {
      const says = structureProblems(enforceProblem(noApps(p, () => "db1", { db1: calls }), p), p).join(" ");
      expect(says).toContain("Database is a database: it answers requests, but can't call other blocks.");
      expect(says).toContain("never pass through an app server");
    });
  }

  it("is not Accepted, however well it runs", async () => {
    const p = problemById("url-shortener")!;
    const r = await gradeDesign(noApps(p, (id) => STRAIGHT[p.id][id]), p, "submit", run);
    expect(r.scenarios.every((s) => s.passed)).toBe(true);
    expect(r.accepted).toBe(false);
  }, 60_000);

  it("still lets files go straight to a CDN", () => {
    for (const p of PROBLEMS.filter((x) => x.files)) expect(structureProblems(p.reference(), p)).toEqual([]);
  });
});

describe("a failure hits a server that is really used", () => {
  // Suggestions are only read, so a line for writes carries nothing.
  it("skips a spare server behind a line no request takes", () => {
    const p = problemById("search-autocomplete")!;
    const ref = p.reference();
    const app1 = ref.design.nodes.find((n) => n.id === "app1")!;
    const nodes = ref.design.nodes.map((n): DesignNode => (n.id === "app1" && n.kind === "service" ? { ...n, calls: [...n.calls!, { to: "decoy", on: "write" }] } : n));
    const cd: CanvasDesign = { ...ref, design: { nodes: [...nodes, { ...app1, id: "decoy", label: "App server 0", calls: [{ to: "db1" }] } as DesignNode] }, roles: { ...ref.roles, decoy: "app" } };
    const slow = p.scenarios.find((s) => s.id === "slowapp")!;
    expect(scenarioFor(cd, p, slow, 1).scenario.faults?.map((f) => f.node)).toEqual(["app1"]);
  });

  // Least busy with one retry fails the crash. Giving server 1 a sixteenth of the traffic once made it pass.
  it("can't be dodged by nesting load balancers so that server 1 gets a sliver", async () => {
    const p = problemById("url-shortener")!;
    const cd = layered(p, { apps: 4, cache: true, dbs: 1, policy: "leastOutstanding", retries: 1 });
    const inner = lbOf("lb2", "Load balancer 2", ["app1", "app2", "app3", "app4"]);
    const nodes = cd.design.nodes.map((n): DesignNode => (n.id === "lb" && n.kind === "loadBalancer" ? { ...n, to: ["app2", "app3", "app4", "lb2"] } : n));
    const nested: CanvasDesign = { ...cd, design: { nodes: [...nodes, inner] } };
    const crash = p.scenarios.find((s) => s.id === "crash")!;
    expect(scenarioFor(nested, p, crash, 1).scenario.faults?.map((f) => f.node)).toEqual(["app2"]);
    expect((await runScenario(nested, p, crash, run)).passed).toBe(false);
  }, 60_000);
});
