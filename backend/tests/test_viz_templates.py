"""The ready-made visuals: every template runs, on many params, and draws cleanly.

Templates are served without a model in the loop, so these tests are their
only check: each must run in the sandbox, produce a scene the schema accepts
without repairs, stay within the step limit, and (when node is available)
pass the app's layout check.
"""

import itertools
import json
from unittest.mock import AsyncMock, patch

import pytest

from app.llm import gemini_integration
from app.llm.prompts import PLAN_PROMPT
from app.schemas.visualization_schemas import ProgramResult, Scene, TemplateParam, VisualPlan
from app.viz_templates import TEMPLATES
from evals.layout_check import check as check_layout


def _viz():
    """Return the loaded viz module, loading it if needed.

    Looked up on every run, never kept: test_viz_runtime loads its own copy
    when collected, and a program's `import viz` must find the same one.
    """
    import importlib.util
    import sys
    from pathlib import Path

    if "viz" in sys.modules:
        return sys.modules["viz"]
    path = Path(__file__).resolve().parents[2] / "frontend" / "src" / "lib" / "scene" / "trace" / "viz.py"
    spec = importlib.util.spec_from_file_location("viz", path)
    module = importlib.util.module_from_spec(spec)
    sys.modules["viz"] = module
    spec.loader.exec_module(module)
    return module


def run_program(source: str) -> dict:
    return json.loads(_viz().run(source))

VARIANTS = {
    "transformer-block": [{"tokens": t} for t in (["I", "am"], ["the", "cat", "sat"], ["a", "bank", "by", "river"])],
    "backtracking": [
        {"nums": n, "target": t}
        for n, t in [([2, 3, 5, 6], 8), ([1, 2, 3, 4], 10), ([1, 2, 3, 4], 5), ([4, 9, 20], 13), ([1, 2, 3], 4)]
    ],
    "recursion-memo": [{"n": n} for n in range(3, 8)],
    "gradient-descent": [
        {"start": s, "lr": r} for s, r in itertools.product([-2, -1, 0, 5, 8], [0.05, 0.25, 0.5, 0.9, 1.0, 1.2])
    ],
    "tcp-handshake": [{"client_seq": 0, "server_seq": 99999}, {"client_seq": 4321, "server_seq": 17}],
    "cap-theorem": [{}],
    "lru-cache": [
        {"capacity": c, "accesses": a}
        for c, a in [(2, ["A", "B", "A", "C", "B"]), (3, list("ABCDABCDA")), (4, list("ABCDE")), (2, list("XYZX"))]
    ],
    "hash-table": [
        {"keys": k, "buckets": b} for k in (["cat", "dog", "owl"], ["a", "b", "c", "d", "e", "f"]) for b in (3, 5, 7)
    ],
}


def run_template(template_id: str, params: dict) -> Scene:
    program = TEMPLATES[template_id].build({k: json.dumps(v) for k, v in params.items()})
    out = run_program(program.program)
    assert out["ok"], f"{template_id} {params}: {out.get('error')}"
    scene = Scene.model_validate(
        {"title": program.title, "summary": program.summary, "code": program.code.model_dump(), **out["scene"]}
    )
    assert scene._repairs == [], (template_id, params, scene._repairs)
    return scene


def test_every_template_has_variants():
    assert set(VARIANTS) == set(TEMPLATES)


@pytest.mark.parametrize("template_id, params", [(t, p) for t, ps in VARIANTS.items() for p in ps])
def test_a_template_runs_and_draws_cleanly(template_id, params):
    # Each variant must actually be used, not silently replaced by the defaults.
    template = TEMPLATES[template_id]
    used = template.read_params({k: json.dumps(v) for k, v in params.items()}).model_dump()
    assert all(used[k] == v for k, v in params.items()), (params, used)

    scene = run_template(template_id, params)
    assert 4 <= len(scene.steps) <= 40
    lines = len(template.code)
    assert all(s.code_line is None or 1 <= s.code_line <= lines for s in scene.steps)
    report = check_layout(scene.model_dump(exclude_none=True))
    if report is None:
        pytest.skip("node or the frontend's esbuild isn't available")
    assert report["problems"] == [], report["problems"]


def test_numbers_shown_are_computed():
    scene = run_template("recursion-memo", {"n": 6})
    assert "fib(6) = 8" in scene.steps[-1].title
    scene = run_template("backtracking", {"nums": [2, 3, 5, 6], "target": 8})
    assert "[2, 6] and [3, 5]" in scene.steps[-1].explanation
    scene = run_template("lru-cache", {"capacity": 2, "accesses": ["A", "B", "A", "C", "B"]})
    # A, B miss; A hits; C evicts B; B evicts A: 1 hit, 4 misses.
    assert {v.name: v.value for v in scene.steps[-1].variables}["hits"] == "1"


def test_bad_params_fall_back_to_defaults_one_by_one():
    template = TEMPLATES["backtracking"]
    # A bad list is dropped, a good target kept... and if they don't fit together, all defaults.
    p = template.read_params({"nums": "[1, 1, 99]", "target": "8"})
    assert p.nums == [2, 3, 5, 6] and p.target == 8
    p = template.read_params({"nums": "[2, 3, 5, 6]", "target": "59"})
    assert p.target == 8
    p = TEMPLATES["transformer-block"].read_params({"tokens": "not json", "extra": "1"})
    assert p.tokens == ["the", "cat", "sat"]


def test_the_planner_sees_the_catalogue():
    for template_id in TEMPLATES:
        assert f"- {template_id}:" in PLAN_PROMPT
    assert "{templates}" not in PLAN_PROMPT


def _plan(template: str, params=()) -> VisualPlan:
    return VisualPlan(mode="concept", idea="see it", beats=["a"], template=template,
                      params=[TemplateParam(name=k, value=v) for k, v in params])


@pytest.mark.asyncio
async def test_a_planned_template_is_served_without_a_model_call():
    plan = _plan("tcp-handshake", [("client_seq", "7")])
    with patch.object(gemini_integration, "plan_visual", AsyncMock(return_value=plan)), patch.object(
        gemini_integration, "_generate_result", AsyncMock()
    ) as model:
        result = await gemini_integration.generate_program("Question: how does TCP connect?")
    model.assert_not_called()
    assert result.feasible and "seq=7" in result.trace.program + json.dumps(run_program(result.trace.program))


@pytest.mark.asyncio
async def test_an_unknown_template_falls_back_to_the_model():
    plan = _plan("no-such-thing")
    written = ProgramResult(feasible=False, reason="from the model")
    with patch.object(gemini_integration, "plan_visual", AsyncMock(return_value=plan)), patch.object(
        gemini_integration, "_generate_result", AsyncMock(return_value=written)
    ) as model:
        result = await gemini_integration.generate_program("Question: anything")
    model.assert_called_once()
    assert result.reason == "from the model"
