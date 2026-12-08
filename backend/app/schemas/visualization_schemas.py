"""Visualization suggestions and scenes.

Two things replace the old "the model writes free-form JSON and we regex it out
of the answer" approach:

* A **suggestion** is a short, clickable offer shown under an answer: "Visualize
  the hash map lookup for [2,7,11,15]". Suggestions are cheap and are produced
  after every answer; nothing heavy is generated until one is clicked.
* A **scene** is the visualization itself: one or more data structures, the
  code being traced, and a list of steps. Each step carries the state of every
  structure, what to highlight, where the named pointers sit, the variables in
  scope, the code line being executed, and a full-sentence explanation.

Both are produced with Gemini's structured output (``response_schema``), so
the model is constrained to this shape rather than asked nicely in a prompt.
Gemini's schema subset has no free-form maps, which is why everything that
would naturally be a dict (hash map entries, variables, per-structure state) is
a list of objects instead.

The schema still cannot express cross-references ("this highlight names a
structure that exists"), so ``Scene`` checks those itself and the API retries
once with the error message if a generated scene fails.
"""

import math
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, PrivateAttr, model_validator

# The structure kinds the frontend can draw. Extend this and the frontend's
# renderer registry together.
StructureType = Literal[
    "array",       # boxes with indices; pointers and ranges sit on top
    "bars",        # numeric array drawn as bars, for sorting
    "hashmap",     # key -> value entries
    "set",         # unordered members
    "stack",       # items bottom -> top
    "queue",       # items front -> back
    "linked_list", # node values in list order
    "grid",        # 2-D matrix or DP table
    "variables",   # named scalars, shown as a watch list
    "graph",       # nodes and edges, laid out automatically (or at given x, y)
    "tree",        # rooted tree: each node names its parent
    "board",       # puzzle board: N-Queens, Sudoku, mazes, islands
    "diagram",     # concept boxes nested in regions, with labelled arrows
    "chart",       # numeric lines over a shared x axis
    "sequence",    # actors side by side, messages between them going down in time order
    "network",     # a neural network: layers of neurons, weighted connections
    "timeline",    # lanes over a time axis with spans on them: CPU scheduling, a cache's TTLs
]

HighlightRole = Literal[
    "current",   # the element being looked at right now
    "compare",   # elements being compared
    "swap",      # elements being swapped or removed
    "found",     # a match / part of the answer
    "visited",   # already processed
    "window",    # inside the current window or range
]

MAX_SCENE_STEPS = 40
MAX_ITEMS = 40


class Entry(BaseModel):
    """A key/value pair: a hash map entry or a builtin parameter."""

    key: str
    value: str


class GridRow(BaseModel):
    """One row of a grid."""

    cells: List[str]


GraphLayout = Literal["auto", "layered", "circle", "coords"]
ChartScale = Literal["linear", "log"]


class StructureSpec(BaseModel):
    """A data structure the scene draws."""

    id: str = Field(description="Short identifier, e.g. 'nums' or 'seen'.")
    type: StructureType
    label: str = Field(description="Caption shown above the structure, e.g. 'nums' or 'seen (value -> index)'.")
    directed: Optional[bool] = Field(default=None, description="graph: true when edges have a direction.")
    layout: Optional[GraphLayout] = Field(
        default=None,
        description="graph: 'auto' (default), 'layered' for DAGs and dependency orders, 'circle', "
        "or 'coords' when every node gives x and y (cities on a map).",
    )
    scale: Optional[ChartScale] = Field(
        default=None, description="chart: 'linear' (default) or 'log' when values span many orders of magnitude."
    )


class Node(BaseModel):
    """A graph or tree node."""

    id: str = Field(description="Unique within the structure, e.g. 'A' or '5'.")
    label: Optional[str] = Field(default=None, description="Text inside the node; defaults to the id.")
    value: Optional[str] = Field(
        default=None, description="Small badge next to the node, e.g. a distance '4' or a colour 'red'."
    )
    parent: Optional[str] = Field(default=None, description="tree: the parent's id; omit for the root.")
    side: Optional[Literal["left", "right"]] = Field(
        default=None, description="binary tree: which child of its parent this node is."
    )
    x: Optional[float] = Field(default=None, description="graph with layout 'coords': position, any scale.")
    y: Optional[float] = Field(default=None, description="graph with layout 'coords': position, any scale.")


