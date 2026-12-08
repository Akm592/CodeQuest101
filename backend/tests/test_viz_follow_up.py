"""After a concept picture, the plan's tiny case to trace next.

The planner proposes it with the concept; the reply carries it to the
browser, which offers "Trace a tiny example". Clicking sends it back as a
specific trace, which is never planned, so it can't offer another.
"""

from unittest.mock import AsyncMock, patch

import pytest

from app.llm import gemini_integration
from app.schemas.visualization_schemas import ProgramResult, SceneResult, TraceProgram, TraceRequest, VisualPlan
from app.viz_templates import TEMPLATES

TINY = {"problem": "self-attention", "input": "2 tokens, 2-d vectors", "approach": "softmax(q.k / sqrt(d)) mixes v"}
PROGRAM = TraceProgram(
    title="t", summary="s", code={"language": "text", "lines": ["x"]},
    program="import viz\na = viz.array('a', [1])\nviz.step('t', 'e')\n",
)


def _plan(**extra) -> VisualPlan:
    return VisualPlan.model_validate({"mode": "concept", "idea": "see it", "beats": ["a"], **extra})


def test_a_plan_keeps_a_follow_up_only_for_a_concept_and_only_when_complete():
    assert _plan(follow_up=TINY).follow_up == TraceRequest(**TINY)
    assert _plan(mode="trace", follow_up=TINY).follow_up is None
    assert _plan(follow_up={**TINY, "input": "  "}).follow_up is None
    assert _plan().follow_up is None


def test_the_model_is_never_asked_to_write_the_follow_up():
    # It comes from the plan; the result schemas the model fills don't have it.
    assert "follow_up" not in ProgramResult.model_json_schema()["properties"]
    assert "follow_up" not in SceneResult.model_json_schema()["properties"]
    assert "follow_up" in VisualPlan.model_json_schema()["properties"]


def _patched(plan, written):
    return (
        patch.object(gemini_integration, "plan_visual", AsyncMock(return_value=plan)),
        patch.object(gemini_integration, "_generate_result", AsyncMock(return_value=written)),
    )


@pytest.mark.asyncio
async def test_a_written_program_carries_the_plans_follow_up():
    planned, model = _patched(_plan(follow_up=TINY), ProgramResult(feasible=True, trace=PROGRAM))
    with planned, model:
        result = await gemini_integration.generate_program("Question: how does attention work?")
    assert result.follow_up == TraceRequest(**TINY)
    assert result.model_dump(exclude_none=True)["trace"]["title"] == "t"


@pytest.mark.asyncio
async def test_a_template_carries_it_too():
    planned, model = _patched(_plan(template="transformer-block", follow_up=TINY), None)
    with planned, model as write:
        result = await gemini_integration.generate_program("Question: how does a transformer work?")
    write.assert_not_called()
    assert result.feasible and result.follow_up == TraceRequest(**TINY)


@pytest.mark.asyncio
async def test_a_template_that_already_runs_real_numbers_offers_no_follow_up():
    # Backtracking on the learner's own numbers is already the tiny trace.
    planned, model = _patched(_plan(template="backtracking", follow_up=TINY), None)
    with planned, model:
        result = await gemini_integration.generate_program("Question: how does backtracking work?")
    assert result.feasible and result.follow_up is None


def test_concrete_templates_are_the_ones_running_the_learners_values():
    concrete = {t.id for t in TEMPLATES.values() if t.concrete}
    assert concrete == {"backtracking", "recursion-memo", "gradient-descent", "lru-cache", "hash-table"}


@pytest.mark.asyncio
async def test_the_direct_scene_carries_it_too():
    planned, model = _patched(_plan(follow_up=TINY), SceneResult(feasible=False, reason="no"))
    with planned, model:
        declined = await gemini_integration.generate_scene("Question: anything")
    # Nothing was drawn, so there is nothing to follow up.
    assert declined.follow_up is None and declined.reason == "no"


@pytest.mark.asyncio
async def test_tracing_the_follow_up_is_not_planned_and_offers_nothing_more():
    planner = AsyncMock(return_value=_plan(follow_up=TINY))
    with patch.object(gemini_integration, "plan_visual", planner), patch.object(
        gemini_integration, "_generate_result", AsyncMock(return_value=ProgramResult(feasible=True, trace=PROGRAM))
    ):
        result = await gemini_integration.generate_program("Question: attention", TraceRequest(**TINY))
    planner.assert_not_called()
    assert result.follow_up is None
