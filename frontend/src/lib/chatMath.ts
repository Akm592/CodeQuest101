/**
 * remark-math reads `$...$` and `$$...$$` only. The tutor model sometimes
 * writes `\(...\)` and `\[...\]` instead, so convert those. Fenced and
 * inline code are left untouched (an unclosed fence while streaming too).
 */
export function normalizeMath(text: string): string {
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `\n$$\n${m.trim()}\n$$\n`)
            .replace(/\\\((.+?)\\\)/g, (_, m) => `$${m.trim()}$`),
    )
    .join("");
}

