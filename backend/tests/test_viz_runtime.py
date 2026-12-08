"""The tracing library the browser runs (frontend/src/lib/scene/trace/viz.py).

Programs here are written the way the model is asked to write them. Each must
produce a scene the backend's own model accepts with no repairs, because a
traced scene's states come from a real run and should need none.
"""

import importlib.util
import json
import sys
from pathlib import Path

import pytest

from app.schemas.visualization_schemas import Scene

VIZ_PATH = Path(__file__).resolve().parents[2] / "frontend" / "src" / "lib" / "scene" / "trace" / "viz.py"


def load_viz():
    spec = importlib.util.spec_from_file_location("viz", VIZ_PATH)
    module = importlib.util.module_from_spec(spec)
    sys.modules["viz"] = module  # the programs `import viz`
    spec.loader.exec_module(module)
    return module


viz = load_viz()


def run(source: str) -> dict:
    return json.loads(viz.run(source))


def scene_of(source: str, code_lines: int = 12) -> Scene:
    out = run(source)
    assert out["ok"], out.get("error")
    scene = Scene.model_validate(
        {
            "title": "t",
            "summary": "s",
            "code": {"language": "python", "lines": [f"line {i}" for i in range(code_lines)]},
            **out["scene"],
        }
    )
    assert scene._repairs == [], scene._repairs
    return scene


def items(scene: Scene, step: int, structure: str):
    state = next(s for s in scene.steps[step].states if s.structure == structure)
    for field in (state.items, state.entries, state.nodes, state.rows):
        if field is not None:
            return field
    return None


TWO_SUM = """
import viz
nums = viz.array("nums", [2, 7, 11, 15])
seen = viz.hashmap("seen", {}, label="seen (value -> index)")
target = 9
for i, x in enumerate(nums):
    need = target - x
    viz.step(f"Look at {x}", f"We need {need} to reach {target}.", line=3,
             hl=[(nums, i, "current")], pointers={"i": (nums, i)}, vars={"need": need})
    if need in seen:
        viz.step("Pair found", f"{need} was seen at index {seen[need]}.", line=5,
                 hl=[(nums, seen[need], "found"), (nums, i, "found"), (seen, need, "found")])
        break
    seen[x] = i
    viz.step(f"Store {x}", f"Remember {x} is at index {i}.", line=6, hl=[(seen, x, "current")])
"""


def test_two_sum_records_the_real_states():
    scene = scene_of(TWO_SUM)
    assert [s.type for s in scene.structures] == ["array", "hashmap", "variables"]
    assert len(scene.steps) == 4
    # The map is empty, then holds 2, then the pair is found.
    assert items(scene, 0, "seen") == []
    assert [(e.key, e.value) for e in items(scene, 1, "seen")] == [("2", "0")]
    assert scene.steps[2].variables[0].value == "2"
    assert {(h.target, h.role) for h in scene.steps[3].highlights if h.structure == "nums"} == {
        ("0", "found"),
        ("1", "found"),
    }
    assert scene.steps[0].pointers[0].target == "0"


DIJKSTRA = """
import viz
g = viz.graph("g", ["A", "B", "C", "D"],
              [("A", "B", 4), ("A", "C", 1), ("C", "B", 2), ("B", "D", 1), ("C", "D", 5)])
pq = viz.heap("pq", [(0, "A")], label="priority queue (dist, node)")
dist = {u: float("inf") for u in g.nodes}
dist["A"] = 0
for u in g.nodes:
    g.set_value(u, dist[u])
done = set()
viz.step("Start at A", "A is 0 away; everything else is unknown.", line=1, hl=[(g, "A", "current")])
while pq:
    d, u = pq.pop()
    if u in done:
        continue
    done.add(u)
    viz.step(f"Settle {u}", f"{u} is the closest unsettled node, at {d}.", line=4,
             hl=[(g, x, "visited") for x in done if x != u] + [(g, u, "current")])
    for v, w in g.neighbors(u):
        if d + w < dist[v]:
            dist[v] = d + w
            g.set_value(v, dist[v])
            pq.push((dist[v], v))
            viz.step(f"Relax {u}-{v}", f"{d} + {w} = {d + w} beats the old distance.", line=7,
                     hl=[(g, (u, v), "compare"), (pq, (dist[v], v), "current")])
"""


