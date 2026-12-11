"""System Design Playground: the AI tutor's review of a run.

The browser simulates the design and decides pass or fail; this endpoint only
asks the tutor to explain those facts. Rate limited like the other model
calls, and cached, since the same run reviewed twice should cost one call.
"""

import hashlib
from collections import OrderedDict
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Request

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.rate_limit import check_rate_limit
from app.llm import gemini_integration
from app.schemas.playground_schemas import ReviewRequest

router = APIRouter()

_REVIEW_CACHE: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
REVIEW_CACHE_SIZE = 300


def reset_review_cache() -> None:
    """Clear the cache. Used by tests."""
    _REVIEW_CACHE.clear()


def _key(body: ReviewRequest) -> str:
    return hashlib.sha256(body.model_dump_json().encode()).hexdigest()


@router.post("/playground/review")
async def review_endpoint(
    body: ReviewRequest,
    request: Request,
    user: Optional[AuthenticatedUser] = Depends(get_current_user),
):
    """Review one playground run. Returns ``{summary, why, try_next, interview_tip, answer?}``."""
    key = _key(body)
    hit = _REVIEW_CACHE.get(key)
    if hit is not None:
        _REVIEW_CACHE.move_to_end(key)
        return hit

    check_rate_limit(request, user)
    try:
        result = await gemini_integration.review_design(body)
    except gemini_integration.GenerationError as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    data = result.model_dump(exclude_none=True)
    _REVIEW_CACHE[key] = data
    if len(_REVIEW_CACHE) > REVIEW_CACHE_SIZE:
        _REVIEW_CACHE.popitem(last=False)
    return data
