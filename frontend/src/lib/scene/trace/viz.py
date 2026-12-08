"""viz: turn a real run of a Python program into a CodeQuest scene.

The model writes a short program that runs the algorithm on a small example.
The program registers its data structures with this module, then calls
``viz.step(...)`` at each meaningful operation. Each step records the *actual*
contents of every registered structure at that moment, so the states the
learner sees are correct by construction: nothing is typed in by hand.

    import viz
    nums = viz.array("nums", [2, 7, 11, 15])
    seen = viz.hashmap("seen", {})
    for i, x in enumerate(nums):
        need = 9 - x
        viz.step(f"Look at {x}", f"We need {need}.", line=3,
                 hl=[(nums, i, "current")], pointers={"i": (nums, i)},
                 vars={"need": need})
        ...

Registering returns the same object, so the program mutates ordinary lists,
dicts and sets. Mutate them in place: rebinding the name (``nums = nums[1:]``)
leaves the old object registered. To show a value that is rebuilt or rebound,
register a zero-argument function instead: ``viz.array("window", lambda:
nums[lo:hi + 1])``.

This file is the single copy. The browser loads it into Pyodide (see
runner.ts); the backend's tests and eval import it from here.
"""

import ast as _ast
import builtins as _builtins
import heapq as _heapq
import json as _json
import sys as _sys
import traceback as _traceback

MAX_STEPS = 40
MAX_ITEMS = 40
MAX_NODES = 40
MAX_TEXT = 400
MAX_DIAGRAM_BOXES = 16
MAX_SERIES = 6
MAX_ACTORS = 6
MAX_MESSAGES = 20
MAX_LAYERS = 6
MAX_NEURONS = 8
MAX_SPANS = 30
INF = float("inf")
ROLES = ("current", "compare", "swap", "found", "visited", "window")


class VizError(Exception):
    """A mistake in how the program uses viz. The message says how to fix it."""


# ---------------------------------------------------------------------------
# Values
# ---------------------------------------------------------------------------


def fmt(value) -> str:
    """How a value is written in a cell: short, and the same for equal values."""
    if value is None:
        return "None"
    if isinstance(value, bool):
        return "True" if value else "False"
    if isinstance(value, float):
        if value == float("inf"):
            return "∞"
        if value == float("-inf"):
            return "-∞"
        if value != value:
            return "NaN"
        return repr(round(value, 4))
    if isinstance(value, str):
        return value[:40]
    if isinstance(value, tuple):
        return "(" + ", ".join(fmt(v) for v in value) + ")"
    if isinstance(value, list):
        return ("[" + ", ".join(fmt(v) for v in value) + "]")[:40]
    if isinstance(value, (set, frozenset)):
        return ("{" + ", ".join(sorted(fmt(v) for v in value)) + "}")[:40]
    if isinstance(value, dict):
        return ("{" + ", ".join(f"{fmt(k)}: {fmt(v)}" for k, v in value.items()) + "}")[:40]
    for attr in ("val", "value", "data"):
        if hasattr(value, attr) and not callable(getattr(value, attr)):
            return fmt(getattr(value, attr))
    return str(value)[:40]


def _text(value) -> str:
    text = str(value).strip()
    if len(text) > MAX_TEXT:
        text = text[: MAX_TEXT - 1] + "…"
    return text


# ---------------------------------------------------------------------------
# Graph and tree containers
# ---------------------------------------------------------------------------


class Graph:
    """Nodes and (optionally weighted) edges. Node ids may be strings or numbers."""

    def __init__(self, nodes=(), edges=(), directed=False, coords=None):
        self.directed = bool(directed)
        self._nodes = {}
        self._edges = []
        if isinstance(nodes, dict):
            # An adjacency map: {u: [v, ...]} or {u: [(v, w), ...]}.
            for u in nodes:
                self.add_node(u)
            for u, targets in nodes.items():
                for t in targets:
                    v, w = (t[0], t[1]) if isinstance(t, (tuple, list)) else (t, None)
                    if not self.has_edge(u, v):
                        self.add_edge(u, v, w)
        else:
            for u in nodes:
                self.add_node(u)
        for e in edges:
            if len(e) not in (2, 3):
                raise VizError(f"an edge is (u, v) or (u, v, weight), not {e!r}")
            self.add_edge(*e)
        for u, (x, y) in (coords or {}).items():
            self._node(u)["x"], self._node(u)["y"] = float(x), float(y)

    def _node(self, u):
        if u not in self._nodes:
            raise VizError(f"graph has no node {u!r} (nodes: {', '.join(map(fmt, self._nodes))})")
        return self._nodes[u]

    @property
    def nodes(self):
        return list(self._nodes)

    @property
    def edges(self):
        return [tuple(e) for e in self._edges]

    def add_node(self, u, label=None, value=None, x=None, y=None):
        if u not in self._nodes:
            self._nodes[u] = {"label": label, "value": value, "x": x, "y": y}
        return u

    def remove_node(self, u):
        self._node(u)
        del self._nodes[u]
        self._edges = [e for e in self._edges if e[0] != u and e[1] != u]

    def add_edge(self, u, v, weight=None):
        self.add_node(u)
        self.add_node(v)
        self._edges.append([u, v, weight])

    def remove_edge(self, u, v):
        e = self._find(u, v)
        if e is None:
            raise VizError(f"graph has no edge {fmt(u)}->{fmt(v)}")
        self._edges.remove(e)

    def _find(self, u, v):
        for e in self._edges:
            if (e[0], e[1]) == (u, v) or (not self.directed and (e[1], e[0]) == (u, v)):
                return e
        return None

    def has_edge(self, u, v):
        return self._find(u, v) is not None

    def weight(self, u, v):
        e = self._find(u, v)
        if e is None:
            raise VizError(f"graph has no edge {fmt(u)}->{fmt(v)}")
        return e[2]

    def neighbors(self, u):
        """[(v, weight), ...] in the order the edges were added."""
        self._node(u)
        out = []
        for a, b, w in self._edges:
            if a == u:
                out.append((b, w))
            elif not self.directed and b == u:
                out.append((a, w))
        return out

    def set_value(self, u, value):
        """The badge beside a node (a distance, a colour); None clears it."""
        self._node(u)["value"] = value

    def set_label(self, u, label):
        self._node(u)["label"] = label

    def value(self, u):
        return self._node(u)["value"]


