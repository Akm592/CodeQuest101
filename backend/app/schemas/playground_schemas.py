"""The System Design Playground's AI review: what the browser sends, what the tutor returns.

The browser runs the simulation and decides pass or fail; the tutor only
explains those facts. So the request is typed and bounded (numbers in ranges,
short strings, few list items) rather than free text, and the backend turns
it into a fixed fact sheet for the prompt.
"""

from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

LbPolicy = Literal["roundRobin", "random", "leastOutstanding", "powerOfTwo"]
CachePolicy = Literal["lru", "lfu", "fifo"]


class UsersConfig(BaseModel):
    """Simulated users: traffic, writes, patience and retries."""

    rps: int = Field(ge=1, le=100_000)
    write_pct: int = Field(ge=0, le=100)
    timeout_ms: int = Field(ge=1, le=60_000)
    retries: int = Field(ge=0, le=10)


class AppConfig(BaseModel):
    """The app servers behind the load balancer."""

    servers: int = Field(ge=1, le=100)
    workers: int = Field(ge=1, le=1000)
    ms: int = Field(ge=1, le=10_000)


class CacheConfig(BaseModel):
    """The look-aside cache in front of the database."""

    enabled: bool
    size: int = Field(ge=0, le=1_000_000)
    policy: CachePolicy


class DbConfig(BaseModel):
    """The primary database and its read replicas."""

    workers: int = Field(ge=1, le=1000)
    ms: int = Field(ge=1, le=10_000)
    replicas: int = Field(ge=0, le=20)


class Faults(BaseModel):
    """What goes wrong during the run."""

    crash_app: bool = False
    slow_db: bool = False
    spike: bool = False


class Design(BaseModel):
    """The design the learner built."""

    users: UsersConfig
    lb_policy: LbPolicy
    app: AppConfig
    cache: CacheConfig
    db: DbConfig
    faults: Faults
    machines: int = Field(ge=1, le=1000)


BlockKind = Literal["client", "loadBalancer", "service", "cache", "queue"]


class CanvasBlock(BaseModel):
    """One block the learner placed on the canvas, with its settings and what the run measured there.

    Settings that don't apply to a block's kind are left out.
    """

    id: str = Field(max_length=60)
    label: str = Field(max_length=60)
    kind: BlockKind
    # Newer blocks arrive as the closest older kind, with this saying what they really are.
    variant: Optional[Literal["autoScaling", "serverless", "rateLimiter", "llm", "vectorDb", "cdn", "fileStore"]] = None
    min_servers: Optional[int] = Field(default=None, ge=1, le=100)
    max_servers: Optional[int] = Field(default=None, ge=1, le=100)
    target_util: Optional[float] = Field(default=None, ge=0, le=1)
    start_ms: Optional[int] = Field(default=None, ge=0, le=60_000)
    cold_ms: Optional[int] = Field(default=None, ge=0, le=60_000)
    limit_rps: Optional[int] = Field(default=None, ge=1, le=100_000)
    burst: Optional[int] = Field(default=None, ge=0, le=100_000)
    # LLM APIs, vector databases, and servers that ask an LLM.
    model: Optional[Literal["large", "small"]] = None
    requests_per_min: Optional[int] = Field(default=None, ge=1, le=1_000_000)
    output_per_min: Optional[int] = Field(default=None, ge=1, le=100_000_000)
    prompt_tokens: Optional[int] = Field(default=None, ge=0, le=1_000_000)
    answer_tokens: Optional[int] = Field(default=None, ge=1, le=100_000)
    llm_calls: Optional[int] = Field(default=None, ge=1, le=100)
    gb: Optional[int] = Field(default=None, ge=0, le=100_000)
    passages: Optional[int] = Field(default=None, ge=0, le=100)
    # Users who ask for files, CDNs and file storage.
    asks_files: Optional[bool] = None
    keep_s: Optional[int] = Field(default=None, ge=1, le=10_000_000)
    file_kb: Optional[int] = Field(default=None, ge=1, le=1_000_000)
    sent_mb: Optional[int] = Field(default=None, ge=0, le=10**9)
    # Services: ids of the blocks called through a circuit breaker, or that the answer can do without.
    breaker_to: List[str] = Field(default_factory=list, max_length=40)
    optional_to: List[str] = Field(default_factory=list, max_length=40)
    breaker_stopped: Optional[int] = Field(default=None, ge=0, le=10**9)
    # Challenges say which services play the app servers and which the database.
    role: Optional[Literal["app", "db"]] = None
    sends_to: List[str] = Field(default_factory=list, max_length=40)
    # Users.
    rps: Optional[int] = Field(default=None, ge=1, le=100_000)
    write_pct: Optional[int] = Field(default=None, ge=0, le=100)
    # The rate during a jump in traffic.
    jump_rps: Optional[int] = Field(default=None, ge=1, le=100_000)
    # Users, caches and queues make one call; None means the caller never gives up.
    timeout_ms: Optional[int] = Field(default=None, ge=1, le=60_000)
    retries: Optional[int] = Field(default=None, ge=0, le=10)
    # Load balancers.
    lb_policy: Optional[LbPolicy] = None
    # Services; for queues, workers are its consumers.
    workers: Optional[int] = Field(default=None, ge=1, le=1000)
    ms: Optional[int] = Field(default=None, ge=0, le=10_000)
    # Caches and queues.
    capacity: Optional[int] = Field(default=None, ge=0, le=1_000_000)
    cache_policy: Optional[CachePolicy] = None
    fault: Optional[Literal["crash", "slow"]] = None
    # Measured.
    util: Optional[float] = Field(default=None, ge=0, le=1.5)
    max_queue: Optional[float] = Field(default=None, ge=0, le=1e9)
    hit_rate: Optional[float] = Field(default=None, ge=0, le=1)
    failed: Optional[int] = Field(default=None, ge=0, le=10**9)
    throttled: Optional[int] = Field(default=None, ge=0, le=10**9)
    avg_servers: Optional[float] = Field(default=None, ge=0, le=100)
    cold_starts: Optional[int] = Field(default=None, ge=0, le=10**9)
    llm_served: Optional[int] = Field(default=None, ge=0, le=10**9)
    llm_refused: Optional[int] = Field(default=None, ge=0, le=10**9)

    @field_validator("sends_to", "breaker_to", "optional_to")
    @classmethod
    def _short_ids(cls, v: List[str]) -> List[str]:
        return [x[:60] for x in v]


