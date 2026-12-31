// Designs that once passed a challenge by dodging its problem. Each is drawn
// the way a learner would draw it, and must be refused before it runs.

import { describe, expect, it } from "vitest";

import type { DesignNode, LoadBalancerNode } from "../engine/types";
import { CHALLENGES, lessonFor, withPatch } from "../playground/challenges";
import { ALL_CHALLENGES, type AnyChallenge } from "./canvasChallenges";
import { canvasLesson, challengeCanvas, enforceCanvasLocks, makeChallengeNode, missingForChallenge, solutionOf, startOf } from "./challenge";
import { connect, connectionProblem, removeNode, type CanvasDesign, type Preset } from "./model";

const isApp = (cd: CanvasDesign, n: DesignNode) => cd.roles?.[n.id] === "app";
const edit = (cd: CanvasDesign, f: (n: DesignNode) => DesignNode): CanvasDesign => ({ ...cd, design: { nodes: cd.design.nodes.map(f) } });
const wire = (cd: CanvasDesign, from: string, to: string): CanvasDesign => {
  expect(connectionProblem(cd.design, from, to)).toBeNull();
  return { ...cd, design: connect(cd.design, from, to) };
};
const place = (cd: CanvasDesign, ch: AnyChallenge, preset: Preset) => {
  const { node, role } = makeChallengeNode(preset, cd, ch);
  return { id: node.id, cd: { ...cd, design: { nodes: [...cd.design.nodes, node] }, roles: { ...cd.roles, ...(role ? { [node.id]: role } : {}) } } };
};
const usersTo = (cd: CanvasDesign, to: string) => edit(cd, (n) => (n.kind === "client" ? { ...n, call: { ...n.call, to } } : n));
const sendTo = (cd: CanvasDesign, lb: string, to: string[]) => edit(cd, (n) => (n.id === lb && n.kind === "loadBalancer" ? { ...n, to } : n));
const said = (cd: CanvasDesign, ch: AnyChallenge) => missingForChallenge(enforceCanvasLocks(cd, ch), ch).join(" ");
const byId = (id: string) => ALL_CHALLENGES.find((c) => c.id === id)!;
const NO_APP = "never pass through an app server";

describe("designs that skip the app servers", () => {
  for (const ch of ALL_CHALLENGES) {
    it(`${ch.id}: refuses users connected straight to the database`, () => {
      const start = startOf(ch);
      const keep = new Set(Object.keys(start.faults));
      const gone = start.design.nodes.filter((n) => (isApp(start, n) || n.kind === "loadBalancer") && !keep.has(n.id));
      expect(said(usersTo(gone.reduce((cd, n) => removeNode(cd, n.id), start), "primary"), ch)).toContain(NO_APP);
    });

    it(`${ch.id}: refuses a load balancer that sends some requests past the app servers`, () => {
      expect(said(wire(startOf(ch), "lb", "primary"), ch)).toContain(NO_APP);
    });

    it(`${ch.id}: refuses a cache in place of the app servers`, () => {
      const { id, cd } = place(startOf(ch), ch, "cache");
      expect(said(sendTo(wire(cd, id, "primary"), "lb", [id]), ch)).toContain(NO_APP);
    });
  }

  it("refuses a second load balancer leading to the database, as first found", () => {
    const ch = byId("scale-out");
    const { id, cd } = place(startOf(ch), ch, "loadBalancer");
    expect(said(wire(wire(cd, "lb", id), id, "primary"), ch)).toBe(`Some requests ${NO_APP}, which is where your code runs. Send them to one first.`);
  });

  it("refuses a database that does an app server's job", () => {
    const ch = byId("read-heavy");
    const { id, cd } = place(startOf(ch), ch, "database");
    expect(said(wire(wire(cd, "lb", id), id, "primary"), ch)).toContain("is a database: it answers requests, but can't call other blocks");
  });
});