class Edge(BaseModel):
    """A graph edge."""

    source: str = Field(description="A node id.")
    target: str = Field(description="A node id.")
    weight: Optional[str] = Field(default=None, description="Weight or cost label, e.g. '4'.")


class Span(BaseModel):
    """A bar on a timeline: something that happens on one lane from `start` to `end`."""

    lane: str = Field(description="One of the timeline's lanes (its `items`).")
    start: float
    end: float
    label: Optional[str] = Field(default=None, description="Text on the bar, e.g. 'P1' or 'key A cached'.")


class Series(BaseModel):
    """One line of a chart: a number per x value, in order (it may stop early)."""

    name: str = Field(description="Legend name, e.g. 'n^2'.")
    values: List[str] = Field(description="Numbers as strings, one per x value from the first.")


class StructureState(BaseModel):
    """The contents of one structure at one step. Use the field matching its type."""

    structure: str = Field(description="The id of a structure declared in `structures`.")
    items: Optional[List[str]] = Field(
        default=None,
        description="array/bars/set/linked_list: values in order. stack: bottom to top. queue: front to back.",
    )
    entries: Optional[List[Entry]] = Field(default=None, description="hashmap: key/value pairs.")
    rows: Optional[List[GridRow]] = Field(
        default=None,
        description="grid/board: rows of cells. board cells: '' empty, '#' wall, else the piece or digit.",
    )
    nodes: Optional[List[Node]] = Field(
        default=None,
        description="graph/tree: every node present now. diagram: every box; `parent` is the region it sits "
        "inside, `value` a short note under the label. sequence: the actors, left to right; `value` is the "
        "actor's state now (e.g. 'SYN_SENT'). network: each layer is a node with no parent "
        "(label 'Hidden (ReLU)'), each neuron a node whose `parent` is its layer, `value` its activation.",
    )
    edges: Optional[List[Edge]] = Field(
        default=None,
        description="graph: every edge present now. diagram: arrows; `weight` is the arrow's label. "
        "sequence: every message sent so far, oldest first (source == target for a step an actor does alone); "
        "`weight` is the message. network: connections between neurons, `weight` the number.",
    )
    series: Optional[List[Series]] = Field(
        default=None, description="chart: the lines. `items` holds the x-axis values."
    )
    spans: Optional[List[Span]] = Field(
        default=None, description="timeline: every span so far. `items` holds the lanes, top to bottom."
    )


class Highlight(BaseModel):
    """An element this step draws attention to."""

    structure: str
    target: str = Field(
        description="array/bars/stack/queue/linked_list/set: index as a string. "
        "hashmap: the key. grid/board: 'row,col'. graph/tree/diagram: a node or box id, or 'u->v' for an "
        "edge or arrow. chart: a line name, 'name@i' for one point, or an x index. "
        "sequence: an actor id, or '#i' for message i (from 0). network: a neuron or layer id, or 'u->v'. "
        "timeline: a lane, or '#i' for span i (from 0). "
        "variables: the variable name."
    )
    role: HighlightRole
    label: Optional[str] = Field(default=None, description="Optional tiny tag, e.g. 'target - 2'.")


class Pointer(BaseModel):
    """A named index drawn as an arrow on a structure."""

    name: str = Field(description="e.g. 'i', 'left', 'right', 'slow', 'fast'.")
    structure: str
    target: str = Field(description="Index as a string, 'row,col' for a grid or board, or a node id.")


class Variable(BaseModel):
    """A scalar the code tracks, shown in the watch list."""

    name: str
    value: str