class Tree:
    """A rooted tree built node by node: BSTs, tries, recursion trees."""

    def __init__(self):
        self._nodes = {}

    def add(self, id, label=None, parent=None, side=None, value=None):
        if id in self._nodes:
            raise VizError(f"tree already has a node {id!r}; ids must be unique (use a counter)")
        if parent is not None and parent not in self._nodes:
            raise VizError(f"tree has no parent node {parent!r} for {id!r}; add the parent first")
        if side not in (None, "left", "right"):
            raise VizError("side is 'left', 'right' or None")
        self._nodes[id] = {"label": label, "parent": parent, "side": side, "value": value}
        return id

    def _node(self, id):
        if id not in self._nodes:
            raise VizError(f"tree has no node {id!r}")
        return self._nodes[id]

    def remove(self, id):
        """Remove a node and everything below it."""
        self._node(id)
        doomed = {id}
        changed = True
        while changed:
            changed = False
            for k, n in self._nodes.items():
                if k not in doomed and n["parent"] in doomed:
                    doomed.add(k)
                    changed = True
        for k in doomed:
            del self._nodes[k]

    def set_value(self, id, value):
        self._node(id)["value"] = value

    def set_label(self, id, label):
        self._node(id)["label"] = label

    def children(self, id):
        return [k for k, n in self._nodes.items() if n["parent"] == id]

    @property
    def nodes(self):
        return list(self._nodes)


class Diagram:
    """Labelled boxes, regions that hold boxes, and arrows between them.

    For ideas rather than data: how P, NP and NP-complete nest, which problem
    reduces to which, the parts of a system. Positions are computed by the app.
    """

    def __init__(self):
        self._nodes = {}
        self._arrows = []

    def box(self, id, label=None, inside=None, note=None):
        """A box, optionally inside a region (any box that others are put inside)."""
        if id in self._nodes:
            raise VizError(f"diagram already has a box {id!r}; ids must be unique")
        if inside is not None and inside not in self._nodes:
            raise VizError(f"diagram has no region {inside!r} for {id!r}; add the region first")
        self._nodes[id] = {"label": label, "parent": inside, "note": note}
        return id

    region = box

    def _node(self, id):
        if id not in self._nodes:
            raise VizError(f"diagram has no box {id!r} (boxes: {', '.join(map(fmt, self._nodes))})")
        return self._nodes[id]

    def arrow(self, a, b, label=None):
        """An arrow from a to b, e.g. a reduction, with an optional label."""
        self._node(a)
        self._node(b)
        if a == b:
            raise VizError("an arrow needs two different boxes")
        if self.has_arrow(a, b):
            raise VizError(f"diagram already has an arrow {fmt(a)}->{fmt(b)}")
        self._arrows.append([a, b, label])

    def has_arrow(self, a, b):
        return any(x == a and y == b for x, y, _ in self._arrows)

    def remove_arrow(self, a, b):
        if not self.has_arrow(a, b):
            raise VizError(f"diagram has no arrow {fmt(a)}->{fmt(b)}")
        self._arrows = [e for e in self._arrows if not (e[0] == a and e[1] == b)]

    def remove(self, id):
        """Remove a box, everything inside it, and every arrow touching them."""
        self._node(id)
        doomed = {id}
        changed = True
        while changed:
            changed = False
            for k, n in self._nodes.items():
                if k not in doomed and n["parent"] in doomed:
                    doomed.add(k)
                    changed = True
        for k in doomed:
            del self._nodes[k]
        self._arrows = [e for e in self._arrows if e[0] not in doomed and e[1] not in doomed]

    def set_note(self, id, note):
        """The small text under a box's label; None clears it."""
        self._node(id)["note"] = note

    def set_label(self, id, label):
        self._node(id)["label"] = label

    @property
    def boxes(self):
        return list(self._nodes)

    @property
    def arrows(self):
        return [tuple(e) for e in self._arrows]


class Chart:
    """Lines over a shared x axis: how running times grow, a value over time."""

    def __init__(self, x=()):
        self.x = list(x)
        self._series = {}

    def line(self, name, values=()):
        """Set a whole line (it may be shorter than x and grow with point())."""
        self._series[name] = list(values)
        return self._series[name]

    def point(self, name, value):
        """Append the next value of a line, creating it if needed."""
        self._series.setdefault(name, []).append(value)

    def add_x(self, value):
        """Extend the x axis by one value."""
        self.x.append(value)

    def remove(self, name):
        if name not in self._series:
            raise VizError(f"chart has no line {name!r}")
        del self._series[name]

    @property
    def names(self):
        return list(self._series)


class Sequence:
    """Actors side by side, and the messages they send each other, in time order.

    For protocols and conversations: a TCP handshake, an HTTP request through
    a load balancer, a client asking a cache before the database, two-phase
    commit. Each actor has a lifeline; each send() adds the next message below
    the last, so the order of events reads top to bottom.
    """

    def __init__(self, actors=()):
        self._actors = {}
        self._messages = []
        for a in actors:
            self.actor(a)

    def actor(self, id, label=None, state=None):
        """An actor (a lifeline), placed to the right of the others."""
        if id in self._actors:
            raise VizError(f"sequence already has an actor {id!r}")
        self._actors[id] = {"label": label, "state": state}
        return id

    def _actor(self, id):
        if id not in self._actors:
            raise VizError(f"sequence has no actor {id!r} (actors: {', '.join(map(fmt, self._actors))})")
        return self._actors[id]

    def send(self, a, b, label=None):
        """A message from a to b (a == b: something a does alone). Returns its index, for highlights."""
        self._actor(a)
        self._actor(b)
        self._messages.append([a, b, label])
        return len(self._messages) - 1

    def set_state(self, id, state):
        """The actor's state, shown under its name (e.g. "SYN_SENT"); None clears it."""
        self._actor(id)["state"] = state

    def set_label(self, id, label):
        self._actor(id)["label"] = label

    @property
    def actors(self):
        return list(self._actors)

    @property
    def messages(self):
        return [tuple(m) for m in self._messages]