describe("designs that dodge the failure", () => {
  const crash = byId("crash");
  const lbOf = (cd: CanvasDesign) => cd.design.nodes.find((n): n is LoadBalancerNode => n.id === "lb")!;

  it("crash: refuses unplugging the server that will crash", () => {
    const start = startOf(crash);
    const cd = sendTo(start, "lb", lbOf(start).to.filter((t) => t !== "app1"));
    expect(said(cd, crash)).toBe("App server 1 crashes in this challenge, so it must stay in use. Connect Load balancer to it.");
  });

  it("crash: refuses hiding it behind a second balancer, where it gets a sliver of the traffic", () => {
    const { id, cd } = place(startOf(crash), crash, "loadBalancer");
    const inner = sendTo(cd, id, ["app1", "app2", "app3", "app4", "app5"]);
    expect(said(sendTo(inner, "lb", ["app2", "app3", "app4", "app5", id]), crash)).toContain("App server 1 crashes in this challenge");
  });

  it("crash: refuses users who go straight to another server", () => {
    expect(said(usersTo(startOf(crash), "app2"), crash)).toContain("Send requests to it.");
  });

  // The second balancer can't send back to App server 1: that would be a loop.
  it("crash: allows a second layer of app servers behind the first", () => {
    const { id, cd } = place(startOf(crash), crash, "loadBalancer");
    const added = place(sendTo(cd, id, []), crash, "appServer");
    const layered = edit(wire(wire(added.cd, added.id, "primary"), id, added.id), (n) => (n.kind === "service" && lbOf(cd).to.includes(n.id) ? { ...n, calls: [{ to: id }] } : n));
    expect(connectionProblem(layered.design, id, "app1")).not.toBeNull();
    expect(said(layered, crash)).toBe("");
  });

  it("crash: still refuses a front balancer that shares a second layer with App server 1", () => {
    const { id, cd } = place(startOf(crash), crash, "loadBalancer");
    const start = lbOf(cd).to;
    const inner = sendTo(cd, id, start.filter((t) => t !== "app1"));
    const both = edit(sendTo(inner, "lb", ["app1", id]), (n) => (n.id === "app1" && n.kind === "service" ? { ...n, calls: [{ to: id }] } : n));
    expect(said(both, crash)).toContain("Connect Load balancer 2 to it");
  });

  it("slow-db: refuses moving everything to a second database", () => {
    const ch = byId("slow-db");
    const { id, cd } = place(startOf(ch), ch, "database");
    const moved = edit(cd, (n) => (n.kind === "service" && isApp(cd, n) ? { ...n, calls: [{ to: id }] } : n));
    expect(said(moved, ch)).toContain("Primary database slows down in this challenge, so it must stay in use");
  });

  it("slow-db: still allows read replicas", () => {
    const ch = CHALLENGES.find((c) => c.id === "slow-db")!;
    expect(said(challengeCanvas(withPatch(ch.start, { db: { replicas: 2 } })), ch)).toBe("");
  });
});

describe("the message after passing", () => {
  const ch = CHALLENGES.find((c) => c.id === "scale-out")!;

  it("praises adding servers only when some were added", () => {
    expect(canvasLesson(challengeCanvas(ch.solution), ch)).toBe(ch.lesson);
    expect(canvasLesson(challengeCanvas(withPatch(ch.start, { app: { workers: 16 } })), ch)).toBe(ch.scaledUp);
    expect(lessonFor(ch, 1)).toBe(ch.scaledUp);
    expect(lessonFor(ch, 3)).toBe(ch.lesson);
  });

  it("doesn't count a server nobody uses", () => {
    const { cd } = place(challengeCanvas(withPatch(ch.start, { app: { workers: 16 } })), ch, "appServer");
    expect(canvasLesson(cd, ch)).toBe(ch.scaledUp);
  });

  it("leaves the other challenges' lessons alone", () => {
    for (const c of ALL_CHALLENGES) if (c.id !== "scale-out") expect(canvasLesson(solutionOf(c), c)).toBe(c.lesson);
  });
});
