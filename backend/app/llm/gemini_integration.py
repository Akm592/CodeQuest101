import asyncio
import hashlib
import json
import re
import time
from collections import OrderedDict
from typing import Any, AsyncGenerator, Dict, List, Optional, Tuple

from google import genai
from google.genai import types
from pydantic import ValidationError

from app.core.config import settings
from app.core.logger import logger
from app.llm.models import ANSWER, SCENE, ModelResolver
from app.llm.playground_review import fact_sheet
from app.llm.prompts import INTENT_CLASSIFICATION_PROMPT, PLAN_PROMPT, REVIEW_PROMPT, SCENE_PROMPT, TRACE_PROMPT
from app.schemas.playground_schemas import ReviewRequest, ReviewResult
from app.schemas.visualization_schemas import (
    ProgramReply,
    ProgramResult,
    SceneReply,
    SceneResult,
    TraceProgram,
    TraceRequest,
    VisualPlan,
)
from app.viz_templates import TEMPLATES

client = genai.Client(api_key=settings.GEMINI_API_KEY)

# Which model to call is decided at runtime; see app/llm/models.py. The
# lambda looks `client` up on each call, so tests can patch it.
resolver = ModelResolver(lambda: client.aio.models.list())

# How many different models one request may try before giving up.
MAX_MODELS_PER_REQUEST = 3


class GenerationError(Exception):
    """The model could not produce a usable answer. The message is safe to show."""


# Statuses that mean "try again shortly": rate limited or overloaded. Google
# returns 503 "This model is currently experiencing high demand... usually
# temporary" during spikes, and treating that as final failed requests that a
# second attempt would have served.
TRANSIENT_STATUSES = {429, 500, 503, 504}
RETRY_DELAYS_S = (1.0, 3.0)


def _status(error: Exception) -> Optional[int]:
    """Return an API error's HTTP status: its ``code``, else a leading "503 ..."."""
    code = getattr(error, "code", None)
    if isinstance(code, int):
        return code
    match = re.match(r"\s*(\d{3})\b", str(error))
    return int(match.group(1)) if match else None


# Scenes have other models to fall back on, so an overloaded one gets a single
# quick retry before the next model is tried.
SCENE_RETRY_DELAYS_S = (1.0,)


async def _generate(
    model: str,
    contents: Any,
    config: types.GenerateContentConfig,
    label: str,
    delays: Tuple[float, ...] = RETRY_DELAYS_S,
):
    """Call generate_content, retrying transient failures with a short backoff."""
    for attempt, delay in enumerate((*delays, None)):
        try:
            return await client.aio.models.generate_content(
                model=model, contents=contents, config=config
            )
        except Exception as e:
            status = _status(e)
            if status not in TRANSIENT_STATUSES or delay is None:
                raise
            logger.warning(f"{label}: {model} returned {status}; retry {attempt + 1} in {delay:.0f}s")
            await asyncio.sleep(delay)


async def _each_model(role: str) -> AsyncGenerator[str, None]:
    """Yield models to try for ``role``, re-asking the resolver after each.

    Re-asking matters: a 404 can teach the resolver a replacement, which then
    comes next.
    """
    tried: set = set()
    while len(tried) < MAX_MODELS_PER_REQUEST:
        nxt = [m for m in await resolver.candidates(role) if m not in tried]
        if not nxt:
            return
        tried.add(nxt[0])
        yield nxt[0]


chat_config_defaults = dict(
    # Lower than the old 0.8: answers are mostly code and complexity, where
    # variety means mistakes.
    temperature=0.5,
    top_p=0.9,
    top_k=20,
    max_output_tokens=10000,
)

# Faster, more deterministic config for classification
classification_config = types.GenerateContentConfig(
    temperature=0.0,
    top_p=0.95,
    top_k=40,
    max_output_tokens=100,
)

# Simple in-memory cache for intent classification
_intent_cache: Dict[str, str] = {}
MAX_CACHE_SIZE = 100

# How much of the conversation the scene call sees.
MAX_CONTEXT_CHARS = 6000


def _history_contents(chat_history: Optional[List[Dict[str, str]]]) -> List[types.Content]:
    contents = []
    for msg in chat_history or []:
        role = "user" if msg["role"] == "user" else "model"
        contents.append(types.Content(role=role, parts=[types.Part(text=msg["content"])]))
    return contents