class SceneStep(BaseModel):
    """One operation of the algorithm, with the full state after it."""

    title: str = Field(description="3-8 words naming what happens, e.g. 'Check the complement of 7'.")
    explanation: str = Field(
        description="1-3 full sentences: what happens in this step and WHY, in terms of the algorithm's idea."
    )
    code_line: Optional[int] = Field(default=None, description="1-based line in `code.lines` being executed.")
    states: List[StructureState] = Field(description="The full contents of every structure at this step.")
    highlights: List[Highlight] = Field(default_factory=list)
    pointers: List[Pointer] = Field(default_factory=list)
    variables: List[Variable] = Field(default_factory=list)


class CodeBlock(BaseModel):
    """The solution being traced."""

    language: str
    lines: List[str] = Field(description="The solution, one source line per entry, no line numbers.")


class Scene(BaseModel):
    """A complete step-by-step visualization."""

    title: str
    summary: str = Field(description="2-3 sentences: the approach and why it works.")
    structures: List[StructureSpec]
    code: Optional[CodeBlock] = None
    steps: List[SceneStep]

    # What _repair changed, for logging. Not part of the schema.
    _repairs: List[str] = PrivateAttr(default_factory=list)

    @model_validator(mode="after")
    def _repair(self) -> "Scene":
        """Fix the slips that can be fixed; fail only on what can't be drawn.

        The first version rejected a whole scene over any inconsistency: one
        highlight naming a misspelled structure, a code line one past the
        end, a 41st step. Those are exactly the slips a model makes on a big
        trace, and after one retry the user got "Couldn't build a valid
        visualization" for a scene that was 99% right. They are now repaired
        (and logged). Only problems with no sensible repair fail.
        """
        repairs = self._repairs
        if not self.structures:
            raise ValueError("a scene needs at least one structure")
        if not self.steps:
            raise ValueError("a scene needs at least one step")

        # Duplicate ids: keep the first declaration.
        seen_ids = set()
        unique = []
        for spec in self.structures:
            if spec.id in seen_ids:
                repairs.append(f"dropped duplicate structure '{spec.id}'")
                continue
            seen_ids.add(spec.id)
            unique.append(spec)
        self.structures = unique

        if len(self.steps) > MAX_SCENE_STEPS:
            repairs.append(f"truncated {len(self.steps)} steps to {MAX_SCENE_STEPS}")
            self.steps = self.steps[:MAX_SCENE_STEPS]
            last = self.steps[-1]
            last.explanation = last.explanation.rstrip() + " (The trace is cut short here to keep it readable.)"

        # Bars that hold text can't be drawn as bars, but can as an array.
        for spec in self.structures:
            if spec.type != "bars":
                continue
            for step in self.steps:
                for state in step.states:
                    if state.structure == spec.id and any(not _is_number(x) for x in state.items or []):
                        spec.type = "array"
                        repairs.append(f"bars '{spec.id}' hold non-numbers; drawn as an array")
                        break
                if spec.type != "bars":
                    break

        known = {s.id for s in self.structures}
        types = {s.id: s.type for s in self.structures}
        line_count = len(self.code.lines) if self.code else 0
        previous: dict = {}

        for n, step in enumerate(self.steps, start=1):
            if not step.explanation.strip():
                raise ValueError(f"step {n} has no explanation")

            if step.code_line is not None and not 1 <= step.code_line <= line_count:
                repairs.append(f"step {n}: dropped code line {step.code_line} (code has {line_count})")
                step.code_line = None

            for field in ("highlights", "pointers"):
                kept = [x for x in getattr(step, field) if x.structure in known]
                if len(kept) != len(getattr(step, field)):
                    repairs.append(f"step {n}: dropped {field} naming undeclared structures")
                setattr(step, field, kept)

            states = {}
            for state in step.states:
                if state.structure not in known:
                    repairs.append(f"step {n}: dropped state of undeclared '{state.structure}'")
                    continue
                if state.items is not None and len(state.items) > MAX_ITEMS:
                    repairs.append(f"step {n}: truncated '{state.structure}' to {MAX_ITEMS} items")
                    state.items = state.items[:MAX_ITEMS]
                _repair_nodes(types[state.structure], state, n, repairs)
                if _has_contents(types[state.structure], state):
                    states[state.structure] = state

            # A structure missing from a step (or given the wrong field) keeps
            # its contents from the step before. Only the first step has
            # nothing to fall back on.
            for spec in self.structures:
                if spec.type == "variables" or spec.id in states:
                    continue
                if spec.id not in previous:
                    raise ValueError(
                        f"step {n} gives no contents for {spec.type} '{spec.id}' "
                        f"({_FIELD_FOR.get(spec.type, 'items')} is required)"
                    )
                repairs.append(f"step {n}: carried '{spec.id}' over from the previous step")
                states[spec.id] = previous[spec.id].model_copy(deep=True)

            step.states = [states[s.id] for s in self.structures if s.id in states]
            previous = states
        return self