def test_dijkstra_badges_are_the_computed_distances():
    scene = scene_of(DIJKSTRA)
    last = items(scene, len(scene.steps) - 1, "g")
    assert {n.id: n.value for n in last} == {"A": "0", "B": "3", "C": "1", "D": "4"}
    first = items(scene, 0, "g")
    assert {n.id: n.value for n in first} == {"A": "0", "B": "∞", "C": "∞", "D": "∞"}
    # The heap is shown smallest first.
    pq_states = [items(scene, i, "pq") for i in range(len(scene.steps))]
    assert all(q == sorted(q, key=lambda s: float(s.strip("()").split(",")[0])) for q in pq_states)
    edge_targets = {h.target for st in scene.steps for h in st.highlights if "->" in h.target}
    assert "A->C" in edge_targets and "C->B" in edge_targets


BST = """
import viz
class TreeNode:
    def __init__(self, val):
        self.val, self.left, self.right = val, None, None
root = None
t = viz.tree("bst", lambda: root)
def insert(node, val):
    if node is None:
        return TreeNode(val)
    viz.step(f"Compare {val} with {node.val}", f"{val} goes {'left' if val < node.val else 'right'}.",
             line=4, hl=[("bst", node, "compare")])
    if val < node.val:
        node.left = insert(node.left, val)
    else:
        node.right = insert(node.right, val)
    return node
for v in [5, 3, 8, 4]:
    root = insert(root, v)
    viz.step(f"Inserted {v}", f"{v} is now in the tree.", line=2, hl=[("bst", v, "found")])
"""


def test_a_tree_of_node_objects_gets_stable_ids_and_sides():
    scene = scene_of(BST)
    nodes = items(scene, len(scene.steps) - 1, "bst")
    by_label = {n.label: n for n in nodes}
    assert by_label["5"].parent is None
    assert (by_label["3"].side, by_label["8"].side, by_label["4"].side) == ("left", "right", "right")
    assert by_label["4"].parent == by_label["3"].id
    # Ids don't change between steps.
    first_5 = items(scene, 0, "bst")[0]
    assert first_5.label == "5" and first_5.id == by_label["5"].id


N_QUEENS = """
import viz
n = 4
board = viz.board("board", [["" for _ in range(n)] for _ in range(n)])
cols = []
def safe(r, c):
    return all(c != cc and abs(c - cc) != r - rr for rr, cc in enumerate(cols))
def solve(r):
    if r == n:
        viz.step("Solved", f"Queens in columns {cols}.", hl=[(board, (i, c), "found") for i, c in enumerate(cols)])
        return True
    for c in range(n):
        if safe(r, c):
            board[r][c] = "Q"
            cols.append(c)
            viz.step(f"Place row {r}", f"Column {c} is safe.", hl=[(board, (r, c), "current")])
            if solve(r + 1):
                return True
            board[r][c] = ""
            cols.pop()
    return False
solve(0)
"""


def test_n_queens_finds_the_real_solution():
    scene = scene_of(N_QUEENS)
    rows = items(scene, len(scene.steps) - 1, "board")
    assert [r.cells.index("Q") for r in rows] == [1, 3, 0, 2]


LINKED = """
import viz
class ListNode:
    def __init__(self, val, next=None):
        self.val, self.next = val, next
head = ListNode(1, ListNode(2, ListNode(3)))
prev = None
viz.linked_list("rest", lambda: head)
viz.linked_list("done", lambda: prev, label="reversed so far")
while head:
    nxt = head.next
    head.next = prev
    prev = head
    head = nxt
    viz.step(f"Move {prev.val}", "It now points back.", pointers={"prev": ("done", prev), "head": ("rest", head)})
"""


def test_linked_lists_follow_rebound_heads():
    scene = scene_of(LINKED)
    assert items(scene, 2, "done") == ["3", "2", "1"]
    assert items(scene, 2, "rest") == []
    # head is None at the end: that pointer is skipped, prev is drawn.
    assert [p.name for p in scene.steps[2].pointers] == ["prev"]