async def stream_chat_response(
    user_query: str, system_prompt: str, chat_history: List[Dict[str, str]] = None
) -> AsyncGenerator[str, None]:
    """Stream text response chunks with chat history.

    The system prompt goes in ``system_instruction``. It used to be sent as the
    first *user* turn, which the model treats as something the user said and can
    answer, quote or argue with.

    Raises ``GenerationError`` if the model fails, so the caller can send an
    error event instead of saving "Error generating response." as the answer.
    """
    contents = _history_contents(chat_history)
    contents.append(types.Content(role="user", parts=[types.Part(text=user_query)]))
    config = types.GenerateContentConfig(
        **chat_config_defaults,
        system_instruction=system_prompt or None,
    )

    last_error: Optional[Exception] = None
    async for model in _each_model(ANSWER):
        for attempt, delay in enumerate((*RETRY_DELAYS_S, None)):
            sent = False
            try:
                response = await client.aio.models.generate_content_stream(
                    model=model,
                    contents=contents,
                    config=config,
                )
                async for chunk in response:
                    if chunk.text:
                        sent = True
                        yield chunk.text
                return
            except Exception as e:
                last_error = e
                status = _status(e)
                # After the first chunk, retrying or switching model would
                # repeat text the user already has.
                if sent:
                    logger.error(f"Streaming error after text was sent: {e}")
                    raise GenerationError("The model could not generate a response.") from e
                if status in TRANSIENT_STATUSES and delay is not None:
                    logger.warning(f"Answer: {model} returned {status}; retry {attempt + 1} in {delay:.0f}s")
                    await asyncio.sleep(delay)
                    continue
                if status == 404:
                    resolver.mark_missing(model, ANSWER, e)
                    break  # next model
                if status in TRANSIENT_STATUSES:
                    resolver.cool_down(model)
                    break  # still overloaded after retries: next model
                logger.error(f"Streaming error: {e}")
                raise GenerationError("The model could not generate a response.") from e

    logger.error(f"No model could answer: {last_error}")
    raise GenerationError("The model could not generate a response.") from last_error


def _scene_request_text(context: str, trace: Optional[TraceRequest], plan: Optional[VisualPlan] = None) -> str:
    text = f"The conversation:\n{context[:MAX_CONTEXT_CHARS]}\n"
    if plan is not None and trace is None:
        text += f"\n{plan.as_text()}\n"
    if trace is not None:
        # Suggestions saved by the first version named a specific trace.
        text += (
            f"\nTrace specifically: {trace.problem}, on input {trace.input}, "
            f"using {trace.approach}.\n"
        )
    return text


class _Kind:
    """One kind of visualization result: its prompt and the model it must validate as."""

    def __init__(self, label: str, prompt: str, result: type, role: str = SCENE, noun: str = "visualization"):
        self.label = label
        self.noun = noun  # what the learner asked for, in error messages
        self.prompt = prompt
        self.result = result
        self.role = role  # which models to ask: the plan is a quick call, so lite first
        # The JSON Schema the plain-JSON fallback asks for in words. Built once.
        self.json_schema = json.dumps(result.model_json_schema(), separators=(",", ":"))


_SCENE = _Kind("Scene", SCENE_PROMPT, SceneResult)
_TRACE = _Kind("Trace", TRACE_PROMPT, ProgramResult)
_PLAN = _Kind("Plan", PLAN_PROMPT, VisualPlan, role=ANSWER)
# A review explains a run quickly; the answer models are fast enough.
_REVIEW = _Kind("Review", REVIEW_PROMPT, ReviewResult, role=ANSWER, noun="review")


def _result_config(kind: _Kind, language: str, structured: bool) -> types.GenerateContentConfig:
    instruction = kind.prompt.replace("{language}", language)
    if structured:
        return types.GenerateContentConfig(
            temperature=0.3,
            max_output_tokens=16000,
            system_instruction=instruction,
            response_mime_type="application/json",
            response_schema=kind.result,
        )
    return types.GenerateContentConfig(
        temperature=0.3,
        max_output_tokens=16000,
        system_instruction=(
            instruction
            + "\n\nReturn ONLY a JSON object matching this JSON Schema "
            + "(no markdown, no commentary):\n"
            + kind.json_schema
        ),
        response_mime_type="application/json",
    )


