"""Measure the chat's visualization engine on a fixed set of questions.

For each question in viz_questions.json this does what the app does: the
tutor answers (with the real prompt and markers), and if the answer earns the
"Visualize this" button (or the question expects a scene) the scene is built
from the question and answer. It records what came out and scores it:

* scene questions: a valid scene was built, and it uses a structure the
  question calls for (``wants``: a bfs question wants a ``graph``);
* concept questions: the same, for diagrams and charts (expected to fail until
  the engine can draw them);
* decline questions: no button, or the scene request declined.

Needs GEMINI_API_KEY (backend/.env is read). Calls the real API, roughly two
calls per question. Run from backend/:

    python -m evals.viz_eval                 # all questions
    python -m evals.viz_eval bfs-graph tsp-brute   # some, by id
    python -m evals.viz_eval --category graph
    python -m evals.viz_eval --trace         # scenes from traced programs

--trace builds scenes the way the app now does first: the model writes a
program, it is run (here in a child process, see run_program.py), a failing
program is sent back for repair up to twice, and the recorded steps are
checked with the backend's Scene model and then with the app's layout check
(layout_check.py), whose problems are sent back for repair too.

Writes evals/results/<timestamp>/: one JSON per question (answer, scene,
timings), summary.json and summary.md. Results are gitignored.
"""

import argparse
import asyncio
import json
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.llm import gemini_integration
from app.llm.prompts import CS_TUTOR_PROMPT
from app.llm.viz_tag import VizTagFilter
from app.schemas.visualization_schemas import Scene
from evals.layout_check import check as check_layout
from evals.run_program import run_program

MAX_REPAIRS = 2  # as the browser (frontend/src/lib/scene/trace/traceScene.ts)

HERE = Path(__file__).resolve().parent
QUESTIONS = HERE / "viz_questions.json"
RESULTS = HERE / "results"


async def answer(question: str) -> Dict[str, Any]:
    """Run the tutor as the chat does, markers stripped and recorded."""
    marker = VizTagFilter()
    shown = ""
    started = time.perf_counter()
    async for chunk in gemini_integration.stream_chat_response(question, CS_TUTOR_PROMPT, []):
        shown += marker.feed(chunk)
    shown += marker.finish()
    return {
        "text": shown,
        "viz_marker": marker.found,
        "pages": marker.pages,
        "seconds": round(time.perf_counter() - started, 1),
    }


async def scene_for(question: str, answer_text: str) -> Dict[str, Any]:
    """Build the scene the "Visualize this" button would, from the same context."""
    context = f"Question: {question}\n\nAnswer:\n{answer_text}"
    started = time.perf_counter()
    try:
        result = await gemini_integration.generate_scene(context)
    except gemini_integration.GenerationError as exc:
        return {"error": str(exc), "seconds": round(time.perf_counter() - started, 1)}
    data = result.model_dump(exclude_none=True)
    out: Dict[str, Any] = {"feasible": result.feasible, "seconds": round(time.perf_counter() - started, 1)}
    if result.scene is not None:
        out["types"] = sorted({s.type for s in result.scene.structures})
        out["steps"] = len(result.scene.steps)
        out["repairs"] = list(result.scene._repairs)
    else:
        out["reason"] = result.reason
    out["result"] = data
    return out


async def traced_scene_for(question: str, answer_text: str) -> Dict[str, Any]:
    """Build the scene from a traced program, repairing it as the browser would.

    As in traceScene.ts: a program that fails, or whose picture fails the
    layout check, goes back for repair (MAX_REPAIRS times); if a repair makes
    it worse or fails, the best scene that ran is kept.
    """
    context = f"Question: {question}\n\nAnswer:\n{answer_text}"
    started = time.perf_counter()
    errors: List[str] = []
    layout: List[Dict[str, Any]] = []  # the check's report for each scene that ran
    best: Optional[Dict[str, Any]] = None

    def seconds() -> float:
        return round(time.perf_counter() - started, 1)

    def built(trace, ran_scene) -> Dict[str, Any]:
        scene = Scene.model_validate(
            {"title": trace.title, "summary": trace.summary, "code": trace.code.model_dump(), **ran_scene}
        )
        return {
            "feasible": True,
            "types": sorted({s.type for s in scene.structures}),
            "steps": len(scene.steps),
            "repairs": list(scene._repairs),
            "program": trace.program,
            "result": {"feasible": True, "scene": scene.model_dump(exclude_none=True)},
        }

    def finish(out: Dict[str, Any]) -> Dict[str, Any]:
        return {**out, "errors": errors, "layout": layout, "seconds": seconds()}

    try:
        result = await gemini_integration.generate_program(context)
        while True:
            if result.trace is None:
                return finish(best or {"feasible": False, "reason": result.reason})
            ran = run_program(result.trace.program)
            error = None
            if not ran["ok"]:
                error = ran["error"]
            else:
                try:
                    candidate = built(result.trace, ran["scene"])
                except ValueError as exc:
                    error = f"recorded scene is invalid: {exc}"
                else:
                    report = check_layout(candidate["result"]["scene"])
                    fixes = sum(p["fix"] for p in report["problems"]) if report else 0
                    layout.append({"problems": report["problems"] if report else None})
                    candidate["layout_fixes"] = fixes
                    if best is None or fixes < best["layout_fixes"]:
                        best = candidate
                    if not report or not report["note"]:
                        return finish(candidate)
                    error = report["note"]
            errors.append(error)
            if len(errors) > MAX_REPAIRS:
                if best:
                    return finish(best)
                return finish({"error": f"program failed {len(errors)} times: {error}",
                               "program": result.trace.program})
            try:
                result = await gemini_integration.repair_program(context, result.trace, error)
            except gemini_integration.GenerationError:
                if best:
                    return finish(best)
                raise
    except gemini_integration.GenerationError as exc:
        return finish({"error": str(exc)})