def test_a_structure_registered_late_is_empty_before():
    scene = scene_of(
        """
import viz
a = viz.array("a", [1, 2])
viz.step("one", "first")
s = viz.stack("s", [3])
viz.step("two", "second")
"""
    )
    assert items(scene, 0, "s") == []
    assert items(scene, 1, "s") == ["3"]


def test_viz_set_is_available_without_hiding_the_builtin():
    scene = scene_of(
        """
import viz
seen = viz.set("seen")
for x in [3, 1, 3]:
    seen.add(x)
    viz.step("add", f"add {x}", hl=[(seen, x, "current")])
"""
    )
    assert items(scene, 2, "seen") == ["3", "1"]
    assert scene.steps[2].highlights[0].target == "0"


@pytest.mark.parametrize(
    "source, message",
    [
        ("import viz\nviz.array('a', [1])\n", "never calls viz.step"),
        ("import viz\na = viz.array('a', [1])\nviz.step('x', 'y', hl=[(a, 5, 'current')])", "out of range"),
        ("import viz\na = viz.array('a', [1])\nviz.step('x', 'y', hl=[(a, 0, 'hot')])", "not one of"),
        ("import viz\nviz.step('x', 'y', hl=[([1], 0, 'current')])", "register a structure"),
        ("import os\n", "not allowed"),
        ("import viz\nopen('/etc/passwd')\nviz.step('a', 'b')", "`open` is not allowed"),
        ("import viz\nx = = 1", "SyntaxError"),
        ("import viz\na = viz.array('a', [1])\nfor i in range(50):\n    viz.step('x', 'y')", "more than 40 steps"),
        ("import viz\ng = viz.graph('g', ['A'])\nviz.step('x', 'y', hl=[(g, ('A', 'B'), 'found')])", "no edge"),
    ],
)
def test_mistakes_come_back_as_one_readable_line(source, message):
    out = run(source)
    assert not out["ok"]
    assert message in out["error"]
    assert "\n" not in out["error"]


def test_errors_say_where_in_the_program():
    out = run("import viz\na = viz.array('a', [1, 2])\nviz.step('x', 'y', hl=[(a, 9, 'current')])\n")
    assert "line 3" in out["error"]
    assert "hl=[(a, 9" in out["error"]


def test_each_run_starts_clean():
    run("import viz\nviz.array('a', [1])\nviz.step('x', 'y')")
    out = run("import viz\nviz.array('a', [1])\nviz.step('x', 'y')")
    assert out["ok"]
    assert len(out["scene"]["steps"]) == 1


# The backend checks a program before sending it; the browser checks it again
# before running it. They must agree, or the model is asked to fix a program
# the browser would have run (or the browser refuses one the backend passed).
from app.llm import program_check  # noqa: E402

CHECK_SAMPLES = [
    TWO_SUM,
    BST,
    "import viz\nviz.step('a', 'b')",
    "import os\nviz.step('a', 'b')",
    "from . import x\nviz.step('a', 'b')",
    "import viz\nx = ().__class__\nviz.step('a', 'b')",
    "import viz\nprint(__builtins__)\nviz.step('a', 'b')",
    "import viz\ngetattr(viz, 'x')\nviz.step('a', 'b')",
    "import viz\nclass A:\n    def __init__(self):\n        super().__init__()\nviz.step('a', 'b')",
    "import viz\nif __name__ == '__main__':\n    viz.step('a', 'b')",
    "import viz\nviz.array('a', [1])",
    "x = = 1",
    "import viz\n" + "#" * 10001,
    "import viz, random\nos = random._os\nviz.step('a', 'b')",
    "import viz, collections\nsys = collections._sys\nviz.step('a', 'b')",
    "import viz\nb = viz._builtins\nviz.step('a', 'b')",
    "from collections import _sys\nimport viz\nviz.step('a', 'b')",
    "import viz\nclass Box:\n    def __init__(self):\n        self._items = []\nviz.step('a', 'b')",
]


@pytest.mark.parametrize("source", CHECK_SAMPLES)
def test_the_backend_and_browser_checks_agree(source):
    assert program_check.problem(source) == viz.check(source)


