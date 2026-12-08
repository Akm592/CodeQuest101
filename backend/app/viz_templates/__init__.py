"""Hand-built visuals for the concepts learners ask about most.

A template is a tested viz program for one concept (a transformer block,
backtracking, the CAP theorem...) that takes a few small, validated
parameters, so it can draw the learner's own example: their tokens, their
numbers, their cache size. When the planner recognises one, the backend
serves it instead of asking the model to write a program: it is instant,
correct by construction, and laid out to pass the app's layout check.

The browser can't tell the difference: a template arrives as an ordinary
TraceProgram and runs through the same Python worker, check and player.
"""

import json
import logging
from dataclasses import dataclass, field
from typing import Callable, Dict, List, Optional, Type

from pydantic import BaseModel, ValidationError

from app.schemas.visualization_schemas import CodeBlock, TraceProgram

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Template:
    """A ready-made visual: a tested viz program and the params it takes."""

    id: str
    #: When to use it, as the planner reads it.
    about: str
    params: Type[BaseModel]
    title: Callable[[BaseModel], str]
    summary: Callable[[BaseModel], str]
    code: List[str]
    #: The program after `import viz` and `P = {...}` (the validated params).
    body: str
    #: What each param means, for the planner: name -> description.
    param_notes: Dict[str, str] = field(default_factory=dict)
    #: Whether it already runs the learner's example with real values. Then a
    #: "trace a tiny example" follow-up would only repeat it, so none is offered.
    concrete: bool = False

    def read_params(self, raw: Dict[str, str]) -> BaseModel:
        """Read the params the planner gave, keeping each only if valid (else its default)."""
        given = {}
        for name, text in raw.items():
            if name not in self.params.model_fields:
                continue
            try:
                given[name] = json.loads(text)
            except (TypeError, ValueError):
                given[name] = text
        # Together first: a target is only valid next to the learner's own numbers.
        try:
            return self.params.model_validate(given)
        except ValidationError:
            pass
        values = {}
        for name, value in given.items():
            try:
                self.params.model_validate({name: value})
            except ValidationError:
                logger.info(f"Template {self.id}: ignoring {name}={value!r}")
                continue
            values[name] = value
        try:
            return self.params.model_validate(values)
        except ValidationError:
            # Each was fine alone but not together (e.g. a target no subset can reach): defaults.
            logger.info(f"Template {self.id}: params {values} don't fit together; using defaults")
            return self.params()

    def build(self, raw: Optional[Dict[str, str]] = None) -> TraceProgram:
        """Fill the program with the params, as the browser will run it."""
        p = self.read_params(raw or {})
        program = f"import viz\nP = {p.model_dump()!r}\n{self.body.strip()}\n"
        return TraceProgram(
            title=self.title(p),
            summary=self.summary(p),
            code=CodeBlock(language="text", lines=self.code),
            program=program,
        )


from app.viz_templates.catalog import ALL  # noqa: E402  (the catalog builds Templates)

TEMPLATES: Dict[str, Template] = {t.id: t for t in ALL}


def catalogue_text() -> str:
    """Describe the templates as the planner reads them."""
    lines = []
    for t in ALL:
        fields = t.params.model_fields
        params = "; ".join(
            f"{name} = {json.dumps(info.default)} ({t.param_notes.get(name, '')})".replace(" ()", "")
            for name, info in fields.items()
        )
        lines.append(f"- {t.id}: {t.about}" + (f" Params: {params}." if params else " No params."))
    return "\n".join(lines)
