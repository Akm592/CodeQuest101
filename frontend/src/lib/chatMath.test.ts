import { describe, expect, it } from "vitest";
import { normalizeMath } from "./chatMath";

describe("normalizeMath", () => {
  it("converts \\( \\) to inline math", () => {
    expect(normalizeMath("time is \\(O(n^2)\\) here")).toBe("time is $O(n^2)$ here");
  });
  it("converts \\[ \\] to display math", () => {
    expect(normalizeMath("a\n\\[ x = 1 \\]\nb")).toBe("a\n\n$$\nx = 1\n$$\n\nb");
  });
  it("leaves dollar math alone", () => {
    expect(normalizeMath("$N$ and $$x$$")).toBe("$N$ and $$x$$");
  });
  it("does not touch code", () => {
    const md = "`\\(a\\)`\n```py\nprint('\\(b\\)')\n```";
    expect(normalizeMath(md)).toBe(md);
  });
  it("does not touch an unclosed fence while streaming", () => {
    const md = "```py\ns = '\\(x\\)'";
    expect(normalizeMath(md)).toBe(md);
  });
});