class Network:
    """A neural network: layers of neurons and the weighted connections between them.

    Neuron (l, i) is neuron i of layer l. Values are activations; weights are
    numbers on the connections, drawn thicker the larger they are.
    """

    def __init__(self, sizes, names=None, dense=True):
        sizes = list(sizes)
        if not sizes or any(isinstance(k, bool) or not isinstance(k, int) or k < 1 for k in sizes):
            raise VizError("network sizes are positive ints, one per layer: [2, 3, 1]")
        if len(sizes) > MAX_LAYERS:
            raise VizError(f"network has {len(sizes)} layers; keep it to {MAX_LAYERS}")
        if max(sizes) > MAX_NEURONS:
            raise VizError(f"a network layer has {max(sizes)} neurons; keep it to {MAX_NEURONS}")
        names = list(names) if names is not None else [None] * len(sizes)
        if len(names) != len(sizes):
            raise VizError(f"network has {len(sizes)} layers but {len(names)} names")
        self.sizes = sizes
        self.names = names
        self._values = {}
        self._labels = {}
        self._weights = {}  # ((l, i), (m, j)) -> weight or None
        if dense:
            for l in range(len(sizes) - 1):
                for i in range(sizes[l]):
                    for j in range(sizes[l + 1]):
                        self._weights[((l, i), (l + 1, j))] = None

    def _check(self, l, i):
        if not (isinstance(l, int) and 0 <= l < len(self.sizes) and isinstance(i, int) and 0 <= i < self.sizes[l]):
            raise VizError(f"network has no neuron ({l!r}, {i!r}); layer sizes are {self.sizes}")
        return (l, i)

    def set_value(self, l, i, value):
        """The neuron's activation, shown inside it; None clears it."""
        self._values[self._check(l, i)] = value

    def value(self, l, i):
        return self._values.get(self._check(l, i))

    def set_label(self, l, i, label):
        """A name under the neuron ("x1", "h2", "y")."""
        self._labels[self._check(l, i)] = label

    def set_weight(self, l, i, j, weight):
        """The weight from neuron i of layer l to neuron j of layer l + 1 (connecting them if needed)."""
        self._weights[(self._check(l, i), self._check(l + 1, j))] = weight

    def weight(self, l, i, j):
        return self._weights.get((self._check(l, i), self._check(l + 1, j)))

    def connect(self, a, b, weight=None):
        """Connect any two neurons, given as (layer, index) pairs."""
        self._weights[(self._check(*a), self._check(*b))] = weight

    def disconnect(self, a, b):
        key = (self._check(*a), self._check(*b))
        if key not in self._weights:
            raise VizError(f"network has no connection {a} -> {b}")
        del self._weights[key]

    def has(self, a, b):
        return (tuple(a), tuple(b)) in self._weights


class Timeline:
    """Lanes over a time axis, with spans on them: who runs when, what is cached until when."""

    def __init__(self, lanes=()):
        self.lanes = []
        self._spans = []
        for lane in lanes:
            self.lane(lane)

    def lane(self, name):
        """Add a lane below the others."""
        if name in self.lanes:
            raise VizError(f"timeline already has a lane {name!r}")
        self.lanes.append(name)
        return name

    def span(self, lane, start, end, label=None):
        """Something on `lane` from `start` to `end`. Returns its index, for highlights."""
        if lane not in self.lanes:
            raise VizError(f"timeline has no lane {lane!r} (lanes: {', '.join(map(fmt, self.lanes))})")
        for v in (start, end):
            if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v or v in (INF, -INF):
                raise VizError(f"a span's start and end are finite numbers, not {v!r}")
        if end < start:
            raise VizError(f"a span ends ({end}) before it starts ({start})")
        self._spans.append([lane, start, end, label])
        return len(self._spans) - 1

    def extend(self, index, end):
        """Move a span's end, e.g. while a process keeps running."""
        if not (isinstance(index, int) and -len(self._spans) <= index < len(self._spans)):
            raise VizError(f"timeline has no span {index!r}")
        if end < self._spans[index][1]:
            raise VizError(f"a span ends ({end}) before it starts ({self._spans[index][1]})")
        self._spans[index][2] = end

    @property
    def spans(self):
        return [tuple(x) for x in self._spans]


class Heap:
    """A min-heap (priority queue), shown smallest first."""

    def __init__(self, items=()):
        self._items = list(items)
        _heapq.heapify(self._items)

    def push(self, item):
        _heapq.heappush(self._items, item)

    def pop(self):
        if not self._items:
            raise VizError("pop from an empty heap")
        return _heapq.heappop(self._items)

    def peek(self):
        return self._items[0]

    def __len__(self):
        return len(self._items)

    def __bool__(self):
        return bool(self._items)

    def __iter__(self):
        return iter(sorted(self._items))

    def __contains__(self, item):
        return item in self._items


# ---------------------------------------------------------------------------
# The recorder
# ---------------------------------------------------------------------------