class _Invalid:
    """Two answers came back, neither a valid result."""

    def __init__(self, reason: Optional[str]):
        self.reason = reason


async def _try_result(kind: _Kind, model, structured, mode, contents, language):
    """One way of asking: a valid result, an _Invalid, or the refusal exception."""
    config = _result_config(kind, language, structured)
    first = list(contents)
    last_invalid: Optional[str] = None
    for repair in range(2):
        try:
            response = await _generate(model, contents, config, kind.label, SCENE_RETRY_DELAYS_S)
        except Exception as e:
            logger.error(f"{kind.label} generation call failed with {mode}: {e}")
            return e

        raw = response.text or ""
        try:
            # Validate from the raw JSON rather than trusting
            # `response.parsed`: the SDK skips Pydantic validators when
            # parsing fails, and the repairs live in those validators.
            result = kind.result.model_validate_json(_strip_fences(raw))
        except ValidationError as e:
            last_invalid = "; ".join(err["msg"] for err in e.errors()[:5])
            logger.info(f"{kind.label} from {mode}, attempt {repair + 1}, invalid: {last_invalid}")
            contents = [
                *first,
                types.Content(role="model", parts=[types.Part(text=raw[:20000])]),
                types.Content(
                    role="user",
                    parts=[types.Part(text=(
                        f"That result is invalid: {last_invalid}. "
                        "Return the corrected complete result."
                    ))],
                ),
            ]
            continue

        scene = getattr(result, "scene", None)
        if scene is not None and scene._repairs:
            logger.info(f"Scene from {mode} repaired: {'; '.join(scene._repairs)}")
        logger.info(f"{kind.label} generated with {mode}.")
        return result
    return _Invalid(last_invalid)


async def _generate_result(kind: _Kind, contents: List[types.Content], language: str):
    """Ask each model in turn until one returns a valid ``kind.result``.

    If a call is *refused* (schema rejected, model unavailable), the next way
    of asking is tried, then the next model the resolver offers.
    """
    refusals: List[str] = []
    statuses: List[Optional[int]] = []
    first = True

    async for model in _each_model(kind.role):
        # Structured output first, on the first model only: the API can refuse
        # a schema it thinks too large, and plain JSON mode with the schema in
        # the instructions avoids that. Later models go straight to JSON mode.
        modes = (True, False) if first else (False,)
        first = False
        for structured in modes:
            mode = f"{model} ({'schema' if structured else 'json'})"
            outcome = await _try_result(kind, model, structured, mode, contents, language)
            if isinstance(outcome, kind.result):
                return outcome
            if isinstance(outcome, _Invalid):
                # Both tries answered but neither was usable: asking another
                # way won't help a model that understood the request.
                raise GenerationError(f"Couldn't build a valid {kind.noun} ({outcome.reason}).")
            refusals.append(f"{mode}: {outcome}")
            statuses.append(_status(outcome))
            status = _status(outcome)
            if status == 404:
                resolver.mark_missing(model, kind.role, outcome)
                break  # this model doesn't exist; another mode won't help
            if status in TRANSIENT_STATUSES:
                resolver.cool_down(model)
                break  # overloaded; another mode of the same model won't help

    logger.error(f"Every way of generating a {kind.label.lower()} was refused: {' | '.join(refusals)}")
    if refusals and all(_is_quota(r) for r in refusals):
        # Waiting a minute won't help here, so don't say it will.
        raise GenerationError(
            f"The {kind.noun} service has reached its usage limit for now. Try again later."
        )
    if statuses and all(s in TRANSIENT_STATUSES for s in statuses):
        raise GenerationError(
            f"The {kind.noun} service is unavailable right now: Google's models are "
            "overloaded. Try again in a minute."
        )
    raise GenerationError(f"The {kind.noun} service is unavailable right now ({_cause(statuses)}).")


def _user(text: str) -> types.Content:
    return types.Content(role="user", parts=[types.Part(text=text)])


