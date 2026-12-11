"""The prompt and fact sheet for reviewing a System Design Playground run.

The simulation runs in the browser and decides pass or fail. The tutor gets a
fact sheet built here from the typed request (never the raw JSON), and is told
to explain those facts, not to judge again or invent numbers.
"""

from typing import List

from app.schemas.playground_schemas import ReviewRequest

_POLICY = {
    "roundRobin": "round robin",
    "random": "random",
    "leastOutstanding": "least busy (fewest requests in progress)",
    "powerOfTwo": "best of two random servers",
}


def _ms(x: float) -> str:
    return f"{x / 1000:.1f} s" if x >= 1000 else f"{round(x)} ms"


def _pct(x: float, digits: int = 1) -> str:
    return f"{x * 100:.{digits}f}%"


def fact_sheet(req: ReviewRequest) -> str:
    """Turn a review request into the fixed text the tutor sees."""
    d, r, ch = req.design, req.results, req.challenge
    lines: List[str] = []

    if ch:
        lines += [
            f"CHALLENGE: {ch.title}",
            f"Situation: {ch.brief}",
            f"VERDICT: {'PASSED' if ch.passed else 'NOT PASSED'}",
            "Goals:",
            *[f"- {c.label}: {c.actual} (goal {c.target}) {'met' if c.ok else 'NOT met'}" for c in ch.checks],
            f"Hints the learner has seen: {ch.hints_seen} of {ch.hints_total}.",
            "The challenge fixes the traffic, the faults and the user timeout; the learner can change the rest.",
        ]
    else:
        lines.append("MODE: free sandbox, no goals.")

    faults = [
        d.faults.crash_app and "app server 1 crashes from 10 s to 20 s (health checks take 3 s to notice)",
        d.faults.slow_db and "the primary database runs 3x slower from 10 s to 20 s",
        d.faults.spike and "traffic doubles from 10 s to 15 s",
    ]
    cache = f"on, holds {d.cache.size} of 10,000 keys, evicts {d.cache.policy.upper()}" if d.cache.enabled else "off"
    none = "none (nothing succeeded)"
    lines += [
        "",
        "DESIGN (a 30 s run; the first 3 s are warm-up):",
        f"- Users: {d.users.rps} requests a second, {d.users.write_pct}% writes;"
        f" they give up after {_ms(d.users.timeout_ms)} and retry {d.users.retries} time(s) after a failure.",
        f"- Load balancer: {_POLICY[d.lb_policy]}.",
        f"- App servers: {d.app.servers}, each with {d.app.workers} workers"
        f" and {d.app.ms} ms of its own work per request."
        " A worker stays busy while it waits for the cache and database.",
        f"- Cache: {cache}. Reads try the cache first; misses go to the database.",
        f"- Database: a primary running {d.db.workers} queries at once, {d.db.ms} ms each,"
        f" plus {d.db.replicas} read replica(s)."
        " Writes go to the primary; reads are shared by the primary and replicas.",
        f"- Faults: {'; '.join(f for f in faults if f) or 'none'}.",
        f"- Machines used: {d.machines} (app servers + cache + primary + replicas; the load balancer is free).",
        "",
        "MEASURED (median of the runs):",
        f"- Median latency (p50): {_ms(r.p50_ms) if r.p50_ms > 0 else none}.",
        f"- p99 latency (the slowest 1% of successful requests): {_ms(r.p99_ms) if r.p99_ms > 0 else none}.",
        f"- Failed: {_pct(r.error_rate)} of requests ({r.timeouts} timed out,"
        f" {r.errors} got an error, {r.rejected} turned away).",
        f"- Successful requests a second: {round(r.goodput_rps)}.",
        f"- Retries: {_pct(r.retry_share, 0)} extra requests on top of the users' own.",
        f"- App servers: busiest one {_pct(r.app.util, 0)} busy, up to {round(r.app.max_queue)} requests waiting.",
        f"- Primary database: {_pct(r.db.util, 0)} busy, up to {round(r.db.max_queue)} requests waiting.",
        f"- Cache: {_pct(r.hit_rate, 0) + ' of reads answered by the cache' if r.hit_rate is not None else 'none'}.",
    ]
    if req.diagnosis:
        lines += ["", "THE PAGE'S OWN DIAGNOSIS:", *[f"- {line}" for line in req.diagnosis]]
    if req.question:
        lines += ["", f"THE LEARNER'S QUESTION: {req.question}"]
    return "\n".join(lines)