class _Structure:
    def __init__(self, sid, kind, label, source, **spec):
        self.id = sid
        self.kind = kind
        self.label = label or sid
        self.source = source
        self.spec = spec
        self.first_step = len(_steps)
        self.order = []  # set: members in first-seen order, so they don't jump around
        self.objects = []  # linked_list / object tree: the node objects of the last snapshot
        self.object_ids = {}  # object tree: id(node) -> stable node id

    def current(self):
        if callable(self.source) and not isinstance(self.source, (Graph, Tree, Heap, type)):
            return self.source()
        return self.source

    # -- contents ---------------------------------------------------------

    def snapshot(self):
        value = self.current()
        k = self.kind
        if k in ("array", "bars", "stack", "queue"):
            return {"items": self._items(value)}
        if k == "set":
            members = list(value)
            for m in members:
                if m not in self.order:
                    self.order.append(m)
            return {"items": self._cap([fmt(m) for m in self.order if m in value])}
        if k == "hashmap":
            if not isinstance(value, dict):
                raise VizError(f"hashmap '{self.id}' must be a dict, not {type(value).__name__}")
            entries = [{"key": fmt(a), "value": fmt(b)} for a, b in value.items()]
            return {"entries": self._cap(entries)}
        if k == "linked_list":
            return {"items": self._linked(value)}
        if k in ("grid", "board"):
            return {"rows": self._rows(value)}
        if k == "graph":
            return self._graph(value)
        if k == "tree":
            return self._tree(value)
        if k == "diagram":
            return self._diagram(value)
        if k == "chart":
            return self._chart(value)
        if k == "sequence":
            return self._sequence(value)
        if k == "network":
            return self._network(value)
        if k == "timeline":
            return self._timeline(value)
        raise VizError(f"unknown structure type {k!r}")

    def _cap(self, items):
        if len(items) > MAX_ITEMS:
            raise VizError(f"'{self.id}' has {len(items)} entries; keep it to {MAX_ITEMS} (use a smaller example)")
        return items

    def _items(self, value):
        if isinstance(value, (str, list, tuple, Heap)) or hasattr(value, "__iter__"):
            items = [fmt(v) for v in value]
        else:
            raise VizError(f"'{self.id}' must be a list (or string), not {type(value).__name__}")
        if self.kind == "bars":
            for v in value:
                if isinstance(v, bool) or not isinstance(v, (int, float)):
                    raise VizError(f"bars '{self.id}' must hold numbers, found {v!r}; use viz.array instead")
        return self._cap(items)

    def _linked(self, value):
        if value is None:
            self.objects = []
            return []
        if isinstance(value, (list, tuple)):
            self.objects = list(value)
            return self._cap([fmt(v) for v in value])
        nodes, seen, node = [], set(), value
        while node is not None and id(node) not in seen:
            if not hasattr(node, "next"):
                raise VizError(f"linked_list '{self.id}': a node needs a .next attribute")
            seen.add(id(node))
            nodes.append(node)
            node = node.next
        self.objects = nodes
        return self._cap([fmt(n) for n in nodes])

    def _rows(self, value):
        rows = []
        for row in value:
            cells = list(row)
            rows.append({"cells": ["" if c is None else fmt(c) for c in cells]})
        if len(rows) > 20 or any(len(r["cells"]) > 20 for r in rows):
            raise VizError(f"'{self.id}' is larger than 20x20; use a smaller example")
        return rows

    def _graph(self, g):
        if not isinstance(g, Graph):
            raise VizError(f"graph '{self.id}' must be made with viz.graph")
        if len(g._nodes) > MAX_NODES:
            raise VizError(f"graph '{self.id}' has {len(g._nodes)} nodes; keep it to {MAX_NODES}")
        nodes = []
        for u, n in g._nodes.items():
            node = {"id": fmt(u)}
            if n["label"] is not None:
                node["label"] = fmt(n["label"])
            if n["value"] is not None:
                node["value"] = fmt(n["value"])
            if n["x"] is not None and n["y"] is not None:
                node["x"], node["y"] = n["x"], n["y"]
            nodes.append(node)
        edges = []
        for a, b, w in g._edges:
            edge = {"source": fmt(a), "target": fmt(b)}
            if w is not None:
                edge["weight"] = fmt(w)
            edges.append(edge)
        return {"nodes": nodes, "edges": edges}

    def _tree(self, value):
        if isinstance(value, Tree):
            nodes = []
            for k, n in value._nodes.items():
                node = {"id": fmt(k), "label": fmt(n["label"] if n["label"] is not None else k)}
                if n["parent"] is not None:
                    node["parent"] = fmt(n["parent"])
                if n["side"]:
                    node["side"] = n["side"]
                if n["value"] is not None:
                    node["value"] = fmt(n["value"])
                nodes.append(node)
            return {"nodes": self._cap_nodes(nodes)}
        # A root object with .left / .right (LeetCode's TreeNode), or None.
        nodes, objects, stack, seen = [], [], [(value, None, None)], set()
        while stack:
            node, parent, side = stack.pop()
            if node is None or id(node) in seen:
                continue
            if not (hasattr(node, "left") and hasattr(node, "right")):
                raise VizError(f"tree '{self.id}': pass a viz.Tree, or a root node with .left and .right")
            seen.add(id(node))
            if id(node) not in self.object_ids:
                self.object_ids[id(node)] = f"n{len(self.object_ids) + 1}"
            out = {"id": self.object_ids[id(node)], "label": fmt(node)}
            if parent is not None:
                out["parent"], out["side"] = parent, side
            nodes.append(out)
            objects.append(node)
            stack.append((node.right, out["id"], "right"))
            stack.append((node.left, out["id"], "left"))
        self.objects = objects
        return {"nodes": self._cap_nodes(nodes)}

    def _diagram(self, d):
        if not isinstance(d, Diagram):
            raise VizError(f"diagram '{self.id}' must be made with viz.diagram")
        if len(d._nodes) > MAX_DIAGRAM_BOXES:
            raise VizError(f"diagram '{self.id}' has {len(d._nodes)} boxes; keep it to {MAX_DIAGRAM_BOXES}")
        nodes = []
        for k, n in d._nodes.items():
            node = {"id": fmt(k), "label": fmt(n["label"] if n["label"] is not None else k)}
            if n["parent"] is not None:
                node["parent"] = fmt(n["parent"])
            if n["note"] is not None:
                node["value"] = _text(n["note"])[:80]
            nodes.append(node)
        edges = []
        for a, b, label in d._arrows:
            edge = {"source": fmt(a), "target": fmt(b)}
            if label is not None:
                edge["weight"] = _text(label)[:40]
            edges.append(edge)
        return {"nodes": nodes, "edges": edges}

    def _chart(self, c):
        if not isinstance(c, Chart):
            raise VizError(f"chart '{self.id}' must be made with viz.chart")
        if len(c.x) > MAX_ITEMS:
            raise VizError(f"chart '{self.id}' has {len(c.x)} x values; keep it to {MAX_ITEMS}")
        if len(c._series) > MAX_SERIES:
            raise VizError(f"chart '{self.id}' has {len(c._series)} lines; keep it to {MAX_SERIES}")
        series = []
        for name, values in c._series.items():
            if len(values) > len(c.x):
                raise VizError(
                    f"line {name!r} of chart '{self.id}' has {len(values)} values but x has {len(c.x)}"
                )
            for v in values:
                if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v or v in (INF, -INF):
                    raise VizError(f"line {name!r} of chart '{self.id}' must hold finite numbers, found {v!r}")
            series.append({"name": fmt(name), "values": [fmt(v) for v in values]})
        return {"items": [fmt(x) for x in c.x], "series": series}

    def _sequence(self, q):
        if not isinstance(q, Sequence):
            raise VizError(f"sequence '{self.id}' must be made with viz.sequence")
        if len(q._actors) > MAX_ACTORS:
            raise VizError(f"sequence '{self.id}' has {len(q._actors)} actors; keep it to {MAX_ACTORS}")
        if len(q._messages) > MAX_MESSAGES:
            raise VizError(f"sequence '{self.id}' has {len(q._messages)} messages; keep it to {MAX_MESSAGES}")
        nodes = []
        for k, a in q._actors.items():
            node = {"id": fmt(k), "label": fmt(a["label"] if a["label"] is not None else k)}
            if a["state"] is not None:
                node["value"] = _text(a["state"])[:40]
            nodes.append(node)
        edges = []
        for a, b, label in q._messages:
            edge = {"source": fmt(a), "target": fmt(b)}
            if label is not None:
                edge["weight"] = _text(label)[:48]
            edges.append(edge)
        return {"nodes": nodes, "edges": edges}

    def _network(self, net):
        if not isinstance(net, Network):
            raise VizError(f"network '{self.id}' must be made with viz.network")
        nodes = []
        for l, size in enumerate(net.sizes):
            nodes.append({"id": f"L{l}", "label": fmt(net.names[l]) if net.names[l] is not None else f"Layer {l}"})
        for l, size in enumerate(net.sizes):
            for i in range(size):
                node = {"id": f"{l}:{i}", "parent": f"L{l}"}
                if net._labels.get((l, i)) is not None:
                    node["label"] = _text(net._labels[(l, i)])[:12]
                if net._values.get((l, i)) is not None:
                    node["value"] = fmt(net._values[(l, i)])[:8]
                nodes.append(node)
        edges = []
        for (a, b), w in net._weights.items():
            edge = {"source": f"{a[0]}:{a[1]}", "target": f"{b[0]}:{b[1]}"}
            if w is not None:
                edge["weight"] = fmt(w)
            edges.append(edge)
        return {"nodes": nodes, "edges": edges}

    def _timeline(self, t):
        if not isinstance(t, Timeline):
            raise VizError(f"timeline '{self.id}' must be made with viz.timeline")
        if len(t.lanes) > MAX_ITEMS:
            raise VizError(f"timeline '{self.id}' has {len(t.lanes)} lanes; keep it to {MAX_ITEMS}")
        if len(t._spans) > MAX_SPANS:
            raise VizError(f"timeline '{self.id}' has {len(t._spans)} spans; keep it to {MAX_SPANS}")
        spans = []
        for lane, start, end, label in t._spans:
            span = {"lane": fmt(lane), "start": start, "end": end}
            if label is not None:
                span["label"] = _text(label)[:24]
            spans.append(span)
        return {"items": [fmt(x) for x in t.lanes], "spans": spans}

    def _cap_nodes(self, nodes):
        if len(nodes) > MAX_NODES:
            raise VizError(f"tree '{self.id}' has {len(nodes)} nodes; keep it to {MAX_NODES}")
        return nodes

    # -- targets ----------------------------------------------------------

    def resolve(self, target, state):
        """The scene's string for a highlight or pointer target, or raise VizError."""
        k = self.kind
        if k in ("array", "bars", "stack", "queue", "linked_list", "set"):
            items = state["items"]
            if k == "linked_list" and not isinstance(target, int) and self.objects:
                for i, obj in enumerate(self.objects):
                    if obj is target:
                        return str(i)
                raise VizError(f"that node is not in linked_list '{self.id}' right now")
            if k == "set" or (k in ("stack", "queue") and isinstance(self.current(), Heap)):
                if fmt(target) in items:
                    return str(items.index(fmt(target)))
                raise VizError(f"{target!r} is not in '{self.id}' right now")
            if isinstance(target, bool) or not isinstance(target, int):
                raise VizError(f"target in '{self.id}' is an index (int), not {target!r}")
            i = target + len(items) if target < 0 else target
            if not 0 <= i < len(items):
                raise VizError(f"index {target} is out of range for '{self.id}' (length {len(items)})")
            return str(i)
        if k == "hashmap":
            if fmt(target) not in [e["key"] for e in state["entries"]]:
                raise VizError(f"key {target!r} is not in hashmap '{self.id}' right now")
            return fmt(target)
        if k in ("grid", "board"):
            if not (isinstance(target, (tuple, list)) and len(target) == 2):
                raise VizError(f"target in '{self.id}' is (row, col), not {target!r}")
            r, c = target
            rows = state["rows"]
            if not (0 <= r < len(rows) and 0 <= c < len(rows[r]["cells"])):
                raise VizError(f"cell ({r}, {c}) is outside '{self.id}'")
            return f"{r},{c}"
        if k == "graph":
            ids = {n["id"] for n in state["nodes"]}
            if isinstance(target, (tuple, list)) and len(target) == 2:
                u, v = target
                if not self.current().has_edge(u, v):
                    raise VizError(f"graph '{self.id}' has no edge {fmt(u)}->{fmt(v)}")
                return f"{fmt(u)}->{fmt(v)}"
            if fmt(target) not in ids:
                raise VizError(f"graph '{self.id}' has no node {target!r}")
            return fmt(target)
        if k == "tree":
            ids = {n["id"] for n in state["nodes"]}
            if isinstance(self.current(), Tree) or self.current() is None:
                if fmt(target) not in ids:
                    raise VizError(f"tree '{self.id}' has no node {target!r} right now")
                return fmt(target)
            for obj in self.objects:
                if obj is target:
                    return self.object_ids[id(obj)]
            matches = [obj for obj in self.objects if fmt(obj) == fmt(target)]
            if len(matches) == 1:
                return self.object_ids[id(matches[0])]
            raise VizError(f"{target!r} is not a node of tree '{self.id}' right now; pass the node object")
        if k == "diagram":
            ids = {n["id"] for n in state["nodes"]}
            if isinstance(target, (tuple, list)) and len(target) == 2:
                a, b = target
                if not self.current().has_arrow(a, b):
                    raise VizError(f"diagram '{self.id}' has no arrow {fmt(a)}->{fmt(b)}")
                return f"{fmt(a)}->{fmt(b)}"
            if fmt(target) not in ids:
                raise VizError(f"diagram '{self.id}' has no box {target!r} right now")
            return fmt(target)
        if k == "chart":
            names = [x["name"] for x in state["series"]]
            if isinstance(target, (tuple, list)) and len(target) == 2:
                name, i = target
                if fmt(name) not in names:
                    raise VizError(f"chart '{self.id}' has no line {name!r}")
                values = state["series"][names.index(fmt(name))]["values"]
                if isinstance(i, bool) or not isinstance(i, int) or not 0 <= i < len(values):
                    raise VizError(f"line {name!r} of chart '{self.id}' has no point {i!r}")
                return f"{fmt(name)}@{i}"
            if isinstance(target, str) and target in names:
                return target
            if isinstance(target, int) and not isinstance(target, bool) and 0 <= target < len(state["items"]):
                return str(target)
            raise VizError(
                f"target in chart '{self.id}' is a line name, (line, index) for a point, or an x index; not {target!r}"
            )
        if k == "network":
            net = self.current()
            if isinstance(target, int) and not isinstance(target, bool):
                if not 0 <= target < len(net.sizes):
                    raise VizError(f"network '{self.id}' has no layer {target}")
                return f"L{target}"
            if isinstance(target, (tuple, list)) and len(target) == 2 and all(isinstance(x, int) for x in target):
                net._check(*target)
                return f"{target[0]}:{target[1]}"
            if isinstance(target, (tuple, list)) and len(target) == 3:
                l, i, j = target
                if not net.has((l, i), (l + 1, j)):
                    raise VizError(f"network '{self.id}' has no connection ({l}, {i}) -> ({l + 1}, {j})")
                return f"{l}:{i}->{l + 1}:{j}"
            raise VizError(
                f"target in network '{self.id}' is a layer (int), (layer, i) for a neuron, "
                f"or (layer, i, j) for a weight; not {target!r}"
            )
        if k == "timeline":
            if isinstance(target, int) and not isinstance(target, bool):
                i = target + len(state["spans"]) if target < 0 else target
                if not 0 <= i < len(state["spans"]):
                    raise VizError(f"timeline '{self.id}' has no span {target}")
                return f"#{i}"
            if fmt(target) not in state["items"]:
                raise VizError(f"timeline '{self.id}' has no lane {target!r}")
            return fmt(target)
        if k == "sequence":
            if isinstance(target, int) and not isinstance(target, bool):
                i = target + len(state["edges"]) if target < 0 else target
                if not 0 <= i < len(state["edges"]):
                    raise VizError(f"sequence '{self.id}' has no message {target} yet ({len(state['edges'])} sent)")
                return f"#{i}"
            if fmt(target) not in {n["id"] for n in state["nodes"]}:
                raise VizError(f"sequence '{self.id}' has no actor {target!r}")
            return fmt(target)
        raise VizError(f"'{self.id}' can't be highlighted")