_FIELD_FOR = {
    "hashmap": "entries", "grid": "rows", "board": "rows", "graph": "nodes", "tree": "nodes",
    "diagram": "nodes", "chart": "series", "sequence": "nodes", "network": "nodes", "timeline": "spans",
}
MAX_NODES = 40
MAX_DIAGRAM_BOXES = 16
MAX_SERIES = 6
MAX_ACTORS = 6
MAX_MESSAGES = 20
MAX_LAYERS = 6
MAX_NEURONS = 8  # per layer
MAX_SPANS = 30


def _repair_nodes(kind: str, state: "StructureState", n: int, repairs: List[str]) -> None:
    """Drop duplicate nodes, edges between missing nodes, and parents that don't exist."""
    if kind == "chart":
        _repair_chart(state, n, repairs)
        return
    if kind == "sequence":
        _repair_sequence(state, n, repairs)
        return
    if kind == "network":
        _repair_network(state, n, repairs)
        return
    if kind == "timeline":
        _repair_timeline(state, n, repairs)
        return
    if kind not in ("graph", "tree", "diagram") or state.nodes is None:
        return
    limit = MAX_DIAGRAM_BOXES if kind == "diagram" else MAX_NODES
    if len(state.nodes) > limit:
        repairs.append(f"step {n}: truncated '{state.structure}' to {limit} nodes")
        state.nodes = state.nodes[:limit]
    seen: set = set()
    unique = []
    for node in state.nodes:
        if node.id in seen:
            repairs.append(f"step {n}: dropped duplicate node '{node.id}'")
            continue
        seen.add(node.id)
        unique.append(node)
    state.nodes = unique
    if kind in ("graph", "diagram"):
        kept = [e for e in state.edges or [] if e.source in seen and e.target in seen]
        if state.edges is not None and len(kept) != len(state.edges):
            repairs.append(f"step {n}: dropped edges of '{state.structure}' naming missing nodes")
        state.edges = kept
    if kind in ("tree", "diagram"):
        for node in state.nodes:
            if node.parent is not None and (node.parent not in seen or node.parent == node.id):
                repairs.append(f"step {n}: node '{node.id}' names a missing parent; drawn as a root")
                node.parent = None
        _break_parent_cycles(state, n, repairs)


def _repair_sequence(state: "StructureState", n: int, repairs: List[str]) -> None:
    """Cap the actors and messages; drop messages between actors that aren't there."""
    if state.nodes is None:
        return
    seen: set = set()
    actors = []
    for node in state.nodes:
        if node.id not in seen:
            seen.add(node.id)
            node.parent = None
            actors.append(node)
    if len(actors) > MAX_ACTORS:
        repairs.append(f"step {n}: kept the first {MAX_ACTORS} actors of '{state.structure}'")
        actors = actors[:MAX_ACTORS]
        seen = {a.id for a in actors}
    state.nodes = actors
    kept = [e for e in state.edges or [] if e.source in seen and e.target in seen]
    if state.edges is not None and len(kept) != len(state.edges):
        repairs.append(f"step {n}: dropped messages of '{state.structure}' naming missing actors")
    if len(kept) > MAX_MESSAGES:
        repairs.append(f"step {n}: kept the first {MAX_MESSAGES} messages of '{state.structure}'")
        kept = kept[:MAX_MESSAGES]
    state.edges = kept


