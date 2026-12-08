"""The app's layout check (frontend/src/lib/scene/check.ts), callable from the eval.

The browser measures each traced scene with the same layout code its
renderers use and sends what a learner would notice (a drawing shrunk until
unreadable, text spilling out of its box) back for repair. To measure what
the app does, the eval runs that same TypeScript: bundled once with the
frontend's esbuild, then run with node for each scene.

If node or the frontend's node_modules aren't there, check() returns None and
the eval carries on without it.
"""

import json
import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, Optional

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
ENTRY = FRONTEND / "src" / "lib" / "scene" / "checkCli.ts"
BUNDLE = Path(__file__).resolve().parent / ".cache" / "layout_check.mjs"


def _bundle() -> Optional[Path]:
    esbuild = FRONTEND / "node_modules" / ".bin" / "esbuild"
    if not shutil.which("node") or not esbuild.exists():
        return None
    sources = list((FRONTEND / "src" / "lib" / "scene").glob("*.ts"))
    if BUNDLE.exists() and all(BUNDLE.stat().st_mtime >= s.stat().st_mtime for s in sources):
        return BUNDLE
    BUNDLE.parent.mkdir(parents=True, exist_ok=True)
    done = subprocess.run(
        [str(esbuild), str(ENTRY), "--bundle", "--platform=node", "--format=esm",
         f"--outfile={BUNDLE}", "--log-level=error"],
        capture_output=True, text=True, timeout=60,
    )
    return BUNDLE if done.returncode == 0 else None


def check(scene: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """{"problems": [{message, fix}], "note": repair text or None}, or None if the check can't run."""
    bundle = _bundle()
    if bundle is None:
        return None
    done = subprocess.run(["node", str(bundle)], input=json.dumps(scene), capture_output=True, text=True, timeout=30)
    if done.returncode != 0:
        return None
    return json.loads(done.stdout)