_structures = []
_steps = []


def reset():
    """Forget every structure and step (the runner calls this before each program)."""
    _structures.clear()
    _steps.clear()


def _register(name, kind, source, label=None, **spec):
    if not isinstance(name, str) or not name.strip():
        raise VizError("a structure's name is a non-empty string")
    if any(s.id == name for s in _structures):
        raise VizError(f"two structures are named '{name}'; names must be unique")
    if name == "variables":
        raise VizError("'variables' is reserved; pass scalars to viz.step(vars=...)")
    _structures.append(_Structure(name, kind, label, source, **spec))
    return source


def _of(ref):
    for s in _structures:
        if s.id == ref or s.source is ref:
            return s
    raise VizError(
        f"{fmt(ref)!r} is not a registered structure; pass the object viz.array(...) etc. returned, or its name"
    )


# -- registering -------------------------------------------------------------


def array(name, values, label=None):
    """A list (or string) shown as cells. Highlight and point by index."""
    return _register(name, "array", values, label)


def bars(name, values, label=None):
    """A list of numbers shown as bars, for sorting."""
    return _register(name, "bars", values, label)


def stack(name, values=None, label=None):
    """A list used as a stack: append / pop. Shown bottom to top."""
    return _register(name, "stack", [] if values is None else values, label)