def _repair_network(state: "StructureState", n: int, repairs: List[str]) -> None:
    """Layers are nodes without a parent, neurons name their layer; drop what fits neither."""
    if state.nodes is None:
        return
    layers, neurons, seen = [], [], set()
    for node in state.nodes:
        if node.id in seen:
            continue
        seen.add(node.id)
        (neurons if node.parent is not None else layers).append(node)
    if len(layers) > MAX_LAYERS:
        repairs.append(f"step {n}: kept the first {MAX_LAYERS} layers of '{state.structure}'")
        layers = layers[:MAX_LAYERS]
    layer_ids = {layer.id for layer in layers}
    count: dict = {}
    kept = []
    for neuron in neurons:
        if neuron.parent not in layer_ids:
            repairs.append(f"step {n}: dropped neuron '{neuron.id}': no layer '{neuron.parent}'")
            continue
        count[neuron.parent] = count.get(neuron.parent, 0) + 1
        if count[neuron.parent] > MAX_NEURONS:
            repairs.append(f"step {n}: layer '{neuron.parent}' keeps its first {MAX_NEURONS} neurons")
            continue
        kept.append(neuron)
    state.nodes = layers + kept
    ids = {neuron.id for neuron in kept}
    edges = [e for e in state.edges or [] if e.source in ids and e.target in ids]
    if state.edges is not None and len(edges) != len(state.edges):
        repairs.append(f"step {n}: dropped connections of '{state.structure}' naming missing neurons")
    state.edges = edges


def _repair_timeline(state: "StructureState", n: int, repairs: List[str]) -> None:
    """Spans need a known lane and a finite start before their end."""
    if state.spans is None:
        return
    if state.items is None:
        state.items = list(dict.fromkeys(span.lane for span in state.spans))
    kept = []
    for span in state.spans:
        if span.lane not in state.items or not (math.isfinite(span.start) and math.isfinite(span.end)):
            repairs.append(f"step {n}: dropped a span of '{state.structure}' on unknown lane '{span.lane}'")
            continue
        if span.end < span.start:
            span.start, span.end = span.end, span.start
        kept.append(span)
    if len(kept) > MAX_SPANS:
        repairs.append(f"step {n}: kept the first {MAX_SPANS} spans of '{state.structure}'")
        kept = kept[:MAX_SPANS]
    state.spans = kept


def _break_parent_cycles(state: "StructureState", n: int, repairs: List[str]) -> None:
    """Draw a node that is (through others) its own ancestor as a root instead."""
    parent = {node.id: node.parent for node in state.nodes or []}
    for node in state.nodes or []:
        seen = {node.id}
        up = node.parent
        while up is not None:
            if up in seen:
                repairs.append(f"step {n}: '{node.id}' is inside itself; drawn at the top level")
                node.parent = None
                parent[node.id] = None
                break
            seen.add(up)
            up = parent.get(up)


def _repair_chart(state: "StructureState", n: int, repairs: List[str]) -> None:
    """Cap the axis and the lines; drop lines that hold anything but finite numbers."""
    if state.series is None:
        return
    if state.items is None:
        state.items = [str(i + 1) for i in range(max((len(s.values) for s in state.series), default=0))]
        repairs.append(f"step {n}: chart '{state.structure}' had no x values; numbered them")
    if len(state.items) > MAX_ITEMS:
        state.items = state.items[:MAX_ITEMS]
        repairs.append(f"step {n}: truncated '{state.structure}' to {MAX_ITEMS} x values")
    kept = []
    for series in state.series[:MAX_SERIES]:
        if not all(_is_finite(v) for v in series.values):
            repairs.append(f"step {n}: dropped line '{series.name}' of '{state.structure}': not all numbers")
            continue
        if len(series.values) > len(state.items):
            series.values = series.values[: len(state.items)]
            repairs.append(f"step {n}: cut line '{series.name}' to the x axis")
        kept.append(series)
    if len(state.series) > MAX_SERIES:
        repairs.append(f"step {n}: kept the first {MAX_SERIES} lines of '{state.structure}'")
    state.series = kept


def _is_finite(value: str) -> bool:
    try:
        return math.isfinite(float(value))
    except ValueError:
        return False