def score(q: Dict[str, Any], ans: Dict[str, Any], scene: Dict[str, Any]) -> Dict[str, Any]:
    """Pass/fail for one question, with the reason."""
    if q["expect"] == "decline":
        declined = not ans["viz_marker"] or (scene and scene.get("feasible") is False)
        return {"pass": bool(declined), "why": "declined" if declined else "offered a visualization"}
    if not ans["viz_marker"]:
        return {"pass": False, "why": "no visualize button"}
    if "error" in scene:
        return {"pass": False, "why": f"error: {scene['error']}"}
    if not scene.get("feasible"):
        return {"pass": False, "why": f"declined: {scene.get('reason', '')}"}
    wanted = set(q["wants"])
    if wanted and not wanted & set(scene["types"]):
        return {"pass": False, "why": f"drawn with {scene['types']}, wanted one of {sorted(wanted)}"}
    return {"pass": True, "why": f"{scene['steps']} steps with {scene['types']}"}


async def run_one(q: Dict[str, Any], out_dir: Path, traced: bool = False) -> Dict[str, Any]:
    """Answer, build the scene when the app would (or the question expects one), score."""
    try:
        ans = await answer(q["question"])
    except gemini_integration.GenerationError as exc:
        # One refused answer must not end the whole run: record it and go on.
        record = {**q, "answer": {"error": str(exc)}, "scene": {}, "score": {"pass": False, "why": f"no answer: {exc}"}}
        (out_dir / f"{q['id']}.json").write_text(json.dumps(record, indent=1, ensure_ascii=False))
        print(f"FAIL  {q['id']:<18} {record['score']['why']}", flush=True)
        return record
    scene: Dict[str, Any] = {}
    if ans["viz_marker"]:
        build = traced_scene_for if traced else scene_for
        scene = await build(q["question"], ans["text"])
    # The plan the builder made (cached by the conversation), to see what was intended.
    context = f"Question: {q['question']}\n\nAnswer:\n{ans['text']}"
    plan = gemini_integration._PLANS.get(gemini_integration._plan_key(context))
    if plan is not None:
        scene["plan"] = plan.model_dump()
    record = {**q, "answer": ans, "scene": scene, "score": score(q, ans, scene)}
    (out_dir / f"{q['id']}.json").write_text(json.dumps(record, indent=1, ensure_ascii=False))
    mark = "PASS" if record["score"]["pass"] else "FAIL"
    fixes = f" ({len(scene['errors'])} repair(s))" if scene.get("errors") and record["score"]["pass"] else ""
    planned = f" [plan: {plan.mode}{', template ' + plan.template if plan is not None and plan.template else ''}]" \
        if plan is not None else ""
    # Layout problems to fix in each scene that ran, e.g. "layout 2 -> 0".
    counts = [sum(p["fix"] for p in x["problems"]) for x in scene.get("layout", []) if x["problems"] is not None]
    looked = f" [layout {' -> '.join(map(str, counts))}]" if counts and any(counts) else ""
    print(f"{mark}  {q['id']:<18} {record['score']['why']}{fixes}{planned}{looked}", flush=True)
    return record


def summarise(records: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Count passes overall and per category, and list the failures."""
    by_category: Dict[str, List[int]] = {}
    for r in records:
        passed, total = by_category.setdefault(r["category"], [0, 0])
        by_category[r["category"]] = [passed + r["score"]["pass"], total + 1]
    return {
        "passed": sum(r["score"]["pass"] for r in records),
        "total": len(records),
        "by_category": by_category,
        "failures": {r["id"]: r["score"]["why"] for r in records if not r["score"]["pass"]},
    }


def markdown(summary: Dict[str, Any]) -> str:
    """Render the summary as a short Markdown report."""
    title = f"# Visualization eval: {summary['passed']}/{summary['total']} passed"
    lines = [title, "", "| Category | Passed |", "|---|---|"]
    lines += [f"| {c} | {p}/{t} |" for c, (p, t) in sorted(summary["by_category"].items())]
    if summary["failures"]:
        lines += ["", "## Failures", ""] + [f"- **{k}**: {v}" for k, v in summary["failures"].items()]
    return "\n".join(lines) + "\n"


async def main() -> None:
    """Run the chosen questions and write the results."""
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("ids", nargs="*", help="question ids to run (default: all)")
    parser.add_argument("--category", help="run only this category")
    parser.add_argument("--concurrency", type=int, default=3)
    parser.add_argument("--trace", action="store_true", help="build scenes from traced programs")
    args = parser.parse_args()

    questions = json.loads(QUESTIONS.read_text())
    if args.ids:
        questions = [q for q in questions if q["id"] in args.ids]
    if args.category:
        questions = [q for q in questions if q["category"] == args.category]

    out_dir = RESULTS / datetime.now().strftime("%Y%m%d-%H%M%S")
    out_dir.mkdir(parents=True)
    gate = asyncio.Semaphore(args.concurrency)

    async def guarded(q):
        async with gate:
            return await run_one(q, out_dir, args.trace)

    records = await asyncio.gather(*(guarded(q) for q in questions))
    summary = summarise(records)
    (out_dir / "summary.json").write_text(json.dumps(summary, indent=1))
    (out_dir / "summary.md").write_text(markdown(summary))
    print(f"\n{summary['passed']}/{summary['total']} passed. Results in {out_dir}")


if __name__ == "__main__":
    asyncio.run(main())