def queue(name, values=None, label=None):
    """A list or collections.deque used as a queue. Shown front to back."""
    return _register(name, "queue", [] if values is None else values, label)


def heap(name, values=(), label=None):
    """A min-heap: push / pop / peek / len. Shown smallest first. Highlight by item."""
    h = Heap(values)
    _register(name, "queue", h, label)
    return h


def hashmap(name, values=None, label=None):
    """A dict (Counter and defaultdict too). Highlight by key."""
    return _register(name, "hashmap", {} if values is None else values, label)


def set_(name, values=None, label=None):
    """A set. Highlight by member."""
    return _register(name, "set", set() if values is None else values, label)


def linked_list(name, head, label=None):
    """A list, or a function returning the head node (nodes have .val and .next).

    Highlight and point by index, or by node object.
    """
    return _register(name, "linked_list", head, label)


def grid(name, rows, label=None):
    """A list of lists: matrices and DP tables. None shows as an empty cell. Target: (row, col)."""
    return _register(name, "grid", rows, label)


def board(name, rows, label=None):
    """A puzzle board: a list of lists, or of strings. "#" wall, "Q" queen, "" empty. Target: (row, col)."""
    return _register(name, "board", rows, label)


def graph(name, nodes=(), edges=(), directed=False, layout=None, coords=None, label=None):
    """A Graph. nodes: ids, or an adjacency dict. edges: (u, v) or (u, v, weight).

    layout: None (automatic), "layered" (DAGs), "circle", or give coords={id: (x, y)}.
    Target: a node id, or (u, v) for an edge.
    """
    g = Graph(nodes, edges, directed, coords)
    if coords:
        layout = "coords"
    _register(name, "graph", g, label, directed=g.directed, layout=layout)
    return g


