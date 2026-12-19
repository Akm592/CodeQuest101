// The YouTube page's claims about uploads, streaming, caching and load, checked.

import { describe, expect, it } from "vitest";

import {
  buildVideoWalk,
  CACHE_SHARES,
  CHUNKS,
  encodeLoad,
  GGC_SHARE,
  harmonic,
  hitRate,
  HOPS,
  play,
  SCENARIOS,
  short,
  type Status,
  uploadedIn,
  WALK_VERSIONS,
} from "./youtube";

const ORDER: Status[] = ["draft", "uploading", "processing", "live"];

describe("one video", () => {
  const walk = buildVideoWalk();

  it("takes fourteen hops and ends live, cached and playing in 1080p", () => {
    expect(walk).toHaveLength(HOPS.length);
    expect(walk).toHaveLength(14);
    expect(walk.at(-1)).toMatchObject({ status: "live", files: 1 + WALK_VERSIONS, cached: true, playing: "1080p", done: true });
  });

  it("only moves Priya's status forward", () => {
    for (let i = 1; i < walk.length; i++) expect(ORDER.indexOf(walk[i].status)).toBeGreaterThanOrEqual(ORDER.indexOf(walk[i - 1].status));
  });

  it("stores the original before telling Priya, and publishes only once every version exists", () => {
    for (const s of walk) {
      if (s.status === "processing" || s.status === "live") expect(s.files, `hop ${s.sent}`).toBeGreaterThanOrEqual(1);
      if (s.status === "live") expect(s.files, `hop ${s.sent}`).toBe(1 + WALK_VERSIONS);
    }
  });

  it("plays nothing before the video is live and cached near Kabir", () => {
    for (const s of walk) if (s.playing) expect(s.status === "live" && s.cached, `hop ${s.sent}`).toBe(true);
  });
});

describe("break it yourself", () => {
  it("calls an outcome good only when the video works", () => {
    for (const s of SCENARIOS)
      for (const c of s.choices)
        for (const w of s.worlds[c.id]) {
          const label = `${s.id} / ${c.id} / ${w.name}`;
          if (w.verdict === "good") expect(w.works, label).toBe(true);
          if (!w.works) expect(w.verdict, label).toBe("bad");
        }
  });

  it("has exactly one choice per failure that is right in every case, and it is the marked one", () => {
    for (const s of SCENARIOS) {
      const right = s.choices.filter((c) => s.worlds[c.id].every((w) => w.verdict === "good")).map((c) => c.id);
      expect(right, s.id).toEqual([s.right]);
    }
  });

  it("has an outcome for every choice, and a handling that ends", () => {
    for (const s of SCENARIOS) {
      for (const c of s.choices) expect(s.worlds[c.id]?.length, `${s.id} / ${c.id}`).toBeGreaterThan(0);
      expect(s.handling.at(-1)?.done, s.id).toBe(true);
    }
  });

  it("works out the bytes left after a drop at 80% of 2 GB", () => {
    const drop = SCENARIOS.find((s) => s.id === "upload-drop")!;
    expect(drop.know).toContain("1.6 GB");
    expect(drop.worlds.resume[0].cost).toContain("0.4 GB");
  });
});

describe("adaptive streaming", () => {
  it("never stalls at the lowest quality, on any network", () => {
    for (const n of ["steady", "tunnel", "shaky"] as const) expect(play(n, "lowest").stalled).toBe(0);
  });

  it("stalls far less than always-1080p in a tunnel, and looks far better than always-240p", () => {
    const adaptive = play("tunnel", "adaptive");
    expect(adaptive.stalled * 10).toBeLessThan(play("tunnel", "highest").stalled);
    expect(adaptive.avgLines).toBeGreaterThan(play("tunnel", "lowest").avgLines * 2);
  });

  it("rides out a shaky connection without stalling or flickering between qualities", () => {
    const r = play("shaky", "adaptive");
    expect(r.stalled).toBe(0);
    expect(r.switches).toBeLessThanOrEqual(4);
    expect(play("shaky", "highest").stalled).toBeGreaterThan(60);
  });

  it("reaches 1080p on a steady connection and starts faster than asking for 1080p at once", () => {
    const r = play("steady", "adaptive");
    expect(r.picks.at(-1)).toBe(4);
    expect(r.stalled).toBe(0);
    expect(r.startup).toBeLessThan(play("steady", "highest").startup);
    expect(r.picks).toHaveLength(CHUNKS);
  });
});

describe("the long tail", () => {
  it("approximates the harmonic sum", () => {
    let exact = 0;
    for (let k = 1; k <= 5000; k++) exact += 1 / k;
    expect(harmonic(5000)).toBeCloseTo(exact, 9);
  });

  it("serves more as the cache grows, and the top 1% serves about two-thirds", () => {
    for (let i = 1; i < CACHE_SHARES.length; i++) expect(hitRate(CACHE_SHARES[i])).toBeGreaterThan(hitRate(CACHE_SHARES[i - 1]));
    expect(hitRate(0.01)).toBeGreaterThan(0.65);
    expect(hitRate(0.01)).toBeLessThan(0.7);
    expect(hitRate(1)).toBeCloseTo(1, 9);
  });

  it("lands in Google's published 70–90% range with a cache of 5–20% of videos", () => {
    expect(hitRate(0.05)).toBeGreaterThan(GGC_SHARE[0]);
    expect(hitRate(0.2)).toBeLessThan(GGC_SHARE[1]);
  });
});

describe("figures", () => {
  it("turns 500 hours a minute into about 8.3 hours a second and 720,000 a day", () => {
    expect(short(uploadedIn("second"))).toBe("8.3");
    expect(short(uploadedIn("day"))).toBe("720,000");
  });

  it("counts VP9 as five times the encoding work of H.264", () => {
    expect(encodeLoad(1, ["H.264"])).toEqual({ versions: 1, work: 500 });
    expect(encodeLoad(1, ["VP9"]).work).toBe(2500);
    expect(encodeLoad(8, ["H.264", "VP9"])).toEqual({ versions: 16, work: 24_000 });
  });

  it("formats counts", () => {
    expect(short(4200)).toBe("4,200");
    expect(short(20e6)).toBe("20 million");
    expect(short(200e9)).toBe("200 billion");
  });
});
