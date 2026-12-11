import { describe, expect, it } from "vitest";

import {
  atScale,
  buildChWalk,
  compareMoves,
  harmonic,
  hash32,
  hottestKeyShare,
  modOwner,
  NODE_POOL,
  place,
  predictedSpread,
  Ring,
  RING_KEYS,
  ringStats,
  tokenName,
  WALK_KEYS,
  WALK_NEW,
} from "./consistentHashing";

/** Scan every spot: the smallest position at or after h, else the smallest overall. */
function bruteOwner(nodes: string[], vnodes: number, h: number) {
  const spots = nodes.flatMap((n) => Array.from({ length: vnodes }, (_, v) => ({ pos: hash32(tokenName(n, v)), n }))).sort((a, b) => a.pos - b.pos);
  return (spots.find((s) => s.pos >= h) ?? spots[0]).n;
}

describe("consistent hashing", () => {
  it("hashes like the Python guide", () => {
    expect(["alice", "A#0", "key:0", ""].map(hash32)).toEqual([3927234078, 2353899868, 4254417365, 2872998923]);
  });

  it("finds the first server clockwise, as a full scan does", () => {
    for (const vnodes of [1, 3, 20]) {
      const nodes = ["A", "B", "C", "D", "E"];
      const ring = new Ring(nodes, vnodes);
      for (let k = 0; k < 300; k++) {
        const h = hash32(`probe:${k}`);
        expect(ring.owner(h)).toBe(bruteOwner(nodes, vnodes, h));
      }
      // Past the last spot wraps to the first.
      expect(ring.owner(2 ** 32 - 1)).toBe(ring.tokens[ring.tokens.length - 1].pos === 2 ** 32 - 1 ? ring.tokens.at(-1)!.node : ring.tokens[0].node);
    }
  });

  it("gives n different servers for copies, starting with the owner", () => {
    const ring = new Ring(NODE_POOL.slice(0, 5), 10);
    for (const key of RING_KEYS) {
      const h = hash32(key);
      const copies = ring.owners(h, 3);
      expect(copies).toHaveLength(3);
      expect(new Set(copies).size).toBe(3);
      expect(copies[0]).toBe(ring.owner(h));
    }
    expect(new Ring(["A", "B"], 10).owners(0, 3)).toHaveLength(2);
  });

  it("splits the whole ring between the servers", () => {
    for (const v of [1, 7, 50]) {
      const shares = Object.values(new Ring(NODE_POOL.slice(0, 6), v).shares());
      expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      shares.forEach((s) => expect(s).toBeGreaterThan(0));
    }
  });

  it("moves keys only to a new server, and only a removed server's keys", () => {
    for (const v of [1, 10]) {
      const four = place(new Ring(NODE_POOL.slice(0, 4), v));
      const five = place(new Ring(NODE_POOL.slice(0, 5), v));
      five.forEach((p, i) => expect([four[i].owner, "E"]).toContain(p.owner));
      const three = place(new Ring(["A", "B", "D"], v));
      three.forEach((p, i) => {
        if (four[i].owner !== "C") expect(p.owner).toBe(four[i].owner);
      });
    }
  });

  it("moves far fewer keys than hash mod N", () => {
    for (const v of [1, 3, 10]) {
      const m = compareMoves(NODE_POOL.slice(0, 4), NODE_POOL.slice(0, 5), v);
      expect(m.ring).toBeLessThan(m.total / 4);
      expect(m.mod).toBeGreaterThan(m.total / 2);
    }
    // mod N: a key stays only when h mod 4 equals h mod 5.
    const stays = RING_KEYS.filter((k) => modOwner(hash32(k), ["A", "B", "C", "D"]) === modOwner(hash32(k), ["A", "B", "C", "D", "E"])).length;
    expect(compareMoves(NODE_POOL.slice(0, 4), NODE_POOL.slice(0, 5), 1).mod).toBe(RING_KEYS.length - stays);
  });

  it("matches the theory the maths section quotes", () => {
    // One spot each: the biggest arc is about H_N times the fair share.
    const one = ringStats(8, 1, 300);
    expect(one.maxOverMean).toBeGreaterThan(harmonic(8) * 0.9);
    expect(one.maxOverMean).toBeLessThan(harmonic(8) * 1.1);
    // Spread of shares: sqrt((N-1)/(NV+1)).
    for (const v of [1, 10, 100]) expect(ringStats(8, v, 200).spread / predictedSpread(8, v)).toBeGreaterThan(0.85);
    for (const v of [1, 10, 100]) expect(ringStats(8, v, 200).spread / predictedSpread(8, v)).toBeLessThan(1.15);
  });

  it("at scale: mod N moves about N/(N+1), the ring about 1/(N+1) with enough virtual nodes", () => {
    for (const n of [4, 8, 16]) {
      const r = atScale(n, 200);
      expect(r.movedMod).toBeCloseTo(n / (n + 1), 1);
      expect(Math.abs(r.movedRing - 1 / (n + 1))).toBeLessThan(0.05);
      expect(r.keyShare.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      expect(r.trafficShare.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    }
    expect(atScale(8, 100).maxOverMean).toBeLessThan(atScale(8, 1).maxOverMean);
  });

  it("puts the hottest key's traffic on one server whatever the virtual nodes", () => {
    expect(hottestKeyShare()).toBeCloseTo(0.102, 3);
    for (const v of [1, 10, 100, 200]) {
      const r = atScale(8, v);
      expect(r.trafficShare[r.hotNode]).toBeGreaterThanOrEqual(hottestKeyShare());
      expect(Math.max(...r.trafficShare)).toBeGreaterThan(1 / 8);
    }
  });

  it("walks through server E joining", () => {
    const steps = buildChWalk();
    const last = steps.at(-1)!;
    expect(steps.map((s) => s.phase).filter((p) => p === "stay" || p === "move")).toHaveLength(WALK_KEYS.length);
    expect([...last.moved].sort()).toEqual(["erin", "trent", "walter"]);
    last.moved.forEach((k) => expect(last.owners[k]).toBe(WALK_NEW));
    expect(last.modMoved).toBe(9);
    expect(last.explanation).toContain("3 of 12");
    expect(new Set(Object.values(steps[0].owners))).toEqual(new Set(["A", "B", "C", "D"]));
  });
});