def tree(name, root=None, label=None):
    """A viz.Tree (default: a new empty one), or a function returning a root node with .left/.right.

    Target: a node id (Tree) or a node object.
    """
    t = Tree() if root is None else root
    _register(name, "tree", t, label)
    return t


def diagram(name, label=None):
    """A new viz.Diagram: box(id, label, inside, note), arrow(a, b, label).

    Target: a box id, or (a, b) for an arrow.
    """
    d = Diagram()
    _register(name, "diagram", d, label)
    return d


def chart(name, x=(), log=False, label=None):
    """A new viz.Chart over x values: line(name, values), point(name, value), add_x(value).

    log=True draws the y axis on a log scale (for 2^n next to n).
    Target: a line name, (line, index) for one point, or an x index (int).
    """
    c = Chart(x)
    _register(name, "chart", c, label, scale="log" if log else None)
    return c


def sequence(name, actors=(), label=None):
    """A new viz.Sequence: actor(id, label, state), send(a, b, label) -> index, set_state(id, state).

    Target: an actor id, or a message's index (int) as send() returned it.
    """
    q = Sequence(actors)
    _register(name, "sequence", q, label)
    return q


def network(name, sizes, names=None, dense=True, label=None):
    """A new viz.Network with `sizes` neurons per layer, fully connected unless dense=False.

    Methods: set_value(l, i, v), set_label(l, i, s), set_weight(l, i, j, w), connect(a, b, w).
    Target: a layer (int), (layer, i) for a neuron, or (layer, i, j) for the weight into layer + 1.
    """
    net = Network(sizes, names, dense)
    _register(name, "network", net, label)
    return net


def timeline(name, lanes=(), label=None):
    """A new viz.Timeline: lane(name), span(lane, start, end, label) -> index, extend(index, end).

    Target: a lane name, or a span's index as span() returned it. A pointer's
    target may be a time (a number) to mark "now".
    """
    t = Timeline(lanes)
    _register(name, "timeline", t, label)
    return t


# -- recording ---------------------------------------------------------------


def step(title, explanation, line=None, hl=None, pointers=None, vars=None):
    """Record one step: the current contents of every structure, plus what this step touches.

    hl: [(structure, target, role), ...] or (structure, target, role, label);
        roles: current, compare, swap, found, visited, window.
    pointers: {"i": (structure, target), ...}; a target of None or out of range is skipped.
    vars: {"name": value, ...}: the scalars the code tracks.
    line: the 1-based line of the displayed solution this step executes.
    """
    if len(_steps) >= MAX_STEPS:
        raise VizError(
            f"more than {MAX_STEPS} steps: use a smaller example, or call viz.step only for meaningful operations"
        )
    if not str(title).strip() or not str(explanation).strip():
        raise VizError("every step needs a title and an explanation")
    if not _structures:
        raise VizError("register a structure (viz.array, viz.graph, ...) before the first step")

    states = {}
    for s in _structures:
        states[s.id] = s.snapshot()

    highlights = []
    if hl is not None:
        if isinstance(hl, tuple):
            hl = [hl]
        for h in hl:
            if not isinstance(h, (tuple, list)) or len(h) not in (3, 4):
                raise VizError(f"a highlight is (structure, target, role) or (..., label), not {h!r}")
            s = _of(h[0])
            role = h[2]
            if role not in ROLES:
                raise VizError(f"highlight role {role!r} is not one of {', '.join(ROLES)}")
            item = {"structure": s.id, "target": s.resolve(h[1], states[s.id]), "role": role}
            if len(h) == 4 and h[3] is not None:
                item["label"] = fmt(h[3])
            highlights.append(item)

    pointer_list = []
    for pname, ref in (pointers or {}).items():
        if not (isinstance(ref, (tuple, list)) and len(ref) == 2):
            raise VizError(f"pointer {pname!r} is (structure, target), not {ref!r}")
        s = _of(ref[0])
        if ref[1] is None:
            continue
        if s.kind == "timeline":
            # On a timeline a pointer marks a moment: "now", a deadline.
            if isinstance(ref[1], bool) or not isinstance(ref[1], (int, float)) or ref[1] != ref[1]:
                raise VizError(f"a pointer on timeline '{s.id}' is a time (a number), not {ref[1]!r}")
            pointer_list.append({"name": str(pname), "structure": s.id, "target": fmt(ref[1])})
            continue
        try:
            target = s.resolve(ref[1], states[s.id])
        except VizError:
            continue  # a pointer past the end (left > right, cur = None) just isn't drawn
        pointer_list.append({"name": str(pname), "structure": s.id, "target": target})

    variables = [{"name": str(k), "value": fmt(v)} for k, v in (vars or {}).items()]

    record = {
        "title": _text(title)[:80],
        "explanation": _text(explanation),
        "states": [{"structure": sid, **state} for sid, state in states.items()],
        "highlights": highlights,
        "pointers": pointer_list,
        "variables": variables,
    }
    if line is not None:
        if isinstance(line, bool) or not isinstance(line, int) or line < 1:
            raise VizError(f"line is a 1-based int, not {line!r}")
        record["code_line"] = line
    _steps.append(record)


_EMPTY = {"hashmap": {"entries": []}, "grid": {"rows": []}, "board": {"rows": []},
          "graph": {"nodes": [], "edges": []}, "tree": {"nodes": []},
          "diagram": {"nodes": [], "edges": []}, "sequence": {"nodes": [], "edges": []}, "network": {"nodes": [], "edges": []},
          "timeline": {"items": [], "spans": []}, "chart": {"items": [], "series": []}}


def result():
    """The recorded structures and steps, as the scene format wants them."""
    if not _steps:
        raise VizError("the program never called viz.step")
    structures = []
    for s in _structures:
        spec = {"id": s.id, "type": s.kind, "label": s.label}
        spec.update({k: v for k, v in s.spec.items() if v is not None})
        structures.append(spec)
    if any(st["variables"] for st in _steps):
        structures.append({"id": "variables", "type": "variables", "label": "variables"})
    steps = []
    for n, st in enumerate(_steps):
        st = dict(st)
        present = {x["structure"] for x in st["states"]}
        # A structure registered mid-run is shown empty before it existed.
        early = [
            {"structure": s.id, **_EMPTY.get(s.kind, {"items": []})} for s in _structures if s.id not in present
        ]
        order = {s.id: i for i, s in enumerate(_structures)}
        st["states"] = sorted(st["states"] + early, key=lambda x: order[x["structure"]])
        steps.append(st)
    return {"structures": structures, "steps": steps}


