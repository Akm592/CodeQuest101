"""Run a trace program the way the browser does, in a separate Python process.

The browser runs programs in Pyodide inside a Web Worker (frontend/src/lib/
scene/trace). The eval runs them here instead: same viz.py, same checks, in a
child process with a time limit, so a program that loops forever or misbehaves
can't take the eval down with it. This is for the eval only: the server never
runs model-written code.
"""

import json
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict

VIZ_DIR = Path(__file__).resolve().parents[2] / "frontend" / "src" / "lib" / "scene" / "trace"
TIME_LIMIT_S = 10  # the browser's limit too (see runner.ts)

_CHILD = """
import sys
sys.path.insert(0, sys.argv[1])
import viz
sys.stdout.write(viz.run(sys.stdin.read()))
"""


def run_program(source: str) -> Dict[str, Any]:
    """{"ok": true, "scene": {...}} or {"ok": false, "error": "..."}, as in the browser."""
    try:
        done = subprocess.run(
            [sys.executable, "-I", "-c", _CHILD, str(VIZ_DIR)],
            input=source,
            capture_output=True,
            text=True,
            timeout=TIME_LIMIT_S,
        )
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": f"the program ran for more than {TIME_LIMIT_S} seconds (an endless loop?)"}
    if done.returncode != 0 or not done.stdout:
        return {"ok": False, "error": (done.stderr.strip().splitlines() or ["the program crashed"])[-1]}
    return json.loads(done.stdout)