class CanvasDesign(BaseModel):
    """A design drawn on the canvas: any blocks, connected any way."""

    blocks: List[CanvasBlock] = Field(min_length=1, max_length=40)
    machines: int = Field(ge=0, le=1000)


class TierResult(BaseModel):
    """How busy one tier was."""

    util: float = Field(ge=0, le=1.5)
    max_queue: float = Field(ge=0, le=1e9)


class Results(BaseModel):
    """What the simulation measured (medians over the runs)."""

    p50_ms: float = Field(ge=0, le=1e7)
    p99_ms: float = Field(ge=0, le=1e7)
    error_rate: float = Field(ge=0, le=1)
    # Turned away on purpose by a rate limiter; not part of error_rate.
    throttled_rate: Optional[float] = Field(default=None, ge=0, le=1)
    # Answered with a part left out; not part of error_rate.
    partial_rate: Optional[float] = Field(default=None, ge=0, le=1)
    timeouts: int = Field(ge=0, le=10**9)
    errors: int = Field(ge=0, le=10**9)
    rejected: int = Field(ge=0, le=10**9)
    goodput_rps: float = Field(ge=0, le=1e7)
    retry_share: float = Field(ge=0, le=100)
    hit_rate: Optional[float] = Field(default=None, ge=0, le=1)
    # The guided builder's two tiers. A canvas design reports each block instead.
    app: Optional[TierResult] = None
    db: Optional[TierResult] = None


class GoalCheck(BaseModel):
    """One goal and whether the run met it."""

    label: str = Field(max_length=60)
    ok: bool
    actual: str = Field(max_length=40)
    target: str = Field(max_length=40)


class ChallengeInfo(BaseModel):
    """The challenge being attempted, and the page's verdict."""

    id: str = Field(max_length=40)
    title: str = Field(max_length=120)
    brief: str = Field(max_length=500)
    passed: bool
    checks: List[GoalCheck] = Field(max_length=6)
    hints_seen: int = Field(ge=0, le=10)
    hints_total: int = Field(ge=0, le=10)


class ReviewRequest(BaseModel):
    """One run to review: a guided design, or one drawn on the canvas."""

    design: Optional[Design] = None
    canvas: Optional[CanvasDesign] = None
    results: Results
    challenge: Optional[ChallengeInfo] = None
    # The page's own plain-language diagnosis, computed from the same numbers.
    diagnosis: List[str] = Field(default_factory=list, max_length=8)
    question: Optional[str] = Field(default=None, max_length=400)

    @model_validator(mode="after")
    def _one_design(self) -> "ReviewRequest":
        if (self.design is None) == (self.canvas is None):
            raise ValueError("send either design or canvas")
        if self.design is not None and (self.results.app is None or self.results.db is None):
            raise ValueError("a guided design needs results for app and db")
        return self

    @field_validator("diagnosis")
    @classmethod
    def _short_lines(cls, v: List[str]) -> List[str]:
        return [line[:400] for line in v]

    @field_validator("question")
    @classmethod
    def _blank_is_none(cls, v: Optional[str]) -> Optional[str]:
        v = (v or "").strip()
        return v or None


def _clip(text: str, n: int) -> str:
    text = " ".join((text or "").split())
    return text if len(text) <= n else text[: n - 1].rstrip() + "…"


class ReviewResult(BaseModel):
    """The tutor's review. Lengths are trimmed rather than rejected, so a wordy answer still shows."""

    summary: str = Field(description="One or two sentences: what happened in this run and why, in plain words.")
    why: List[str] = Field(
        description="Two or three short points explaining the cause, each tied to a number from the facts."
    )
    try_next: str = Field(description="One concrete thing to change or try next, and what it should do to the numbers.")
    interview_tip: str = Field(description="One sentence on how to say this in a system design interview.")
    answer: Optional[str] = Field(default=None, description="The answer to the learner's question, if they asked one.")

    @field_validator("summary", "try_next", "interview_tip")
    @classmethod
    def _trim(cls, v: str) -> str:
        v = _clip(v, 500)
        if not v:
            raise ValueError("must not be empty")
        return v

    @field_validator("why")
    @classmethod
    def _trim_points(cls, v: List[str]) -> List[str]:
        points = [_clip(p, 400) for p in v if p and p.strip()][:4]
        if not points:
            raise ValueError("needs at least one point")
        return points

    @field_validator("answer")
    @classmethod
    def _trim_answer(cls, v: Optional[str]) -> Optional[str]:
        v = _clip(v or "", 900)
        return v or None