# ---------------------------------------------------------------------------
# Running a program
# ---------------------------------------------------------------------------

ALLOWED_MODULES = frozenset({
    "viz", "math", "heapq", "collections", "itertools", "functools", "bisect", "string",
    "typing", "dataclasses", "re", "operator", "copy", "fractions", "enum", "random", "__future__",
})
MAX_PROGRAM_CHARS = 10000
# Introspection is how sandboxed Python reaches what it was denied
# (`().__class__.__base__.__subclasses__()`), and algorithms never need it.
ALLOWED_DUNDERS = frozenset({"__init__", "__name__", "__main__"})
BLOCKED_NAMES = frozenset({
    "eval", "exec", "compile", "open", "input", "globals", "locals", "vars", "getattr", "setattr",
    "delattr", "breakpoint", "memoryview", "help", "exit", "quit",
})


def _dunder(name):
    return name.startswith("__") and name.endswith("__") and name not in ALLOWED_DUNDERS


def check(source):
    """Why this program may not run, in one line; None if it may.

    The same rules as backend/app/llm/program_check.py (a test keeps them in
    step). This copy is the real gate: it runs in the browser, whatever sent
    the program.
    """
    if len(source) > MAX_PROGRAM_CHARS:
        return f"the program is {len(source)} characters; keep it under {MAX_PROGRAM_CHARS}"
    try:
        tree = _ast.parse(source)
    except SyntaxError as e:
        return f"SyntaxError on line {e.lineno}: {e.msg}"
    calls_step = False
    for node in _ast.walk(tree):
        if isinstance(node, _ast.Import):
            names = [a.name for a in node.names]
        elif isinstance(node, _ast.ImportFrom):
            names = [node.module or ""] if node.level == 0 else ["."]
        else:
            names = []
        for name in names:
            if name.split(".")[0] not in ALLOWED_MODULES:
                allowed = ", ".join(sorted(ALLOWED_MODULES))
                return f"line {node.lineno}: import of {name!r} is not allowed (only {allowed})"
        if isinstance(node, _ast.Attribute) and _dunder(node.attr):
            return f"line {node.lineno}: `{node.attr}` is not allowed"
        # A module's private names lead out of the sandbox (random._os,
        # collections._sys, viz._builtins), so `_name` is only for an object's
        # own attributes, through self or cls.
        private = node.attr.startswith("_") and not (node.attr.startswith("__") and node.attr.endswith("__")) \
            if isinstance(node, _ast.Attribute) else False
        if private:
            owner = node.value
            if not (isinstance(owner, _ast.Name) and owner.id in ("self", "cls")):
                return f"line {node.lineno}: `.{node.attr}` is not allowed (private names only on self)"
        if isinstance(node, _ast.ImportFrom) and any(a.name.startswith("_") for a in node.names):
            return f"line {node.lineno}: importing private names is not allowed"
        if isinstance(node, _ast.Name) and (_dunder(node.id) or node.id in BLOCKED_NAMES):
            return f"line {node.lineno}: `{node.id}` is not allowed"
        if isinstance(node, _ast.Call):
            f = node.func
            if (isinstance(f, _ast.Attribute) and f.attr == "step") or (isinstance(f, _ast.Name) and f.id == "step"):
                calls_step = True
    if not calls_step:
        return "the program never calls viz.step"
    return None


_BLOCKED_BUILTINS = ("open", "input", "eval", "exec", "compile", "breakpoint", "exit", "quit", "help", "globals",
                     "vars", "memoryview", "__loader__", "__spec__")


def _import(name, globals=None, locals=None, fromlist=(), level=0):
    if level != 0 or name.split(".")[0] not in ALLOWED_MODULES:
        raise ImportError(f"import of {name!r} is not allowed here (allowed: {', '.join(sorted(ALLOWED_MODULES))})")
    return __import__(name, globals, locals, fromlist, level)


def _sandbox_builtins():
    safe = dict(vars(_builtins))
    for name in _BLOCKED_BUILTINS:
        safe.pop(name, None)
    safe["__import__"] = _import
    return safe


def _where(exc, source):
    """'line 7: `nums[i + 1]`' for the deepest frame inside the program, or ''."""
    frames = [f for f in _traceback.extract_tb(exc.__traceback__) if f.filename == "<program>"]
    if isinstance(exc, SyntaxError) and exc.filename == "<program>" and exc.lineno:
        lineno = exc.lineno
    elif frames:
        lineno = frames[-1].lineno
    else:
        return ""
    lines = source.splitlines()
    text = lines[lineno - 1].strip() if 0 < lineno <= len(lines) else ""
    return f"line {lineno}: `{text}`" if text else f"line {lineno}"


def run(source):
    """Run a program; return JSON: {"ok": true, "scene": {...}} or {"ok": false, "error": "..."}."""
    reset()
    _sys.modules["viz"] = _sys.modules[__name__]
    refused = check(source)
    if refused is not None:
        return _json.dumps({"ok": False, "error": refused})
    try:
        code = compile(source, "<program>", "exec")
        namespace = {"__name__": "__main__", "__builtins__": _sandbox_builtins()}
        exec(code, namespace)
        out = {"ok": True, "scene": result()}
    except SystemExit:
        out = {"ok": False, "error": "the program called exit(); let it finish normally"}
    except RecursionError:
        out = {"ok": False, "error": "RecursionError: recursion too deep; use a smaller example"}
    except Exception as exc:  # report every failure to the repair step, in one line
        where = _where(exc, source)
        name = "VizError" if isinstance(exc, VizError) else type(exc).__name__
        message = f"{name}: {exc}"
        out = {"ok": False, "error": f"{message} (at {where})" if where else message}
    finally:
        reset()
    return _json.dumps(out)


def __getattr__(name):
    """viz.set is set_: defining `set` here would hide the builtin from this module."""
    if name == "set":
        return set_
    raise AttributeError(f"module 'viz' has no attribute {name!r}")