def _is_number(value: str) -> bool:
    try:
        float(value)
        return True
    except ValueError:
        return False


def _has_contents(kind: str, state: "StructureState") -> bool:
    if kind == "variables":
        return True
    if kind == "hashmap":
        return state.entries is not None
    if kind in ("grid", "board"):
        return state.rows is not None
    if kind in ("graph", "tree", "diagram", "sequence", "network"):
        return state.nodes is not None
    if kind == "timeline":
        return state.spans is not None
    if kind == "chart":
        return state.series is not None
    return state.items is not None


class SceneResult(BaseModel):
    """Either a scene, or a reason why this can't be traced faithfully."""

    feasible: bool = Field(
        description="False when the problem cannot be traced faithfully step by step on a small input."
    )
    reason: str = Field(
        default="",
        description="When not feasible: one sentence saying why, addressed to the learner.",
    )
    scene: Optional[Scene] = None

    @model_validator(mode="after")
    def _scene_when_feasible(self) -> "SceneResult":
        if self.feasible and self.scene is None:
            raise ValueError("a feasible result needs a scene")
        if not self.feasible and not self.reason.strip():
            self.reason = "This one doesn't break down into clear steps on a small example."
        return self


VisualMode = Literal["concept", "trace", "none"]
VisualArea = Literal["algorithms", "ml", "systems", "math"]
MAX_BEATS = 12


class TemplateParam(BaseModel):
    """One parameter of a ready-made visual, its value written as JSON."""

    name: str
    value: str


class VisualPlan(BaseModel):
    """What to show for a "Visualize this" click, decided before anything is built.

    Planning first, on a fast model, keeps the expensive call on one clear
    idea: draw the mechanism (concept), run a tiny instance (trace), or
    nothing. The scene or program prompt then builds what the plan describes.
    """

    mode: VisualMode = Field(
        description="concept: draw the mechanism; trace: run one tiny instance; none: nothing to draw."
    )
    area: Optional[VisualArea] = None
    reason: str = Field(default="", description="mode none: one sentence to the learner saying why.")
    idea: str = Field(default="", description="One sentence: what the learner should SEE.")
    example: str = Field(default="", description="The tiny concrete example to draw.")
    beats: List[str] = Field(default_factory=list, description="4-10 short lines, one per step, in order.")
    structures: List[StructureType] = Field(default_factory=list, description="The structures to draw with.")
    template: str = Field(default="", description="The id of a ready-made visual that fits, or empty.")
    params: List["TemplateParam"] = Field(
        default_factory=list, description="For a template: values from the learner's example, as JSON."
    )
    follow_up: Optional["TraceRequest"] = Field(
        default=None,
        description="mode concept: one tiny concrete case to trace next, step by step with real values; "
        "null when no run would teach more than the picture.",
    )

    @model_validator(mode="after")
    def _usable(self) -> "VisualPlan":
        if self.mode == "none":
            if not self.reason.strip():
                self.reason = "There isn't a picture that would make this clearer."
            return self
        if not self.idea.strip():
            raise ValueError("a plan needs the idea to make visible")
        self.beats = [b.strip() for b in self.beats if b.strip()][:MAX_BEATS]
        if self.follow_up is not None and (self.mode != "concept" or not self.follow_up.complete()):
            self.follow_up = None  # a trace has nothing further to trace
        return self

    def as_text(self) -> str:
        """Render the plan as the scene and program prompts read it."""
        lines = [f"Visual plan (mode: {self.mode}):", f"- Idea to make visible: {self.idea}"]
        if self.example:
            lines.append(f"- Example: {self.example}")
        if self.structures:
            lines.append(f"- Draw with: {', '.join(self.structures)}")
        if self.beats:
            lines.append("- Beats, one step each:")
            lines += [f"  {i}. {beat}" for i, beat in enumerate(self.beats, start=1)]
        return "\n".join(lines)