# Plans, keyed by the conversation: the program, its repairs and the fallback
# scene all follow the same plan, which is made once.
_PLANS: "OrderedDict[str, Optional[VisualPlan]]" = OrderedDict()
PLAN_CACHE_SIZE = 200


def _plan_key(context: str) -> str:
    return hashlib.sha256(context[:MAX_CONTEXT_CHARS].encode()).hexdigest()


async def plan_visual(context: str) -> Optional[VisualPlan]:
    """Decide what to show for this conversation, or None if planning failed.

    The plan is advice: when it can't be made (quota, overload, an unusable
    answer), generation goes ahead without one, as it did before planning.
    """
    key = _plan_key(context)
    if key in _PLANS:
        _PLANS.move_to_end(key)
        return _PLANS[key]
    try:
        plan = await _generate_result(_PLAN, [_user(f"The conversation:\n{context[:MAX_CONTEXT_CHARS]}\n")], "python")
    except GenerationError as exc:
        logger.warning(f"Planning failed; generating without a plan: {exc}")
        return None  # not cached: the next click may plan fine
    logger.info(f"Visual plan: {plan.mode}, {plan.idea[:120]!r}, {len(plan.beats)} beats")
    _PLANS[key] = plan
    if len(_PLANS) > PLAN_CACHE_SIZE:
        _PLANS.popitem(last=False)
    return plan


async def _planned(context: str, trace: Optional[TraceRequest]) -> Optional[VisualPlan]:
    # A specific trace (old saved suggestions) needs no plan.
    return None if trace is not None else await plan_visual(context)


async def generate_scene(
    context: str, trace: Optional[TraceRequest] = None, language: str = "python"
) -> SceneResult:
    """Trace the conversation's solution, or explain why it can't be traced.

    Called only when the user clicks "Visualize this", so nothing is spent on
    answers whose button is never pressed. The model may decline
    (``feasible: false``) rather than invent an example the problem doesn't
    support. Small inconsistencies are repaired by the ``Scene`` validator;
    only problems it can't repair are sent back once with the error.

    Since traced programs, this is the fallback: used when the browser can't
    run a program (see ``generate_program``).
    """
    plan = await _planned(context, trace)
    if plan is not None and plan.mode == "none":
        return SceneResult(feasible=False, reason=plan.reason)
    result = await _generate_result(_SCENE, [_user(_scene_request_text(context, trace, plan))], language)
    return SceneReply(**dict(result), follow_up=_follow_up(result, plan))


async def generate_program(
    context: str, trace: Optional[TraceRequest] = None, language: str = "python"
) -> ProgramResult:
    """Write a program tracing the conversation's solution, or say why it can't be traced.

    The browser runs the program with the viz library, so the states shown
    come from a real run instead of being typed by the model. A program that
    doesn't parse, or uses what the sandbox forbids, is sent back to the
    model here, before the browser ever sees it.
    """
    plan = await _planned(context, trace)
    if plan is not None and plan.mode == "none":
        return ProgramResult(feasible=False, reason=plan.reason)
    result = _from_template(plan)
    if result is None:
        result = await _generate_result(_TRACE, [_user(_scene_request_text(context, trace, plan))], language)
    return ProgramReply(**dict(result), follow_up=_follow_up(result, plan))


def _follow_up(result: Any, plan: Optional[VisualPlan]) -> Optional[TraceRequest]:
    """Return the plan's tiny case to trace next, offered under a concept picture that was drawn.

    None after a ready-made visual that already ran the learner's own numbers:
    tracing a tiny case would only show the same thing again.
    """
    if plan is None or not result.feasible:
        return None
    template = TEMPLATES.get(plan.template.strip()) if plan.template else None
    if template is not None and template.concrete:
        return None
    return plan.follow_up


def _from_template(plan: Optional[VisualPlan]) -> Optional[ProgramResult]:
    """Return the ready-made visual the plan picked, filled with its params, or None.

    No model call: a template is a tested program, so it is instant and
    can't fail to run. An unknown id, or one that fails to build, falls back
    to the model writing the program.
    """
    if plan is None or not plan.template:
        return None
    template = TEMPLATES.get(plan.template.strip())
    if template is None:
        logger.info(f"Plan named an unknown template {plan.template!r}; writing the program instead")
        return None
    try:
        program = template.build({p.name: p.value for p in plan.params})
    except ValueError as exc:  # a TraceProgram that fails its own checks: a bug in the template
        logger.error(f"Template {template.id} failed to build: {exc}")
        return None
    logger.info(f"Serving template {template.id}")
    return ProgramResult(feasible=True, trace=program)


