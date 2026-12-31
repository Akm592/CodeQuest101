import { describe, expect, it } from "vitest";

import { ABILITIES, type Ability, assess } from "./lethalTrifecta";

const risk = (...on: Ability[]) => assess(new Set(on)).risk;

describe("lethal trifecta", () => {
  it("is high risk only when all three abilities are on", () => {
    expect(risk(...ABILITIES.map((a) => a.id))).toBe("high");
    for (const off of ABILITIES) expect(risk(...ABILITIES.filter((a) => a !== off).map((a) => a.id))).not.toBe("high");
  });

  it("needs a stranger's text before anyone can inject anything", () => {
    expect(risk("private", "send")).toBe("low");
    expect(risk()).toBe("low");
  });

  it("keeps some risk when untrusted text meets one other ability", () => {
    expect(risk("untrusted", "send")).toBe("medium");
    expect(risk("untrusted", "private")).toBe("medium");
    expect(risk("untrusted")).toBe("low");
  });

  it("matches the article's repeated-attempts figure", () => {
    expect(Math.round((1 - 0.995 ** 100) * 100)).toBe(39);
  });
});
