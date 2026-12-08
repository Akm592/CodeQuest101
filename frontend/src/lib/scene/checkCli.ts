// The layout check as a command, for the backend's eval (backend/evals/layout_check.py):
// a scene's JSON on stdin, {"problems": [...], "note": string | null} on stdout.
// Bundled with esbuild on demand; the app itself imports check.ts directly.

import { readFileSync } from "node:fs";

import { checkScene, repairNote } from "./check";
import { parseScene } from "./validate";

const parsed = parseScene(JSON.parse(readFileSync(0, "utf8")));
if (!parsed.ok) {
  process.stdout.write(JSON.stringify({ problems: [], note: null, invalid: parsed.error }));
} else {
  const problems = checkScene(parsed.value);
  process.stdout.write(JSON.stringify({ problems, note: repairNote(problems) }));
}