async def review_design(req: ReviewRequest) -> ReviewResult:
    """Explain a System Design Playground run from its fact sheet."""
    return await _generate_result(_REVIEW, [_user(fact_sheet(req))], "English")


async def repair_program(context: str, broken: TraceProgram, error: str, language: str = "python") -> ProgramResult:
    """Fix a program that failed in the browser, given the error it raised."""
    contents = [
        _user(_scene_request_text(context, None, await plan_visual(context))),
        types.Content(
            role="model",
            parts=[types.Part(text=ProgramResult(feasible=True, trace=broken).model_dump_json())],
        ),
        _user(
            f"Running that program failed with:\n{error}\n\n"
            "Fix the program (and `code`, if it was wrong) and return the corrected complete result. "
            "Keep the same example unless the example itself was the problem."
        ),
    ]
    return await _generate_result(_TRACE, contents, language)


def _is_quota(refusal: str) -> bool:
    """Whether a refusal is a used-up quota (429 RESOURCE_EXHAUSTED "exceeded your current quota").

    Google uses 429 both for a quota that is used up and for a burst of
    requests; only the first is named "quota", and only the second passes in
    a minute.
    """
    text = refusal.lower()
    return "429" in text and "quota" in text


def _cause(statuses: List[Optional[int]]) -> str:
    """Name what Google said, so the message in the app shows the cause."""
    codes = sorted({s for s in statuses if s is not None})
    if not codes:
        return "couldn't reach Google's API"
    hint = ""
    if any(c in (400, 401, 403) for c in codes):
        hint = ": check GEMINI_API_KEY on the server"
    elif 404 in codes:
        hint = ": the model names aren't available to this key"
    return "Google returned " + ", ".join(map(str, codes)) + hint


def _strip_fences(raw: str) -> str:
    """Drop a ```json fence, which plain JSON mode occasionally adds anyway."""
    text = raw.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else ""
        text = text.rsplit("```", 1)[0]
    return text


async def _intent_call(prompt: str):
    """Ask the answer model, moving past models that 404."""
    last_error: Optional[Exception] = None
    async for model in _each_model(ANSWER):
        try:
            return await _generate(model, prompt, classification_config, "Intent")
        except Exception as e:
            last_error = e
            status = _status(e)
            if status == 404:
                resolver.mark_missing(model, ANSWER, e)
            elif status in TRANSIENT_STATUSES:
                resolver.cool_down(model)
            else:
                raise
    raise last_error or GenerationError("No model is available.")


async def classify_intent_with_llm(user_query: str) -> str:
    """Use the LLM to classify the user's intent with in-memory caching."""
    # Normalize query for better cache hits
    normalized_query = user_query.strip().lower()

    # Check cache first
    if normalized_query in _intent_cache:
        logger.info(f"Cache hit for intent: '{normalized_query[:30]}...' -> {_intent_cache[normalized_query]}")
        return _intent_cache[normalized_query]

    try:
        start_time = time.perf_counter()
        prompt = INTENT_CLASSIFICATION_PROMPT.format(user_query=user_query)

        response = await _intent_call(prompt)

        intent = response.text.strip().lower()
        duration = time.perf_counter() - start_time

        if intent in ["visualization", "cs_tutor", "general"]:
            logger.info(f"LLM classified intent for '{user_query[:60]}...' as: {intent} (took {duration:.2f}s)")

            # Update cache (simple FIFO-ish pruning if it gets too big)
            if len(_intent_cache) >= MAX_CACHE_SIZE:
                oldest_key = next(iter(_intent_cache))
                del _intent_cache[oldest_key]

            _intent_cache[normalized_query] = intent
            return intent
        else:
            logger.warning(f"LLM returned an invalid intent classification: '{intent}'. Defaulting to 'general'.")
            return "general"

    except Exception as e:
        logger.error(f"Error during LLM intent classification: {e}. Defaulting to 'general'.")
        return "general"
