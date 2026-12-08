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


@pytest.mark.parametrize(
    "source, message",
    [
        ("d = viz.diagram('d')\nd.box('A', inside='B')\nviz.step('t', 'e')", "no region 'B'"),
        ("d = viz.diagram('d')\nd.box('A')\nd.arrow('A', 'Z')\nviz.step('t', 'e')", "no box 'Z'"),
        ("c = viz.chart('c', x=[1, 2])\nc.line('a', [1, 2, 3])\nviz.step('t', 'e')", "has 3 values but x has 2"),
        ("c = viz.chart('c', x=[1])\nc.line('a', ['many'])\nviz.step('t', 'e')", "must hold finite numbers"),
        ("c = viz.chart('c', x=[1])\nc.line('a', [1])\nviz.step('t', 'e', hl=[('c', 'b', 'found')])", "line name"),
        ("d = viz.diagram('d')\nfor i in range(17):\n    d.box(i)\nviz.step('t', 'e')", "keep it to 16"),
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