class TraceRequest(BaseModel):
    """A specific trace. Sent by suggestions saved before the single "Visualize this" button."""

    problem: str = Field(description="The problem or algorithm, e.g. 'Two Sum'.")
    input: str = Field(description="Concrete small input, e.g. 'nums = [2,7,11,15], target = 9'.")
    approach: str = Field(description="The approach to trace, e.g. 'one-pass hash map of complements'.")

    def complete(self) -> bool:
        """Whether every part is given (a follow-up with a blank part can't be traced)."""
        return all(part.strip() for part in (self.problem, self.input, self.approach))


VisualPlan.model_rebuild()  # its follow_up refers to TraceRequest, defined below it


class Suggestion(BaseModel):
    """A visualization offered under an answer."""

    title: str
    # "context": trace whatever the conversation is about, chosen on click.
    # "trace": a specific request, from suggestions saved by the first version.
    # "page": a link to one of the site's own visualizers or articles.
    kind: Literal["context", "trace", "page"]
    trace: Optional[TraceRequest] = None
    path: Optional[str] = None

    @model_validator(mode="after")
    def _matches_kind(self) -> "Suggestion":
        if self.kind == "trace" and self.trace is None:
            raise ValueError("a trace suggestion needs `trace`")
        if self.kind == "page" and not (self.path or "").startswith("/"):
            raise ValueError("a page suggestion needs a site path")
        return self


CONTEXT_SUGGESTION = Suggestion(title="Visualize this with an example", kind="context")


class VisualizeRequest(BaseModel):
    """Body of POST /chat/visualize."""

    # The question and answer the button sits under: the scene traces the same
    # solution the user just read, on an example drawn from it.
    context: str = Field(min_length=1, max_length=12000)
    trace: Optional[TraceRequest] = None


# ---------------------------------------------------------------------------
# Traced programs
# ---------------------------------------------------------------------------
#
# Instead of typing every state of every step, the model writes a short Python
# program that runs the algorithm with the `viz` tracing library; the browser
# runs it (Pyodide, in a worker) and the states come from the real run. See
# frontend/src/lib/scene/trace/viz.py.


class TraceProgram(BaseModel):
    """A program that, when run, records the scene's structures and steps."""

    title: str = Field(description="Scene title, e.g. 'Dijkstra from A on a 4-node graph'.")
    summary: str = Field(description="2-3 sentences: the example, the approach and why it works.")
    code: CodeBlock = Field(description="The solution shown to the learner; `line=` in viz.step refers to it.")
    program: str = Field(description="Python using `import viz` that runs the solution on the example.")

    @model_validator(mode="after")
    def _program_runs(self) -> "TraceProgram":
        # Imported here: app.llm imports this module.
        from app.llm.program_check import problem

        refused = problem(self.program)
        if refused is not None:
            raise ValueError(f"program: {refused}")
        if not self.code.lines:
            raise ValueError("code: give the solution's lines")
        return self


class ProgramResult(BaseModel):
    """Either a trace program, or a reason why this can't be traced faithfully."""

    feasible: bool = Field(
        description="False when the problem cannot be traced faithfully step by step on a small input."
    )
    reason: str = Field(
        default="",
        description="When not feasible: one sentence saying why, addressed to the learner.",
    )
    trace: Optional[TraceProgram] = None

    @model_validator(mode="after")
    def _trace_when_feasible(self) -> "ProgramResult":
        if self.feasible and self.trace is None:
            raise ValueError("a feasible result needs a trace")
        if not self.feasible and not self.reason.strip():
            self.reason = "This one doesn't break down into clear steps on a small example."
        return self



class _FollowUp(BaseModel):
    # Not part of what the model writes: the plan's tiny case to trace after a
    # concept picture, added to the reply by the backend.
    follow_up: Optional[TraceRequest] = None


class SceneReply(SceneResult, _FollowUp):
    """What /chat/visualize returns: the model's result plus the follow-up."""


class ProgramReply(ProgramResult, _FollowUp):
    """What /chat/visualize/program returns: the model's result plus the follow-up."""

class RepairRequest(BaseModel):
    """Body of POST /chat/visualize/repair: a program the browser ran, and how it failed."""

    context: str = Field(min_length=1, max_length=12000)
    trace: TraceProgram
    error: str = Field(min_length=1, max_length=2000)
