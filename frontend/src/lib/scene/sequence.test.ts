import { describe, expect, it } from "vitest";

import { NOTE_PX } from "./concepts";
import { MAX_ACTORS, messageIndex, sequenceLayout } from "./sequence";
import { parseScene } from "./validate";
import type { GraphEdge, GraphNode, StructureState } from "./types";

const state = (nodes: GraphNode[], edges: GraphEdge[] = []): StructureState => ({ structure: "tcp", nodes, edges });
const actors = [{ id: "client", value: "CLOSED" }, { id: "server", value: "LISTEN" }];
const syn = { source: "client", target: "server", weight: "SYN seq=100" };
const synAck = { source: "server", target: "client", weight: "SYN-ACK seq=300 ack=101" };

describe("sequence layout", () => {
  const steps = [state(actors, [syn]), state(actors, [syn, synAck]), state([...actors, { id: "db" }], [syn, synAck, { source: "server", target: "server", weight: "open the connection" }])];

  it("keeps every actor in its column and every message in its row across steps", () => {
    const l = sequenceLayout(steps);
    expect(l.actors).toEqual(["client", "server", "db"]);
    expect(l.x.get("client")!).toBeLessThan(l.x.get("server")!);
    expect(l.x.get("server")!).toBeLessThan(l.x.get("db")!);
    expect(l.rowY(1)).toBeGreaterThan(l.rowY(0));
    expect(l.rowY(0)).toBeGreaterThan(l.boxTop + l.boxH);
    expect(l.lifelineEnd).toBeGreaterThan(l.rowY(2));
    expect(l.height).toBeGreaterThan(l.lifelineEnd);
  });

  it("spaces lifelines so every message label fits between them", () => {
    const l = sequenceLayout(steps);
    expect(l.x.get("server")! - l.x.get("client")!).toBeGreaterThanOrEqual(synAck.weight.length * NOTE_PX + 20);
    // The self-message's label fits to the right of the server's loop, before the next lifeline.
    expect(l.x.get("db")! - l.x.get("server")!).toBeGreaterThan("open the connection".length * NOTE_PX + 28);
    // Every box is inside the drawing.
    for (const a of l.actors) {
      expect(l.x.get(a)! - l.boxW.get(a)! / 2).toBeGreaterThanOrEqual(0);
      expect(l.x.get(a)! + l.boxW.get(a)! / 2).toBeLessThanOrEqual(l.width);
    }
  });

  it("caps the actors, and reads message targets", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `a${i}` }));
    expect(sequenceLayout([state(many)]).actors).toHaveLength(MAX_ACTORS);
    expect(messageIndex("#3")).toBe(3);
    expect(messageIndex("client")).toBeNull();
  });

  it("passes validation as a scene", () => {
    const parsed = parseScene({
      title: "TCP",
      summary: "s",
      structures: [{ id: "tcp", type: "sequence", label: "handshake" }],
      steps: [{ title: "SYN", explanation: "e", states: [{ structure: "tcp", nodes: actors, edges: [syn, { source: "client", target: "nobody" }] }] }],
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.steps[0].states[0].edges).toEqual([syn]);
  });
});