def test_the_check_refuses_escapes_and_allows_algorithms():
    assert viz.check(TWO_SUM) is None
    assert viz.check(BST) is None
    assert "__class__" in viz.check(CHECK_SAMPLES[5])
    assert "getattr" in viz.check(CHECK_SAMPLES[7])
    # Private names of modules lead out of the sandbox; an object's own are fine.
    for escape in CHECK_SAMPLES[13:17]:
        assert "not allowed" in viz.check(escape), escape
    assert viz.check(CHECK_SAMPLES[17]) is None
    assert program_check.ALLOWED_MODULES == viz.ALLOWED_MODULES


def test_a_refused_program_never_runs():
    out = run("import viz\nviz.array('a', [1])\n().__class__\nviz.step('a', 'b')")
    assert not out["ok"] and "__class__" in out["error"]


# ---------------------------------------------------------------------------
# Concepts: diagrams and charts
# ---------------------------------------------------------------------------

CLASSES = """
import viz
d = viz.diagram("classes", label="complexity classes")
d.region("NP", "NP", note="a yes-answer can be checked fast")
d.box("P", "P", inside="NP", note="solved fast")
viz.step("P sits inside NP", "Anything solved fast can be checked fast.", hl=[("classes", "P", "current")])
d.box("NPC", "NP-complete", inside="NP")
d.box("SAT", "SAT", inside="NPC")
d.box("NPH", "NP-hard")
d.arrow("NPC", "NPH", "are also")
viz.step("The hardest problems in NP", "NP-complete problems are also NP-hard.",
         hl=[("classes", ("NPC", "NPH"), "found"), ("classes", "SAT", "current")])
"""

GROWTH = """
import viz
c = viz.chart("growth", x=list(range(1, 11)), log=True, label="steps for input size n")
for name, f in [("n", lambda n: n), ("n^2", lambda n: n * n), ("2^n", lambda n: 2 ** n)]:
    c.line(name)
    for n in c.x:
        c.point(name, f(n))
    viz.step(f"Plot {name}", f"{name} reaches {f(10)} steps at n = 10.", hl=[("growth", name, "current")])
viz.step("2^n leaves the rest behind", "At n = 10, 2^n is already 1024.",
         hl=[("growth", ("2^n", 9), "found")], pointers={"n": ("growth", 9)})
"""


def test_a_diagram_records_regions_and_arrows():
    scene = scene_of(CLASSES)
    assert scene.structures[0].type == "diagram"
    nodes = {n.id: n for n in items(scene, 1, "classes")}
    assert nodes["P"].parent == "NP" and nodes["SAT"].parent == "NPC" and nodes["NPH"].parent is None
    assert nodes["NP"].value == "a yes-answer can be checked fast"
    state = scene.steps[1].states[0]
    assert [(e.source, e.target, e.weight) for e in state.edges] == [("NPC", "NPH", "are also")]
    assert scene.steps[1].highlights[0].target == "NPC->NPH"
    assert len(items(scene, 0, "classes")) == 2


def test_a_chart_records_computed_lines():
    scene = scene_of(GROWTH)
    assert scene.structures[0].type == "chart" and scene.structures[0].scale == "log"
    last = scene.steps[-1].states[0]
    assert last.items == [str(n) for n in range(1, 11)]
    assert {s.name: s.values[-1] for s in last.series} == {"n": "10", "n^2": "100", "2^n": "1024"}
    assert [len(scene.steps[i].states[0].series) for i in range(3)] == [1, 2, 3]
    assert scene.steps[-1].highlights[0].target == "2^n@9"
    assert scene.steps[-1].pointers[0].target == "9"


HANDSHAKE = """
import viz
s = viz.sequence("tcp", ["client", "server"], label="TCP handshake")
s.set_state("server", "LISTEN")
m = s.send("client", "server", "SYN seq=100")
s.set_state("client", "SYN_SENT")
viz.step("Client asks", "SYN carries the client's first sequence number.", hl=[("tcp", m, "current")])
m = s.send("server", "client", "SYN-ACK seq=300 ack=101")
s.set_state("server", "SYN_RCVD")
viz.step("Server answers", "It acknowledges 100 + 1.", hl=[("tcp", m, "current"), ("tcp", "server", "compare")])
s.send("client", "client", "ready to send")
viz.step("Done", "Both sides know each other's numbers.", hl=[("tcp", -1, "found")])
"""


XOR_NET = """
import viz
net = viz.network("mlp", [2, 2, 1], names=["Input", "Hidden (ReLU)", "Output"])
net.set_label(0, 0, "x1")
net.set_value(0, 0, 1)
net.set_value(0, 1, 0)
net.set_weight(0, 0, 0, 0.5)
viz.step("Inputs", "x1 = 1 and x2 = 0 enter.", hl=[(net, 0, "current")])
h = max(0, 1 * 0.5)
net.set_value(1, 0, h)
viz.step("First hidden neuron", f"relu(1 * 0.5) = {h}.", hl=[(net, (0, 0, 0), "current"), (net, (1, 0), "found")])
"""

SCHEDULE = """
import viz
cpu = viz.timeline("cpu", ["P1", "P2"], label="round robin, quantum 2")
a = cpu.span("P1", 0, 2, "P1")
viz.step("P1 runs", "P1 gets the first quantum.", hl=[(cpu, a, "current")], pointers={"now": (cpu, 2)})
b = cpu.span("P2", 2, 3, "P2")
cpu.extend(b, 4)
viz.step("P2 runs", "Then P2.", hl=[(cpu, "P2", "current"), (cpu, -1, "found")], pointers={"now": (cpu, 4)})
"""


def test_a_network_records_layers_neurons_and_weights():
    scene = scene_of(XOR_NET)
    state = scene.steps[1].states[0]
    nodes = {node.id: node for node in state.nodes}
    assert [nodes[f"L{i}"].label for i in range(3)] == ["Input", "Hidden (ReLU)", "Output"]
    assert nodes["0:0"].parent == "L0" and nodes["0:0"].label == "x1" and nodes["0:0"].value == "1"
    assert nodes["1:0"].value == "0.5" and nodes["2:0"].value is None
    assert len(state.edges) == 2 * 2 + 2 * 1
    assert next(e for e in state.edges if e.source == "0:0" and e.target == "1:0").weight == "0.5"
    assert [h.target for h in scene.steps[1].highlights] == ["0:0->1:0", "1:0"]
    assert scene.steps[0].highlights[0].target == "L0"


def test_a_timeline_records_spans_and_a_now_marker():
    scene = scene_of(SCHEDULE)
    last = scene.steps[-1].states[0]
    assert last.items == ["P1", "P2"]
    assert [(x.lane, x.start, x.end, x.label) for x in last.spans] == [("P1", 0, 2, "P1"), ("P2", 2, 4, "P2")]
    assert [h.target for h in scene.steps[-1].highlights] == ["P2", "#1"]
    assert scene.steps[0].pointers[0].target == "2" and scene.steps[-1].pointers[0].target == "4"


def test_a_sequence_records_messages_in_order_and_actor_states():
    scene = scene_of(HANDSHAKE)
    assert scene.structures[0].type == "sequence"
    first, last = scene.steps[0].states[0], scene.steps[-1].states[0]
    assert [(e.source, e.target, e.weight) for e in first.edges] == [("client", "server", "SYN seq=100")]
    assert [e.weight for e in last.edges] == ["SYN seq=100", "SYN-ACK seq=300 ack=101", "ready to send"]
    assert {n.id: n.value for n in last.nodes} == {"client": "SYN_SENT", "server": "SYN_RCVD"}
    assert [h.target for h in scene.steps[1].highlights] == ["#1", "server"]
    assert scene.steps[-1].highlights[0].target == "#2"


@pytest.mark.parametrize(
    "source, message",
    [
        ("d = viz.diagram('d')\nd.box('A', inside='B')\nviz.step('t', 'e')", "no region 'B'"),
        ("d = viz.diagram('d')\nd.box('A')\nd.arrow('A', 'Z')\nviz.step('t', 'e')", "no box 'Z'"),
        ("c = viz.chart('c', x=[1, 2])\nc.line('a', [1, 2, 3])\nviz.step('t', 'e')", "has 3 values but x has 2"),
        ("c = viz.chart('c', x=[1])\nc.line('a', ['many'])\nviz.step('t', 'e')", "must hold finite numbers"),
        ("c = viz.chart('c', x=[1])\nc.line('a', [1])\nviz.step('t', 'e', hl=[('c', 'b', 'found')])", "line name"),
        ("d = viz.diagram('d')\nfor i in range(17):\n    d.box(i)\nviz.step('t', 'e')", "keep it to 16"),
        ("q = viz.sequence('q', ['a'])\nq.send('a', 'b')\nviz.step('t', 'e')", "no actor 'b'"),
        ("q = viz.sequence('q', ['a'])\nviz.step('t', 'e', hl=[('q', 0, 'current')])", "no message 0 yet"),
        ("q = viz.sequence('q', 'abcdefg')\nviz.step('t', 'e')", "keep it to 6"),
        ("n = viz.network('n', [2, 9])\nviz.step('t', 'e')", "keep it to 8"),
        ("n = viz.network('n', [2, 1])\nn.set_value(1, 1, 3)\nviz.step('t', 'e')", "no neuron (1, 1)"),
        ("t = viz.timeline('t', ['A'])\nt.span('B', 0, 1)\nviz.step('t', 'e')", "no lane 'B'"),
        ("t = viz.timeline('t', ['A'])\nt.span('A', 3, 1)\nviz.step('t', 'e')", "ends (1) before it starts"),
    ],
)
def test_concept_mistakes_are_explained(source, message):
    out = run("import viz\n" + source)
    assert not out["ok"] and message in out["error"], out


def test_the_schema_repairs_what_a_hand_written_concept_scene_gets_wrong():
    scene = Scene.model_validate(
        {
            "title": "t",
            "summary": "s",
            "structures": [{"id": "c", "type": "chart", "label": "c"}, {"id": "d", "type": "diagram", "label": "d"}],
            "steps": [
                {
                    "title": "x",
                    "explanation": "y",
                    "states": [
                        {
                            "structure": "c",
                            "series": [{"name": "a", "values": ["1", "x"]}, {"name": "b", "values": ["1", "2"]}],
                        },
                        {
                            "structure": "d",
                            "nodes": [{"id": "A", "parent": "B"}, {"id": "B", "parent": "A"}],
                            "edges": [{"source": "A", "target": "Z"}],
                        },
                    ],
                }
            ],
        }
    )
    chart, diagram = scene.steps[0].states
    assert chart.items == ["1", "2"] and [s.name for s in chart.series] == ["b"]
    assert diagram.edges == [] and diagram.nodes[0].parent is None and diagram.nodes[1].parent == "A"


def test_the_schema_repairs_a_hand_written_network_and_timeline():
    scene = Scene.model_validate(
        {
            "title": "t",
            "summary": "s",
            "structures": [{"id": "n", "type": "network", "label": "n"}, {"id": "t", "type": "timeline", "label": "t"}],
            "steps": [
                {
                    "title": "x",
                    "explanation": "y",
                    "states": [
                        {
                            "structure": "n",
                            "nodes": [{"id": "L0"}, {"id": "a", "parent": "L0"}, {"id": "b", "parent": "L9"}],
                            "edges": [{"source": "a", "target": "b"}],
                        },
                        {
                            "structure": "t",
                            "spans": [
                                {"lane": "P1", "start": 3, "end": 1},
                                {"lane": "P2", "start": 0, "end": 1},
                            ],
                        },
                    ],
                }
            ],
        }
    )
    net, time = scene.steps[0].states
    assert [n.id for n in net.nodes] == ["L0", "a"] and net.edges == []
    assert time.items == ["P1", "P2"] and (time.spans[0].start, time.spans[0].end) == (1, 3)


def test_the_schema_repairs_a_hand_written_sequence():
    scene = Scene.model_validate(
        {
            "title": "t",
            "summary": "s",
            "structures": [{"id": "q", "type": "sequence", "label": "q"}],
            "steps": [
                {
                    "title": "x",
                    "explanation": "y",
                    "states": [
                        {
                            "structure": "q",
                            "nodes": [{"id": "a"}, {"id": "a"}, {"id": "b", "parent": "a"}],
                            "edges": [{"source": "a", "target": "b"}, {"source": "a", "target": "z"}]
                            + [{"source": "b", "target": "a"}] * 25,
                        }
                    ],
                }
            ],
        }
    )
    state = scene.steps[0].states[0]
    assert [n.id for n in state.nodes] == ["a", "b"] and state.nodes[1].parent is None
    assert len(state.edges) == 20 and state.edges[0].target == "b"
