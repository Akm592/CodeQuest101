"""Check the Python solutions shown in the visualizers' "How it works" guides.

The guides offer these as copy-paste interview answers, so they have to be
right. Each one is loaded from src/lib/guides/python and checked against an
independent brute force on small random inputs, plus the answers the
visualizer pages show for their own demo inputs.

Run: python3 scripts/check_guide_solutions.py
"""

import contextlib
import importlib.util
import io
import itertools
import math
import random
import re
import sys
from functools import lru_cache
from pathlib import Path

# Importing the solutions would otherwise drop a __pycache__ into src/.
sys.dont_write_bytecode = True

PY_DIR = Path(__file__).resolve().parent.parent / "src" / "lib" / "guides" / "python"
rng = random.Random(1234)
failures = []


def load(name):
    """Import a solution file, swallowing its example print."""
    spec = importlib.util.spec_from_file_location(name, PY_DIR / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    with contextlib.redirect_stdout(io.StringIO()):
        spec.loader.exec_module(module)
    return module


def check(label, ok):
    print(f"  {'ok  ' if ok else 'FAIL'} {label}")
    if not ok:
        failures.append(label)


def random_word(alphabet="abc", max_len=6):
    return "".join(rng.choice(alphabet) for _ in range(rng.randint(0, max_len)))


print("\ninterview teaching templates")
components = PY_DIR.parents[2] / "components" / "patterns"
binary_template = re.search(r"<pre[^>]*>\s*\{`(.*?)`\}\s*</pre>", (components / "BinarySearchPage.tsx").read_text(), re.S).group(1)
for threshold, expected in ((0, 1), (4, 4), (10, None)):
    namespace = {"lo": 1, "hi": 9, "ok": lambda m, threshold=threshold: m >= threshold}
    exec("def run_template():\n" + "\n".join("    " + line for line in binary_template.splitlines()), namespace)
    check(f"binary-search template returns {expected} for threshold {threshold}", namespace["run_template"]() == expected)

window_template = re.search(r"<pre[^>]*>\s*\{`(.*?)`\}\s*</pre>", (components / "SlidingWindowPage.tsx").read_text(), re.S).group(1)
for s, expected in (("", 0), ("abcabcbb", 3), ("bbbbb", 1)):
    counts = {}
    def add(c):
        counts[c] = counts.get(c, 0) + 1
    def remove(c):
        counts[c] -= 1
    namespace = {"s": s, "add": add, "remove": remove, "window_is_broken": lambda: any(n > 1 for n in counts.values())}
    exec("def run_template():\n" + "\n".join("    " + line for line in window_template.splitlines()) + "\n    return best", namespace)
    check(f"sliding-window template handles {s!r}", namespace["run_template"]() == expected)


# --- Edit distance -----------------------------------------------------------
print("edit_distance")
edit_distance = load("edit_distance").edit_distance


def edit_brute(a, b):
    @lru_cache(maxsize=None)
    def go(i, j):
        if i == len(a):
            return len(b) - j
        if j == len(b):
            return len(a) - i
        if a[i] == b[j]:
            return go(i + 1, j + 1)
        return 1 + min(go(i + 1, j + 1), go(i + 1, j), go(i, j + 1))

    return go(0, 0)


check("kitten -> sitting is 3", edit_distance("kitten", "sitting") == 3)
check("identical strings are 0", edit_distance("flaw", "flaw") == 0)
check("matches brute force on 300 random pairs",
      all(edit_distance(a, b) == edit_brute(a, b)
          for a, b in ((random_word(), random_word()) for _ in range(300))))

# --- LCS ---------------------------------------------------------------------
print("lcs")
lcs = load("lcs").longest_common_subsequence


def is_subsequence(s, of):
    it = iter(of)
    return all(ch in it for ch in s)


def lcs_len_brute(a, b):
    for k in range(min(len(a), len(b)), -1, -1):
        for idx in itertools.combinations(range(len(a)), k):
            if is_subsequence("".join(a[i] for i in idx), b):
                return k
    return 0


check('kitten / sitting -> "ittn"', lcs("kitten", "sitting") == "ittn")
pairs = [(random_word(max_len=7), random_word(max_len=7)) for _ in range(300)]
check("is a common subsequence of maximum length (300 random pairs)",
      all(is_subsequence(lcs(a, b), a) and is_subsequence(lcs(a, b), b)
          and len(lcs(a, b)) == lcs_len_brute(a, b) for a, b in pairs))

# --- Knapsack ----------------------------------------------------------------
print("knapsack")
knapsack = load("knapsack").knapsack
page_items = [("A", 5, 10), ("B", 4, 40), ("C", 6, 30), ("D", 3, 50)]


def knapsack_brute(items, cap):
    best = 0
    for r in range(len(items) + 1):
        for combo in itertools.combinations(items, r):
            if sum(w for _, w, _ in combo) <= cap:
                best = max(best, sum(v for _, _, v in combo))
    return best


check("page demo, capacity 10 -> 90 with B + D", knapsack(page_items, 10) == (90, ["B", "D"]))
ok = True
for _ in range(300):
    items = [(chr(65 + i), rng.randint(1, 8), rng.randint(1, 30)) for i in range(rng.randint(0, 6))]
    cap = rng.randint(0, 16)
    value, taken = knapsack(items, cap)
    chosen = [it for it in items if it[0] in taken]
    ok &= (value == knapsack_brute(items, cap)
           and sum(w for _, w, _ in chosen) <= cap
           and sum(v for _, _, v in chosen) == value)
check("optimal, feasible, and the taken items add up (300 random cases)", ok)

# --- N-Queens ----------------------------------------------------------------
print("n_queens")
solve = load("n_queens").solve_n_queens
known = [1, 0, 0, 2, 10, 4, 40, 92]
check("solution counts for n = 1..8 are 1,0,0,2,10,4,40,92",
      [len(solve(n)) for n in range(1, 9)] == known)


def valid(board):
    return all(board[i] != board[j] and abs(board[i] - board[j]) != j - i
               for i in range(len(board)) for j in range(i + 1, len(board)))


six = solve(6)
check("every 6x6 solution is conflict-free and distinct",
      all(valid(b) for b in six) and len({tuple(b) for b in six}) == len(six))

# --- Topological sort --------------------------------------------------------
print("topological_sort")
topo = load("topological_sort").topological_sort
courses = ["intro", "data", "algos", "discrete", "os", "compilers"]
prereqs = [("intro", "data"), ("intro", "discrete"), ("data", "algos"),
           ("discrete", "algos"), ("data", "os"), ("algos", "compilers")]


def respects(order, nodes, edges):
    pos = {v: i for i, v in enumerate(order)}
    return sorted(order) == sorted(nodes) and all(pos[u] < pos[v] for u, v in edges)


check("page DAG order respects every prerequisite", respects(topo(courses, prereqs), courses, prereqs))
check("page DAG plus compilers -> intro is reported as a cycle",
      topo(courses, prereqs + [("compilers", "intro")]) is None)
ok = True
for _ in range(200):
    n = rng.randint(1, 8)
    nodes = [str(i) for i in range(n)]
    perm = nodes[:]
    rng.shuffle(perm)
    dag = [(perm[i], perm[j]) for i in range(n) for j in range(i + 1, n) if rng.random() < 0.3]
    order = topo(nodes, dag)
    ok &= order is not None and respects(order, nodes, dag)
    if dag:  # the reverse of an existing edge always closes a two-node cycle
        u, v = rng.choice(dag)
        cyclic = dag + [(v, u)]
        ok &= topo(nodes, cyclic) is None
check("random DAGs sort correctly, and adding a back edge is caught (200 cases)", ok)

# --- Kruskal + Union-Find ----------------------------------------------------
print("kruskal_union_find")
kruskal = load("kruskal_union_find").kruskal
weighted = [("A", "B", 2), ("A", "C", 3), ("B", "C", 1), ("B", "D", 4),
            ("C", "E", 6), ("D", "E", 5), ("D", "F", 7), ("E", "F", 2)]


def spans(nodes, edges):
    parent = {x: x for x in nodes}

    def find(x):
        while parent[x] != x:
            x = parent[x]
        return x

    for u, v, _ in edges:
        ru, rv = find(u), find(v)
        if ru == rv:
            return False
        parent[ru] = rv
    return len({find(x) for x in nodes}) == 1


def mst_brute(nodes, edges):
    return min(sum(w for _, _, w in combo)
               for combo in itertools.combinations(edges, len(nodes) - 1) if spans(nodes, combo))


tree = kruskal("ABCDEF", weighted)
check("page graph: 5 edges, total weight 14 (the brute-force minimum)",
      len(tree) == 5 and sum(w for _, _, w in tree) == 14 == mst_brute("ABCDEF", weighted))
ok = True
for _ in range(150):
    n = rng.randint(2, 6)
    nodes = [str(i) for i in range(n)]
    edges = [(nodes[i - 1], nodes[i], rng.randint(1, 9)) for i in range(1, n)]  # connected
    edges += [(u, v, rng.randint(1, 9)) for u, v in itertools.combinations(nodes, 2) if rng.random() < 0.4]
    tree = kruskal(nodes, edges)
    ok &= spans(nodes, tree) and sum(w for _, _, w in tree) == mst_brute(nodes, edges)
check("random connected graphs: a spanning tree of minimum weight (150 cases)", ok)

# --- Trie --------------------------------------------------------------------
print("trie")
Trie = load("trie").Trie
trie = Trie()
words = ["cat", "car", "card", "care", "dog", "do"]
for w in words:
    trie.insert(w)
check('search("card") finds a stored word', trie.search("card"))
check('search("ca") is false: a prefix is not a word', not trie.search("ca"))
check('search("cab") is false: the path falls off', not trie.search("cab"))
check('starts_with("ca") -> car, card, care, cat', trie.starts_with("ca") == ["car", "card", "care", "cat"])
check('starts_with("x") -> nothing', trie.starts_with("x") == [])
ok = True
for _ in range(100):
    stored = {random_word("ab", 5) for _ in range(rng.randint(0, 8))}
    t = Trie()
    for w in stored:
        t.insert(w)
    probe = random_word("ab", 5)
    ok &= t.search(probe) == (probe in stored)
    ok &= t.starts_with(probe) == sorted(w for w in stored if w.startswith(probe))
check("random word sets: search and starts_with agree with a set (100 cases)", ok)

print("\ngradient descent")
gd = load("gradient_descent")
bowl, _ = gd.gradient_descent(lambda p: [2 * p[0], 2 * p[1]], [-2.4, 1.5], lr=0.3)
check("reaches the bottom of x² + y²", abs(bowl[0]) < 1e-5 and abs(bowl[1]) < 1e-5)
_, plain_path = gd.gradient_descent(gd.valley_grad, [-2.6, 1.2], lr=0.1)
end, mom_path = gd.gradient_descent(gd.valley_grad, [-2.6, 1.2], lr=0.1, momentum=0.8)
check("momentum reaches the valley floor in fewer steps", len(mom_path) < len(plain_path) and abs(end[0]) < 1e-4)
first = gd.adam(gd.valley_grad, [-2.6, 1.2], lr=0.1, steps=1)
check("Adam's first step is lr in every direction (bias correction)", abs(abs(first[0] + 2.6) - 0.1) < 1e-6 and abs(abs(first[1] - 1.2) - 0.1) < 1e-6)
end = gd.adam(gd.valley_grad, [-2.6, 1.2], lr=0.1, steps=400)
check("Adam reaches the valley floor", abs(end[0]) < 1e-2 and abs(end[1]) < 1e-2)
xs = [rng.uniform(-1, 1) for _ in range(40)]
ys = [2 * x + 1 + rng.gauss(0, 0.3) for x in xs]
mx, my = sum(xs) / 40, sum(ys) / 40
slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
ok = True
for size in (40, 8, 1):
    w, b = gd.minibatch_sgd(xs, ys, lr=0.05 if size == 1 else 0.1, batch_size=size, epochs=300)
    ok &= abs(w - slope) < 0.1 and abs(b - (my - slope * mx)) < 0.1
check("batch, mini-batch and SGD all land near the least-squares line", ok)

print("\nlinear regression")
lr_mod = load("linear_regression")
ok = True
for _ in range(100):
    n = rng.randint(3, 20)
    xs = [rng.uniform(0, 10) for _ in range(n)]
    if max(xs) - min(xs) < 0.5:
        continue
    ys = [rng.uniform(-1, 1) * 3 + 0.7 * x for x in xs]
    mx, my = sum(xs) / n, sum(ys) / n
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    got = lr_mod.fit_line(xs, ys)
    ok &= abs(got[0] - slope) < 1e-4 and abs(got[1] - (my - slope * mx)) < 1e-3
check("matches the closed-form least-squares line (100 random sets)", ok)
slope, intercept = lr_mod.fit_line_exact([1, 2, 3, 4, 5], [2, 4, 5, 4, 5])
check("the page's 5-point example: slope 0.6, intercept 2.2", abs(slope - 0.6) < 1e-12 and abs(intercept - 2.2) < 1e-12)
check("R² of that line is 0.6", abs(lr_mod.r_squared([1, 2, 3, 4, 5], [2, 4, 5, 4, 5], slope, intercept) - 0.6) < 1e-12)
ys5 = [2, 4, 5, 4, 5]
check("R² of always predicting the mean is 0", abs(lr_mod.r_squared([1, 2, 3, 4, 5], ys5, 0, 4) - 0) < 1e-12)
check("R² is undefined for constant targets", math.isnan(lr_mod.r_squared([1, 3], [4, 4], 0, 4)))
check("oscillating regression does not falsely converge", lr_mod.fit_line([1, 3], [2, 4], lr=1, epochs=10) == (0, 0))

print("\nk-means")
km = load("k_means")
ok = True
for _ in range(60):
    pts = [(rng.uniform(0, 10), rng.uniform(0, 10)) for _ in range(rng.randint(6, 30))]
    k = rng.randint(1, 4)
    centres, labels = km.k_means(pts, k, seed=rng.randint(0, 999))
    d2 = lambda a, b: (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2
    ok &= all(d2(p, centres[lab]) <= min(d2(p, c) for c in centres) + 1e-9 for p, lab in zip(pts, labels))
    for c in range(k):
        members = [p for p, lab in zip(pts, labels) if lab == c]
        if members:
            ok &= abs(centres[c][0] - sum(p[0] for p in members) / len(members)) < 1e-9
check("every point is on its nearest centre, every centre is its points' mean (60 cases)", ok)
centres, labels = km.k_means([(2, 2)] * 4, 3, seed=0)
check("k-means++ handles identical points", centres == [(2, 2)] * 3 and labels == [0] * 4)

print("\nself-attention")
sa = load("self_attention")
_, weights = sa.self_attention(sa.X, sa.Wq, sa.I, sa.I)
check("every row of weights sums to 1", all(abs(sum(r) - 1) < 1e-12 for r in weights))
it = sa.words.index("it")
check('"it" attends most to "cat" (the page\'s example)', sa.words[max(range(len(sa.words)), key=lambda j: weights[it][j])] == "cat")
rows = [[rng.uniform(-1, 1) for _ in range(3)] for _ in range(4)]
eye = [[1 if i == j else 0 for j in range(3)] for i in range(3)]
out, w = sa.self_attention(rows, eye, eye, eye)
manual = [sum(w[0][j] * rows[j][f] for j in range(4)) for f in range(3)]
check("output is the weights times the values", all(abs(a - b) < 1e-12 for a, b in zip(out[0], manual)))
_, wm = sa.self_attention(sa.X, sa.Wq, sa.I, sa.I, causal=True)
check("causal mask: no word attends to a later word", all(wm[i][j] == 0 for i in range(len(wm)) for j in range(i + 1, len(wm))))
check("causal mask: rows still sum to 1", all(abs(sum(r) - 1) < 1e-12 for r in wm))
hx = [[1, 0, 0], [0, 1, 0], [1, 0, 1]]
_, hw = sa.self_attention(hx, [[0, 2], [2, 0], [0, 0]], [[1, 0], [0, 1], [0, 0]], [[1, 0], [0, 1], [0, 1]])
check("the page's cats/chase/mice example: cats gives 0.6728 to chase", abs(hw[0][1] - 0.6728) < 1e-4)

print("\nnext-token sampling")
smp = load("sampling")
p = smp.next_token_probs(smp.logits, temperature=1.0, top_k=3)
check("top-k = 3 keeps three words and sums to 1", sum(1 for v in p if v > 0) == 3 and abs(sum(p) - 1) < 1e-12)
p = smp.next_token_probs(smp.logits, temperature=0.05)
check("temperature near 0 picks the top word", p[0] > 0.999)
p = smp.next_token_probs(smp.logits, temperature=1.0, top_p=0.95)
kept = sorted((v for v in p if v > 0), reverse=True)
full = smp.next_token_probs(smp.logits)
check("top-p keeps the smallest set reaching p", sum(full[:len(kept)]) >= 0.95 and sum(full[:len(kept) - 1]) < 0.95)
draws = [smp.sample_next(smp.logits, rng=rng) for _ in range(20000)]
check("sampling frequencies match the probabilities", all(abs(draws.count(i) / 20000 - v) < 0.02 for i, v in enumerate(full)))
check("top-p uses the rescaled top-k distribution", smp.next_token_probs([6.1, 5.6, 5.3, 5.1], top_k=2, top_p=0.5) == [1, 0, 0, 0])

print("\nbeam search decoding")
dec = load("decoding")
brng = random.Random(4321)  # its own stream, so later checks see the same random inputs
check("width 1 is greedy: very nice. (0.066)", dec.beam_search(dec.weather, width=1) == (["very", "nice", "."], dec.beam_search(dec.weather, width=1)[1]) and abs(dec.beam_search(dec.weather, width=1)[1] - 0.066) < 1e-12)
check("width 2 finds sunny and warm (0.168)", dec.beam_search(dec.weather, width=2)[0] == ["sunny", "and", "warm"])
check("width 3 finds the raw best, cold. (0.175)", dec.beam_search(dec.weather, width=3)[0] == ["cold", "."])
check("alpha = 1 prefers sunny and warm", dec.beam_search(dec.weather, width=3, alpha=1.0)[0] == ["sunny", "and", "warm"])


def random_model(depth_cap):
    words = ["a", "b", "c", dec.END]
    table = {}

    def fill(prefix):
        if prefix and (prefix[-1] == dec.END or len(prefix) >= depth_cap):
            return
        options = brng.sample(words, brng.randint(1, 4))
        weights = [brng.random() + 0.05 for _ in options]
        table[" ".join(prefix)] = {w: x / sum(weights) for w, x in zip(options, weights)}
        for w in options:
            fill(prefix + [w])

    fill([])
    return lambda ws: table[" ".join(ws)], table


def all_sentences(table, depth_cap, prefix=(), logp=0.0):
    key = " ".join(prefix)
    if prefix and (prefix[-1] == dec.END or len(prefix) >= depth_cap):
        yield list(prefix), logp
        return
    for w, p in table[key].items():
        yield from all_sentences(table, depth_cap, prefix + (w,), logp + math.log(p))


ok_wide = ok_greedy = True
for _ in range(300):
    cap = brng.randint(1, 4)
    f, table = random_model(cap)
    alpha = brng.choice([0.0, 0.5, 1.0])
    sc = lambda c: c[1] / (len(c[0]) ** alpha)
    best = max(sc(c) for c in all_sentences(table, cap))
    words, prob = dec.beam_search(f, width=10_000, max_len=cap, alpha=alpha)
    ok_wide &= abs(math.log(prob) / (len(words) ** alpha) - best) < 1e-9
    g, ws = [], []
    while not (g and (g[-1] == dec.END or len(g) >= cap)):
        nxt = table[" ".join(g)]
        g.append(max(sorted(nxt), key=lambda w: nxt[w]))
    ok_greedy &= dec.beam_search(f, width=1, max_len=cap, alpha=alpha)[0] == g
check("a beam wide enough to keep everything matches brute force (300 random models)", ok_wide)
check("width 1 matches step-by-step greedy (300 random models)", ok_greedy)

print("\nLRU cache (system design: caching)")
lru = load("lru_cache")
lrng = random.Random(2468)  # its own stream, so later checks see the same random inputs


def brute_lru(capacity, ops):
    """A plain list, most recently used last: obviously right, O(n) per step."""
    order, values, out = [], {}, []
    for op, key, value in ops:
        if op == "get":
            if key in values:
                order.remove(key)
                order.append(key)
                out.append(values[key])
            else:
                out.append(None)
        elif capacity > 0:
            if key in values:
                order.remove(key)
            elif len(order) >= capacity:
                del values[order.pop(0)]
            order.append(key)
            values[key] = value
    return out, order


ok = True
for _ in range(500):
    cap = lrng.randint(0, 5)
    ops = [(lrng.choice(["get", "put"]), lrng.randint(0, 7), lrng.randint(0, 99)) for _ in range(lrng.randint(1, 40))]
    c = lru.LRUCache(cap)
    got = [c.get(k) if op == "get" else c.put(k, v) for op, k, v in ops]
    want, order = brute_lru(cap, ops)
    ok &= [g for (op, _, _), g in zip(ops, got) if op == "get"] == want and list(c.data) == order
check("LRUCache matches a brute-force list on 500 random runs", ok)
c = lru.LRUCache(3)
h = 0
for k in "ABCABDAEFGAB":
    h += c.get(k) is not None
    lru.read(c, k, lru.database)
check("the page's walkthrough: 3 hits, ends with G, A, B", h == 3 and list(c.data) == ["G", "A", "B"])

print("\nload balancer (system design: load balancing)")
lb = load("load_balancer")
brng = random.Random(1357)  # its own stream, so later checks see the same random inputs


def brute_waits(durations, n, choose):
    """Tick by tick: each server runs its queue one unit of work per tick."""
    queues = [[] for _ in range(n)]  # [request, remaining]
    started = {}
    for t in range(len(durations) + sum(durations) + 1):
        for q in queues:  # finish work from the previous tick
            if q and q[0][1] == 0:
                q.pop(0)
        if t < len(durations):
            i = choose([len(q) for q in queues])
            queues[i].append([t, durations[t]])
        for q in queues:
            if q:
                started.setdefault(q[0][0], t)
                q[0][1] -= 1
    waits = [started[r] - r for r in range(len(durations))]
    return sum(waits), max(waits)


ok = True
for _ in range(300):
    n = brng.randint(1, 5)
    ds = [brng.randint(1, 6) for _ in range(brng.randint(1, 15))]
    ok &= lb.simulate(ds, n, lb.LeastConnections()) == brute_waits(ds, n, lambda load: load.index(min(load)))
    rr = lb.RoundRobin(n)
    turn = iter(range(10**6))
    ok &= lb.simulate(ds, n, rr) == brute_waits(ds, n, lambda load: next(turn) % n)
check("simulate matches a tick-by-tick brute force on 300 random runs", ok)
ok = True
for _ in range(300):
    busy = [brng.randint(0, 9) for _ in range(brng.randint(2, 6))]
    seed = brng.randint(0, 999)
    a, b = random.Random(seed).sample(range(len(busy)), 2)  # the same two it will draw
    pick = lb.PowerOfTwo(seed=seed).pick(busy)
    ok &= pick in (a, b) and busy[pick] == min(busy[a], busy[b])
    ok &= lb.LeastConnections().pick(busy) == busy.index(min(busy))
check("least connections picks the least loaded; best of two picks one of its two samples", ok)
check("the page's walkthrough: round robin waits 7 ticks (3 at most), least connections 0",
      lb.simulate(lb.durations, 3, lb.RoundRobin(3)) == (7, 3) and lb.simulate(lb.durations, 3, lb.LeastConnections()) == (0, 0))

print("\nconsistent hashing (system design)")
ch = load("consistent_hash")
crng = random.Random(2468)  # its own stream, so later checks see the same random inputs
check("hash32 matches the page's TypeScript hash",
      [ch.hash32(s) for s in ["alice", "A#0", "key:0", ""]] == [3927234078, 2353899868, 4254417365, 2872998923])


def brute_owner(servers, vnodes, key):
    """Scan every spot: the smallest position at or after the key's, else the smallest overall."""
    spots = sorted((ch.hash32(f"{s}#{v}"), s) for s in servers for v in range(vnodes))
    h = ch.hash32(key)
    after = [t for t in spots if t[0] >= h]
    return (after or spots)[0][1]


ok_owner = ok_moves = ok_copies = True
for _ in range(150):
    servers = [f"s{crng.randint(0, 999)}" for _ in range(crng.randint(1, 6))]
    servers = list(dict.fromkeys(servers))
    vnodes = crng.randint(1, 8)
    ring = ch.HashRing(vnodes)
    for s in servers:
        ring.add(s)
    keys = [f"k{crng.randint(0, 10**6)}" for _ in range(40)]
    ok_owner &= all(ring.get(k) == brute_owner(servers, vnodes, k) for k in keys)
    before = {k: ring.get(k) for k in keys}
    ring.add("new")
    ok_moves &= all(ring.get(k) in (before[k], "new") for k in keys)  # keys only ever move to the new server
    ring.remove("new")
    ok_moves &= all(ring.get(k) == before[k] for k in keys)  # removing it puts them back
    n = crng.randint(1, len(servers))
    copies = ring.get_n(keys[0], n)
    ok_copies &= len(copies) == n == len(set(copies)) and copies[0] == ring.get(keys[0])
check("get matches a scan of every spot on 150 random rings", ok_owner)
check("adding a server only moves keys to it; removing it puts them back", ok_moves)
check("get_n returns n different servers, starting with the owner", ok_copies)
ring = ch.HashRing(vnodes=1)
for s in "ABCD":
    ring.add(s)
before = {k: ring.get(k) for k in ch.keys}
ring.add("E")
check("the page's walkthrough: erin, trent and walter move to E",
      sorted(k for k in ch.keys if ring.get(k) != before[k]) == ["erin", "trent", "walter"]
      and all(ring.get(k) == "E" for k in ["erin", "trent", "walter"]))

print("\nupi payment saga (system design)")
us = load("upi_saga")
urng = random.Random(1357)  # its own stream, so later checks see the same random inputs
FAULTS = [None, "refused", "lost", "late"]
ok_total = ok_state = ok_repeat = True
for debit in FAULTS:
    for credit in FAULTS:
        a, b, sw = us.Bank(2000), us.Bank(300), us.Switch()
        first = sw.pay("T", a, b, 500, debit=debit, credit=credit)
        ok_state &= first == ("FAILED" if debit or credit == "refused" else "PENDING" if credit else "SUCCESS")
        final = sw.reconcile("T", a, b)
        want = (1500, 800) if debit is None and credit in (None, "late") else (2000, 300)
        ok_total &= (a.balance, b.balance) == want and final == ("SUCCESS" if want[0] == 1500 else "FAILED")
        sw.pay("T", a, b, 500)  # the same ID again must change nothing
        ok_repeat &= (a.balance, b.balance) == want
check("all 16 fault pairs: every payment ends fully done or fully undone", ok_total)
check("only a credit with no reply is left pending", ok_state)
check("repeating a payment ID never pays twice", ok_repeat)
ok = True
for _ in range(200):
    banks, sw = [us.Bank(urng.randint(0, 3000)) for _ in range(4)], us.Switch()
    total = sum(x.balance for x in banks)
    jobs = []
    for t in range(25):
        p, q = urng.sample(banks, 2)
        sw.pay(t, p, q, urng.randint(1, 900), debit=urng.choice(FAULTS), credit=urng.choice(FAULTS))
        jobs.append((t, p, q))
    for t, p, q in jobs:
        sw.reconcile(t, p, q)
    ok &= sum(x.balance for x in banks) == total and "PENDING" not in sw.status.values()
check("5,000 random payments with faults: no money created or lost", ok)
late = us.Bank(1000)
late.reverse("L")
try:
    late.apply("L", "debit", -100)
    refused = False
except us.Refused:
    refused = True
check("a debit that arrives after its reversal is refused", refused and late.balance == 1000)

print("\nchat message delivery (system design)")
cd = load("chat_delivery")
crng = random.Random(2468)  # its own stream, so later checks see the same random inputs
ok_once = ok_drained = ok_ticks = True
for _ in range(300):
    sv = cd.ChatServer()
    devices = [f"d{i}" for i in range(crng.randint(1, 4))]
    for d in devices:
        sv.register("ravi", d)
    sent = []
    for step in range(crng.randint(5, 30)):
        roll = crng.random()
        if roll < 0.4 or not sent:
            mid = f"m{len(sent)}"
            sent.append(mid)
            sv.send(mid, "ravi", mid)
        elif roll < 0.55:
            sv.send(crng.choice(sent), "ravi", "resend")  # a resend keeps the original id
        elif roll < 0.8:
            sv.connect(crng.choice(devices))
        else:
            sv.disconnect(crng.choice(devices))
        for mid in sent:  # a tick is only shown once it is true
            delivered = any(mid in sv.inbox[d] for d in devices)
            ok_ticks &= (sv.ticks(mid) == "two") == delivered and sv.ticks(mid) != "clock"
    for d in devices:
        sv.connect(d)
    for d in devices:
        ok_once &= sv.inbox[d] == sent  # every message, once each, in order
    ok_drained &= not any(sv.waiting.values())
check("300 random runs: every device gets every message exactly once, in order", ok_once)
check("nothing is left on the server once every device has connected", ok_drained)
check("two ticks appear exactly when some device has the message", ok_ticks)

print("\nvideo upload and encoding")
vp = load("video_pipeline")
vrng = random.Random(1357)  # its own stream, so later checks see the same random inputs
ok_bytes = ok_sent = ok_jobs = ok_publish = True
for _ in range(300):
    video = bytes(vrng.randrange(256) for _ in range(vrng.randint(1, 3000)))
    drops = sorted(vrng.sample(range(1, len(video) + 1), min(len(video), vrng.randint(0, 6))))
    session = vp.UploadSession(len(video))
    sent = 0
    real_put = session.put

    def counting_put(start, chunk, _real=real_put):
        global sent
        sent += len(chunk)
        return _real(start, chunk)

    session.put = counting_put
    ok_bytes &= vp.upload(session, video, drops) == video
    ok_sent &= sent == len(video)  # resuming never re-sends a byte
    ok_bytes &= session.put(0, video[:1]) == (201, None)  # a late, stale retry changes nothing

    pieces = vrng.randint(1, 6)
    versions = ["240p", "720p", "1080p"][: vrng.randint(1, 3)]
    q = vp.EncodeQueue(pieces, versions, timeout=vrng.randint(1, 4))
    t, published_early = 0, False
    while not q.live(pieces, versions) and t < 10_000:
        job = q.take(now=t)
        if job and vrng.random() > 0.3:  # 30% of machines die holding their job
            q.finish(job)
        t += 1
        published_early |= q.live(pieces, versions) and len(q.done) != pieces * len(versions)
    ok_jobs &= q.done == {(p, v) for p in range(pieces) for v in versions}
    ok_publish &= q.live(pieces, versions) and not published_early
check("300 random uploads with drops: the server ends with exactly the file", ok_bytes)
check("resuming sends every byte exactly once", ok_sent)
check("every piece of every version is encoded, though machines die", ok_jobs)
check("the video is published only when every job is done", ok_publish)

print("\nshared document editing")
ot = load("doc_ot")
orng = random.Random(2468)  # its own stream, so later checks see the same random inputs


def random_change(text):
    at = orng.randint(0, len(text))
    cut = orng.randint(0, min(3, len(text) - at))
    parts = [at, "".join(orng.choice("abc") for _ in range(orng.randint(0, 3))), -cut, len(text) - at - cut]
    return [x for x in parts if x]


ok_pair = ok_same = ok_once = ok_list = True
for _ in range(3000):
    text = random_word(max_len=8)
    a, b = random_change(text), random_change(text)
    a2, b2 = ot.transform(a, b)
    ok_pair &= ot.apply(ot.apply(text, a), b2) == ot.apply(ot.apply(text, b), a2)
for _ in range(400):
    server = ot.Server()
    people = [ot.Browser(name) for name in ("a", "b", "c")[: orng.randint(2, 3)]]
    made = 0
    for turn in range(400):
        person = orng.choice(people)
        action = orng.random()
        if turn < 40 and action < 0.4:
            person.edit(random_change(person.text))
            made += 1
        elif action < 0.7:
            message = person.next_to_send()
            if message:
                for _ in range(orng.randint(0, 2)):  # lost, sent once, or sent twice
                    server.receive(*message)
        elif person.seen < len(server.changes):
            person.hear(server)
    while any(p.sent or p.waiting or p.seen < len(server.changes) for p in people):
        for person in people:
            message = person.next_to_send()
            if message:
                server.receive(*message)
            while person.seen < len(server.changes):
                person.hear(server)
    ok_same &= all(p.text == server.text for p in people)
    ok_once &= len(server.changes) == made
    replay = ""
    for change in server.changes:
        replay = ot.apply(replay, change)
    ok_list &= replay == server.text
check("3,000 random pairs of changes: either order gives the same text", ok_pair)
check("400 random sessions of two or three people end with equal copies", ok_same)
check("lost and repeated messages never save a change twice or lose one", ok_once)
check("playing the list of changes gives the document", ok_list)

print("\ntiny neural network")
mlp = load("tiny_mlp")
data = [(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.randint(0, 1)) for _ in range(12)]


def grad_check(net):
    grads = net.gradients(data)
    flat_g = [*grads[0][0], *grads[0][1], *grads[0][2], *grads[0][3], *grads[1], *grads[2], grads[3]]
    params = [(net.W1, (j, i)) for j in range(4) for i in range(2)] + [(net.b1, j) for j in range(4)] + [(net.W2, j) for j in range(4)]
    ok = True
    h = 1e-6
    for (arr, idx), g in zip(params, flat_g):
        def get():
            return arr[idx[0]][idx[1]] if isinstance(idx, tuple) else arr[idx]
        def put(v):
            if isinstance(idx, tuple):
                arr[idx[0]][idx[1]] = v
            else:
                arr[idx] = v
        v0 = get()
        put(v0 + h); up = net.loss(data)
        put(v0 - h); down = net.loss(data)
        put(v0)
        ok &= abs((up - down) / (2 * h) - g) < 1e-6
    net.b2 += h; up = net.loss(data); net.b2 -= 2 * h; down = net.loss(data); net.b2 += h
    ok &= abs((up - down) / (2 * h) - grads[3]) < 1e-6
    return ok


for act in mlp.ACTIVATIONS:
    check(f"backprop gradients match finite differences ({act})", grad_check(mlp.TinyMLP(hidden=4, seed=3, activation=act)))

stable_net = mlp.TinyMLP(hidden=1)
stable_net.W2 = [0]
for logit, label in ((1000, 0), (-1000, 1)):
    stable_net.b2 = logit
    check(f"cross-entropy stays finite and accurate at logit {logit}", stable_net.loss([(0, 0, label)]) == 1000)

xor_net = mlp.TinyMLP(hidden=4, seed=1)
xor_net.train(mlp.xor)
check("learns XOR", [xor_net.predict(x, y) for x, y, _ in mlp.xor] == [0, 0, 1, 1])

print("\ndecision tree")
dt = load("decision_tree")
check("Gini of a 50/50 group is 0.5, of a pure group 0", abs(dt.gini(["a"] * 5 + ["b"] * 5) - 0.5) < 1e-12 and dt.gini(["a"] * 4) == 0)
labels10 = list("AAABAABBBB")
s = dt.best_split([[i + 1] for i in range(10)], labels10)
check("the page's 10-point example splits at 6.5 with weighted Gini 1/6", s[2] == 6.5 and abs(s[0] - 1 / 6) < 1e-12)
ok = True
for _ in range(60):
    n = rng.randint(4, 25)
    rows = [[rng.randint(0, 9), rng.randint(0, 9)] for _ in range(n)]
    labs = [rng.randint(0, 2) for _ in range(n)]
    got = dt.best_split(rows, labs)
    # brute force over every threshold at every value
    best = None
    for f in range(2):
        for t in set(r[f] for r in rows):
            L = [lab for r, lab in zip(rows, labs) if r[f] <= t]
            R = [lab for r, lab in zip(rows, labs) if r[f] > t]
            if L and R:
                sc = len(L) / n * dt.gini(L) + len(R) / n * dt.gini(R)
                best = sc if best is None else min(best, sc)
    ok &= (got is None and best is None) or (got is not None and best is not None and abs(got[0] - best) < 1e-12)
check("best_split finds the lowest weighted Gini (60 random sets)", ok)
ok = True
for _ in range(40):
    n = rng.randint(5, 30)
    rows = [[rng.uniform(0, 10), rng.uniform(0, 10)] for _ in range(n)]
    labs = [rng.randint(0, 1) for _ in range(n)]
    tree = dt.build_tree(rows, labs, max_depth=50)
    ok &= all(dt.predict(tree, r) == lab for r, lab in zip(rows, labs))
check("an unlimited tree fits every training point (distinct values, 40 sets)", ok)

print("\nnaive Bayes")
nbm = load("naive_bayes")
words = "win free money now prize claim cash meeting lunch project notes today monday".split()
ok = True
for _ in range(60):
    texts = [" ".join(rng.choice(words) for _ in range(rng.randint(2, 6))) for _ in range(rng.randint(4, 12))]
    labels = [rng.choice(["spam", "ham"]) for _ in texts]
    if len(set(labels)) < 2:
        continue
    model = nbm.NaiveBayes(alpha=1.0).fit(texts, labels)
    probe = " ".join(rng.choice(words) for _ in range(rng.randint(1, 5)))
    # Independent: multiply the raw probabilities out, then divide by the total.
    raw = {}
    for c in ["spam", "ham"]:
        cnt = {}
        tot = 0
        for t, lab in zip(texts, labels):
            if lab == c:
                for w in t.split():
                    cnt[w] = cnt.get(w, 0) + 1
                    tot += 1
        vocab = {w for t in texts for w in t.split()}
        pr = labels.count(c) / len(labels)
        for w in probe.split():
            if w in vocab:
                pr *= (cnt.get(w, 0) + 1) / (tot + len(vocab))
        raw[c] = pr
    got = model.predict_proba(probe)
    ok &= abs(got["spam"] - raw["spam"] / (raw["spam"] + raw["ham"])) < 1e-9
check("probabilities match multiplying everything out (60 random sets)", ok)
m = nbm.NaiveBayes(alpha=1.0).fit(["a b", "a c", "d e"], ["s", "s", "h"])
check("smoothed word chances add up to 1 over the vocabulary", abs(sum(m.word_prob(w, "s") for w in m.vocab) - 1) < 1e-12)
m0 = nbm.NaiveBayes(alpha=0.0).fit(["free offer", "free cash"], ["spam", "ham"])  # "offer" never appears in ham
check("with alpha = 0 an unseen-in-class word rules the class out", m0.predict_proba("free offer")["ham"] == 0.0)

print("\nevaluation metrics")
em = load("evaluation_metrics")
ok_counts = ok_auc = ok_roc = True
for _ in range(80):
    n = rng.randint(4, 40)
    y = [rng.random() < 0.4 for _ in range(n)]
    if all(y) or not any(y):
        y[0], y[-1] = True, False
    # Two decimals, so ties happen and get exercised.
    sc = [round(rng.random(), 2) for _ in range(n)]
    t = round(rng.random(), 2)
    tp, fp, fn, tn = em.confusion(y, sc, t)
    # Independent: count with list comprehensions.
    ok_counts &= (tp, fp, fn, tn) == (
        sum(1 for a, b in zip(y, sc) if a and b >= t),
        sum(1 for a, b in zip(y, sc) if not a and b >= t),
        sum(1 for a, b in zip(y, sc) if a and b < t),
        sum(1 for a, b in zip(y, sc) if not a and b < t),
    )
    m = em.metrics(tp, fp, fn, tn)
    if m["f1"] is not None:
        ok_counts &= abs(m["f1"] - 2 * tp / (2 * tp + fp + fn)) < 1e-12
    pts = em.roc_curve(y, sc)
    ok_roc &= pts[0] == (0.0, 0.0) and pts[-1] == (1.0, 1.0)
    ok_roc &= all(b[0] >= a[0] and b[1] >= a[1] for a, b in zip(pts, pts[1:]))
    ok_auc &= abs(em.auc(pts) - em.auc_by_pairs(y, sc)) < 1e-12
check("the four counts match a direct count, and F1 = 2TP / (2TP + FP + FN) (80 random sets)", ok_counts)
check("ROC runs from (0, 0) to (1, 1) without stepping back, ties included", ok_roc)
check("area under the ROC curve equals the pairwise win rate, ties counting half", ok_auc)
check("no positive predictions leaves precision undefined, not 0", em.metrics(0, 0, 3, 7)["precision"] is None)
y20 = [1] * 8 + [0] * 12
s20 = [0.95, 0.91, 0.86, 0.78, 0.71, 0.62, 0.44, 0.27, 0.83, 0.66, 0.55, 0.48, 0.38, 0.33, 0.25, 0.19, 0.14, 0.09, 0.06, 0.03]
check("the page's 20 emails give TP 6, FP 3, FN 2, TN 9 at 0.5 and AUC 82/96", em.confusion(y20, s20, 0.5) == (6, 3, 2, 9) and abs(em.auc_by_pairs(y20, s20) - 82 / 96) < 1e-12)

print("\nBPE tokenizer")
bpe = load("bpe_tokenizer")
check("the BPE paper's corpus learns es, est, lo, low first", bpe.train({"low": 5, "lower": 2, "newest": 6, "widest": 3}, 4) == [("e", "s"), ("es", "t"), ("l", "o"), ("lo", "w")])
check("an unseen word is built from learned pieces: lowest = low + est", bpe.encode_word("lowest", bpe.train({"low": 5, "lower": 2, "newest": 6, "widest": 3}, 4)) == ["low", "est"])
ok_seg = ok_join = ok_short = True
for _ in range(60):
    vocab_words = ["".join(rng.choice("abcde") for _ in range(rng.randint(1, 7))) for _ in range(rng.randint(2, 8))]
    corpus = {w: rng.randint(1, 6) for w in vocab_words}
    n = rng.randint(0, 25)
    merges = bpe.train(corpus, n)
    # Independent replay: apply the merges to each training word in the order learned.
    for w in corpus:
        tokens = tuple(w)
        for p in merges:
            tokens = bpe.merge(tokens, p)
        got = bpe.encode_word(w, merges)
        ok_seg &= got == list(tokens)
        ok_join &= "".join(got) == w
    probe = "".join(rng.choice("abcde") for _ in range(rng.randint(1, 10)))
    ok_join &= "".join(bpe.encode_word(probe, merges)) == probe
    total = lambda ms: sum(len(bpe.encode_word(w, ms)) * c for w, c in corpus.items())
    ok_short &= all(total(merges[: k + 1]) < total(merges[:k]) for k in range(len(merges)))
check("encoding a training word replays its training merges exactly (60 random corpora)", ok_seg)
check("tokens always join back into the original word, seen or unseen", ok_join)
check("every merge makes the training text strictly shorter", ok_short)

print("\nmixture of experts")
moe = load("mixture_of_experts")
picked = moe.route(moe.bank)
check("the page's word goes to experts 4 and 1, 69% and 31%", [(e + 1, round(s * 100)) for e, s in picked] == [(4, 69), (1, 31)])
calls = []
spies = [lambda x, i=i: calls.append(i) or list(x) for i in range(4)]
mixed = moe.moe_layer([2.0, 1.0], moe.router, spies)
check("only the 2 chosen experts are ever called", sorted(calls) == [0, 1])
check("shares sum to 1, so experts that copy their input return it", all(abs(a - b) < 1e-12 for a, b in zip(mixed, [2.0, 1.0])))
check("balance loss: 1 when even, near the number of experts when one gets it all", abs(moe.balance_loss([[9, 0, 0], [0, 9, 0], [0, 0, 9]]) - 1) < 1e-12 and moe.balance_loss([[9, 0, 0]] * 3) > 2.9)
places, skipped = moe.send_to_experts([0] * 9 + [1] * 4 + [2] * 2 + [3], 4, factor=2)
check("9 words for 8 places: 1 skips", [len(p) for p in places] == [8, 4, 2, 1] and skipped == [8])

print("\nKV cache")
kv = load("kv_cache")
kv_rng = random.Random(11)   # its own stream, so the checks below keep theirs
ok_same = ok_count = True
for _ in range(50):
    d, n, p = kv_rng.randint(1, 5), kv_rng.randint(2, 9), 0
    p = kv_rng.randint(1, n - 1)
    mat = lambda r, c: [[kv_rng.gauss(0, 1) for _ in range(c)] for _ in range(r)]
    text, mats = mat(n, d), (mat(d, 4), mat(d, 4), mat(d, 3))
    layer = kv.CachedAttention(*mats)
    layer.step(text[:p])
    for i in range(p, n):
        got = layer.step([text[i]])
        want = kv.without_cache(text[:i + 1], *mats)
        ok_same &= all(abs(a - b) < 1e-9 for a, b in zip(got, want))
    ok_count &= len(layer.keys) == len(layer.values) == n
check("every word's result is the same with and without the cache (50 random texts)", ok_same)
check("each word's key and value are made exactly once", ok_count)
check("OPT-13B needs 800 KB for each token, as in the vLLM paper", kv.cache_bytes(1, 40, 40, 128) == 800 * 1024)

print("\nQuantization")
qz = load("quantization")
qz_rng = random.Random(13)   # its own stream, so the checks below keep theirs
ok_half = ok_codes = ok_blocks = True
for _ in range(100):
    nums, bits = [qz_rng.gauss(0, 1) for _ in range(qz_rng.randint(2, 40))], qz_rng.randint(2, 8)
    codes, low, step = qz.quantize_block(nums, bits)
    ok_codes &= min(codes) == 0 and max(codes) == 2 ** bits - 1
    ok_half &= all(abs(a - b) <= step / 2 + 1e-9 for a, b in zip(nums, qz.restore_block(codes, low, step)))
    off = lambda size: sum(abs(a - b) for a, b in zip(nums, qz.round_trip(nums, bits, size)))
    ok_blocks &= off(1) < 1e-9 and len(qz.round_trip(nums, bits, 7)) == len(nums)
check("no number is off by more than half a step (100 random blocks)", ok_half)
check("the codes run from 0 to 2^b - 1", ok_codes)
check("a block of one number comes back exactly, and no number is lost", ok_blocks)
check("a block of equal numbers comes back unchanged", qz.round_trip([2.5] * 5) == [2.5] * 5)
odd = [qz_rng.gauss(0, 0.1) for _ in range(63)] + [5.0]
miss = lambda size: sum(abs(a - b) for a, b in zip(odd[:-1], qz.round_trip(odd, 4, size)))
check("small blocks keep one big number from spoiling the rest", miss(8) < miss(64) / 3)

print("\nLoRA")
lora = load("lora")
lora_rng = random.Random(7)   # its own stream, so the checks below keep theirs
w = [[lora_rng.gauss(0, 1) for _ in range(6)] for _ in range(5)]
frozen = [row[:] for row in w]
x = [lora_rng.gauss(0, 1) for _ in range(6)]
plain = [sum(a * b for a, b in zip(row, x)) for row in w]
adapted = lora.LoRALayer(w, r=2, alpha=4, seed=3)
same = lambda p, q, tol=1e-9: all(abs(a - b) < tol for a, b in zip(p, q))
check("before training, the layer answers exactly like W", same(adapted.forward(x), plain))
goal = [v + 0.5 for v in plain]
# The gradient used for B matches a finite-difference slope of the loss.
loss = lambda layer: sum((o - t) ** 2 for o, t in zip(layer.forward(x), goal)) / 2
probe = lora.LoRALayer(w, r=2, alpha=4, seed=3)
probe.b = [[lora_rng.gauss(0, 0.3) for _ in range(2)] for _ in range(5)]
probe.a = [[lora_rng.gauss(0, 0.3) for _ in range(6)] for _ in range(2)]
slopes = []
for part in (probe.b, probe.a):
    for row in part:
        for k in range(len(row)):
            keep, eps = row[k], 1e-5
            row[k] = keep + eps
            up = loss(probe)
            row[k] = keep - eps
            down = loss(probe)
            row[k] = keep
            slopes.append((up - down) / (2 * eps))
before = [v for part in (probe.b, probe.a) for row in part for v in row]
probe.train_step(x, goal, lr=1e-3)
after = [v for part in (probe.b, probe.a) for row in part for v in row]
check("a training step moves B and A against the true gradient", same([(p - q) / 1e-3 for p, q in zip(before, after)], slopes, 1e-6))
for _ in range(500):
    adapted.train_step(x, goal, lr=0.02)
check("training reaches the goal", same(adapted.forward(x), goal, 1e-4))
check("W is never changed", w == frozen)
check("merging gives the same answers", same([sum(a * b for a, b in zip(row, x)) for row in adapted.merged()], adapted.forward(x)))
check("rank 8 on a 4096-wide matrix trains 65,536 numbers", lora.trained_numbers(4096, 4096, 8) == 65536)

print("\ntransformer layer")
tfm = load("transformer_layer")
d, nh, dff = 8, 2, 16
def rnd(r, c, s=0.4):
    return [[rng.gauss(0, s) for _ in range(c)] for _ in range(r)]
def weights():
    return {"wq": [rnd(d, d // nh) for _ in range(nh)], "wk": [rnd(d, d // nh) for _ in range(nh)], "wv": [rnd(d, d // nh) for _ in range(nh)],
            "wo": rnd(d, d), "w1": rnd(d, dff), "b1": [rng.gauss(0, 0.1) for _ in range(dff)], "w2": rnd(dff, d), "b2": [rng.gauss(0, 0.1) for _ in range(d)]}
close = lambda a, b, tol=1e-9: all(abs(x - y) < tol for r, s in zip(a, b) for x, y in zip(r, s))
ok_pe = all(abs(tfm.positional_encoding(20, 8)[p][2 * i] - math.sin(p / 10000 ** (2 * i / 8))) < 1e-12 and
            abs(tfm.positional_encoding(20, 8)[p][2 * i + 1] - math.cos(p / 10000 ** (2 * i / 8))) < 1e-12 for p in range(20) for i in range(4))
check("positional encoding matches sin/cos of pos / 10000^(2i/d)", ok_pe)
ok_perm = ok_mask = ok_norm = ok_head = True
for _ in range(15):
    n = rng.randint(2, 6)
    x = rnd(n, d, 1.0)
    w = weights()
    # Without positions, attention ignores order: permuting the rows permutes the outputs.
    perm = list(range(n)); rng.shuffle(perm)
    out = tfm.encoder_layer(x, w)
    out_p = tfm.encoder_layer([x[i] for i in perm], w)
    ok_perm &= close([out[i] for i in perm], out_p)
    # Causal mask: row 0 sees only itself, and nothing above the diagonal gets weight.
    _, wts = tfm.attention(x, w["wq"][0], w["wk"][0], w["wv"][0], causal=True)
    ok_mask &= abs(wts[0][0] - 1) < 1e-12 and all(wts[i][j] == 0 for i in range(n) for j in range(i + 1, n))
    # Causal: changing the last token can't change earlier outputs.
    x2 = [r[:] for r in x]; x2[-1] = [v + 1 for v in x2[-1]]
    ok_mask &= close(tfm.encoder_layer(x, w, causal=True)[:-1], tfm.encoder_layer(x2, w, causal=True)[:-1])
    for r in out:
        m = sum(r) / d
        ok_norm &= abs(m) < 1e-9 and abs(sum((v - m) ** 2 for v in r) / d - 1) < 1e-3
    # Independent attention: compute one head with explicit loops over pairs.
    o, _ = tfm.attention(x, w["wq"][1], w["wk"][1], w["wv"][1])
    q, k, v = tfm.matmul(x, w["wq"][1]), tfm.matmul(x, w["wk"][1]), tfm.matmul(x, w["wv"][1])
    for i in range(n):
        e = [math.exp(sum(q[i][t] * k[j][t] for t in range(d // nh)) / math.sqrt(d // nh)) for j in range(n)]
        ref = [sum(e[j] * v[j][c] for j in range(n)) / sum(e) for c in range(d // nh)]
        ok_head &= all(abs(a - b) < 1e-9 for a, b in zip(o[i], ref))
check("without positions, permuting the input only permutes the output (15 random layers)", ok_perm)
check("causal mask: no weight on later words, and later words can't change earlier outputs", ok_mask)
check("every output row has mean 0 and variance 1 after Add & Norm", ok_norm)
check("each head equals softmax(q·k/√d_k)-weighted values, computed pair by pair", ok_head)

print("\nembeddings")
emb = load("embeddings")
ok_cos = ok_near = True
for _ in range(80):
    d = rng.randint(2, 8)
    a = [rng.uniform(-2, 2) for _ in range(d)]
    b = [rng.uniform(-2, 2) for _ in range(d)]
    if not any(a) or not any(b):
        continue
    s = emb.cosine(a, b)
    k = rng.uniform(0.1, 5)
    ok_cos &= -1 - 1e-12 <= s <= 1 + 1e-12 and abs(emb.cosine([x * k for x in a], b) - s) < 1e-9 and abs(emb.cosine(a, a) - 1) < 1e-9
    # Independent: cosine via the law of cosines on the triangle a, b, a - b.
    la, lb = math.dist(a, [0] * d), math.dist(b, [0] * d)
    ok_cos &= abs((la * la + lb * lb - math.dist(a, b) ** 2) / (2 * la * lb) - s) < 1e-9
    table = {f"w{i}": [rng.uniform(-1, 1) for _ in range(d)] for i in range(8)}
    q = [rng.uniform(-1, 1) for _ in range(d)]
    best = max(table, key=lambda w: (emb.cosine(q, table[w]), [-ord(ch) for ch in w]))
    ok_near &= emb.nearest(q, table, k=1)[0][0] == best
check("cosine is in [-1, 1], ignores length, and matches the law of cosines (80 random pairs)", ok_cos)
check("nearest() returns the most similar word", ok_near)
t = {"king": [1, 1, 0, 1, 0, 0], "queen": [1, 0, 1, 1, 0, 0], "man": [0, 1, 0, 1, 0, 0], "woman": [0, 0, 1, 1, 0, 0]}
check("king - man + woman = queen on the toy table", emb.analogy("king", "man", "woman", t)[0] == "queen")

print("\nlogistic regression")
lg = load("logistic_regression")
check("sigmoid(0) = 0.5, symmetric, and finite at ±1000", lg.sigmoid(0) == 0.5 and all(abs(lg.sigmoid(z) + lg.sigmoid(-z) - 1) < 1e-12 for z in (0.3, 2, 9)) and lg.sigmoid(1000) == 1 and lg.sigmoid(-1000) == 0)
ok_grad = True
for _ in range(20):
    d = rng.randint(1, 4)
    X = [[rng.uniform(-2, 2) for _ in range(d)] for _ in range(12)]
    y = [rng.randint(0, 1) for _ in range(12)]
    # One step of fit() from zero equals -lr * gradient; compare with finite differences of log_loss.
    w1, b1 = lg.fit(X, y, lr=1.0, epochs=1)
    h = 1e-6
    for j in range(d):
        up = [v + (h if k == j else 0) for k, v in enumerate([0.0] * d)]
        dn = [v - (h if k == j else 0) for k, v in enumerate([0.0] * d)]
        ok_grad &= abs(-w1[j] - (lg.log_loss(up, 0.0, X, y) - lg.log_loss(dn, 0.0, X, y)) / (2 * h)) < 1e-6
    ok_grad &= abs(-b1 - (lg.log_loss([0.0] * d, h, X, y) - lg.log_loss([0.0] * d, -h, X, y)) / (2 * h)) < 1e-6
check("fit() steps along minus the log-loss gradient (finite differences, 20 random sets)", ok_grad)
hours = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5.5, 3.5, 4.5, 5, 6, 6.5, 7, 8, 9]
passed = [0] * 8 + [1] * 8
w, b = lg.fit([[h] for h in hours], passed, lr=0.5, epochs=5000)
# At the minimum (with an intercept) the predicted probabilities add up to the number of passes.
check("trained on the page's students: probabilities sum to the passes, 50% at 4.26 h", abs(sum(lg.predict_proba(w, b, [h]) for h in hours) - 8) < 1e-3 and abs(-b / w[0] - 4.26) < 0.01)

print("\noverfitting")
of = load("overfitting")
ok_ridge = ok_folds = True
for _ in range(15):
    n = rng.randint(8, 20)
    xs = [rng.random() for _ in range(n)]
    ys = [rng.uniform(-1, 1) for _ in range(n)]
    deg = rng.randint(1, 5)
    lam = rng.choice([0.0, 0.01, 0.5])
    w = of.fit_ridge(xs, ys, deg, lam)
    # Independent: the gradient of sum (f - y)^2 + lam * sum_{k>=1} w_k^2 is zero at the answer.
    for k in range(deg + 1):
        g = sum(2 * (of.predict(w, x) - y) * of.features(x, deg)[k] for x, y in zip(xs, ys)) + (2 * lam * w[k] if k else 0)
        ok_ridge &= abs(g) < 1e-7
check("fit_ridge zeroes the gradient of its own loss (15 random sets)", ok_ridge)
pts = [(i + 0.3) / 12 for i in range(12)]
exact = [1 - 2 * x + 0.5 * x ** 3 for x in pts]
check("recovers an exact cubic, and a bigger lambda only shrinks the weights", of.mse(of.fit_ridge(pts, exact, 3), pts, exact) < 1e-18 and sum(v * v for v in of.fit_ridge(pts, exact, 6, 1.0)[1:]) < sum(v * v for v in of.fit_ridge(pts, exact, 6, 0.01)[1:]))
r = random.Random(1)
xs = [(i + r.random()) / 20 for i in range(20)]
ys = [math.cos(1.5 * math.pi * x) + r.gauss(0, 0.2) for x in xs]
cv = {d: of.k_fold_cv(xs, ys, d) for d in range(1, 13)}
check("cross-validation prefers a low degree and punishes degree 12 (training error says the opposite)", min(cv, key=cv.get) <= 5 and cv[12] > 10 * min(cv.values()) and of.mse(of.fit_ridge(xs, ys, 12), xs, ys) < of.mse(of.fit_ridge(xs, ys, 3), xs, ys))

print("\nknn")
kn = load("knn")
ok_knn = ok_w = True
for _ in range(40):
    n = rng.randint(3, 25)
    X = [[rng.uniform(0, 10), rng.uniform(0, 10)] for _ in range(n)]
    y = [rng.randint(0, 2) for _ in range(n)]
    q = [rng.uniform(0, 10), rng.uniform(0, 10)]
    k = rng.randint(1, n)
    # Independent brute force: count labels within the k smallest distances, ties to the nearest tied label.
    d = sorted((math.dist(p, q), i) for i, p in enumerate(X))[:k]
    counts = {}
    for _, i in d:
        counts[y[i]] = counts.get(y[i], 0) + 1
    best = max(counts.values())
    expect = next(y[i] for _, i in d if counts[y[i]] == best)
    ok_knn &= kn.knn_predict(X, y, q, k=k) == expect
    ok_knn &= kn.knn_predict(X, y, X[0], k=1) == y[min(range(n), key=lambda i: (math.dist(X[i], X[0]), i))]
    ok_w &= abs(kn.manhattan(X[0], q) - (abs(X[0][0] - q[0]) + abs(X[0][1] - q[1]))) < 1e-12
check("knn_predict matches a brute-force vote (40 random sets, k from 1 to n)", ok_knn)
check("manhattan distance is the sum of the axis gaps", ok_w)
Z, means, stds = kn.standardize([[25, 90000], [62, 41000], [30, 40000], [58, 88000]])
check("standardize gives every column mean 0 and variance 1", all(abs(sum(c) / len(c)) < 1e-12 and abs(sum(v * v for v in c) / len(c) - 1) < 1e-12 for c in zip(*Z)))
check("the page's worked example: amber by plain vote, teal by distance-weighted vote", kn.knn_predict([[3.5, 4.5], [6, 5], [4, 7], [2, 6], [7, 8]], ["teal", "amber", "amber", "teal", "amber"], [4, 5], k=3) == "amber" and kn.knn_predict([[3.5, 4.5], [6, 5], [4, 7], [2, 6], [7, 8]], ["teal", "amber", "amber", "teal", "amber"], [4, 5], k=3, weighted=True) == "teal")

print("\npca")
pc = load("pca")
ok_eig = ok_orth = ok_back = ok_std = True
for _ in range(25):
    n, d = rng.randint(6, 30), rng.randint(2, 5)
    mix = [[rng.gauss(0, 1) for _ in range(d)] for _ in range(d)]
    X = [[sum(mix[i][j] * rng.gauss(0, d - j) for j in range(d)) for i in range(d)] for _ in range(n)]
    mu, scale, comps, var, ratio = pc.pca(X, d)
    C = pc.covariance(X)
    # Independent: each component satisfies C v = lambda v, they are orthonormal, sorted, and the ratios add to 1.
    for lam, v in zip(var, comps):
        ok_eig &= max(abs(a - lam * b) for a, b in zip(pc.mat_vec(C, v), v)) < 1e-6 * max(1, abs(var[0]))
    for i in range(d):
        for j in range(d):
            ok_orth &= abs(sum(a * b for a, b in zip(comps[i], comps[j])) - (i == j)) < 1e-6
    ok_eig &= all(var[i] >= var[i + 1] - 1e-9 for i in range(d - 1)) and abs(sum(ratio) - 1) < 1e-9
    # Keeping every component rebuilds each point exactly.
    for x in X[:3]:
        ok_back &= max(abs(a - b) for a, b in zip(pc.reconstruct(pc.project(x, mu, scale, comps), mu, scale, comps), x)) < 1e-6
    # Standardised: the variances are the eigenvalues of the correlation matrix, which add up to d.
    _, _, _, svar, _ = pc.pca(X, d, standardize=True)
    ok_std &= abs(sum(svar) - d) < 1e-6
check("components are orthonormal eigenvectors of the covariance, sorted by variance (25 random sets)", ok_eig and ok_orth)
check("all components rebuild the data exactly; standardised variances add up to the number of features", ok_back and ok_std)
X = [[2, 2], [3, 5], [5, 4], [6, 7]]
mu, scale, comps, var, ratio = pc.pca(X, 1)
a, b, c = 10 / 3, 3, 13 / 3
lam = (a + c) / 2 + math.sqrt(((a - c) / 2) ** 2 + b * b)
back = pc.reconstruct(pc.project(X[0], mu, scale, comps), mu, scale, comps)
check("the page's worked example: lambda 6.8747 from the 2x2 formula, PC1 (0.646, 0.763), 89.7%, (2, 2) rebuilt as (1.93, 2.06)", abs(var[0] - lam) < 1e-9 and abs(comps[0][0] - 0.6464) < 1e-4 and abs(comps[0][1] - 0.7630) < 1e-4 and abs(ratio[0] - 0.897) < 1e-3 and [round(t, 2) for t in back] == [1.93, 2.06])

print("\nsvm")
sv = load("svm")
ok_fit = ok_kern = True
for _ in range(12):
    # Two random separable groups: shift one group away along a random direction.
    t = rng.uniform(0, 2 * math.pi)
    gap = rng.uniform(1.5, 3)
    X, y = [], []
    for label in (-1, 1):
        for _ in range(rng.randint(4, 10)):
            u = [rng.uniform(-2, 2), rng.uniform(-2, 2)]
            off = (gap / 2 + 2.9 + rng.uniform(0, 1)) * label
            X.append([u[0] + off * math.cos(t), u[1] + off * math.sin(t)])
            y.append(label)
    w, b = sv.fit_linear_svm(X, y, lam=0.001, epochs=6000)
    # Independent: the widest separating street over 3600 directions.
    best = 0
    for k in range(3600):
        a = k * math.pi / 1800
        lo = min(math.cos(a) * p[0] + math.sin(a) * p[1] for p, l in zip(X, y) if l > 0)
        hi = max(math.cos(a) * p[0] + math.sin(a) * p[1] for p, l in zip(X, y) if l < 0)
        best = max(best, lo - hi)
    # The exact solver must find the widest street; gradient descent must separate the
    # groups and come close to the optimal value of its own loss.
    alpha, b0 = sv.fit_svm_smo(X, y, C=1e4)
    ws = [sum(a * l * p[j] for a, l, p in zip(alpha, y, X)) for j in range(2)]
    ok_fit &= abs(sv.margin_width(ws) - best) < 2e-3 * best
    lam = 0.02
    a2, bb = sv.fit_svm_smo(X, y, C=1 / (len(X) * lam))
    w2 = [sum(a * l * p[j] for a, l, p in zip(a2, y, X)) for j in range(2)]
    ok_fit &= all(sv.predict(w, b, p) == l for p, l in zip(X, y))
    wg, bg = sv.fit_linear_svm(X, y, lam=lam, epochs=6000)
    ok_fit &= sv.hinge_loss(wg, bg, X, y, lam) <= sv.hinge_loss(w2, bb, X, y, lam) + 0.01
    u, v = [rng.uniform(-3, 3) for _ in range(2)], [rng.uniform(-3, 3) for _ in range(2)]
    phi = lambda z: [1, math.sqrt(2) * z[0], math.sqrt(2) * z[1], z[0] ** 2, z[1] ** 2, math.sqrt(2) * z[0] * z[1]]
    ok_kern &= abs(sv.poly_kernel(u, v) - sum(a * c for a, c in zip(phi(u), phi(v)))) < 1e-9
    ok_kern &= abs(sv.rbf_kernel(u, u) - 1) < 1e-12 and 0 < sv.rbf_kernel(u, v) <= 1 and abs(sv.rbf_kernel(u, v) - sv.rbf_kernel(v, u)) < 1e-12
check("SMO finds the widest street exactly; gradient descent separates and gets within 0.01 of the optimal loss (12 sets)", ok_fit)
check("the polynomial kernel equals a dot product of explicit features; RBF is a similarity in (0, 1]", ok_kern)
w, b = sv.fit_linear_svm([[1, 2], [2, 1], [3, 4], [4, 3]], [-1, -1, 1, 1], lam=0.001, epochs=20000)
alpha, b = sv.fit_svm_smo([[1, 2], [2, 1], [3, 4], [4, 3]], [-1, -1, 1, 1], C=1e4)
check("the page's worked example: w = (0.5, 0.5), b = -2.5, alpha (0.25, 0, 0.25, 0), and (2, 4) is amber", all(abs(a - 0.5) < 0.02 for a in w) and abs(b + 2.5) < 1e-6 and max(abs(a - e) for a, e in zip(alpha, [0.25, 0, 0.25, 0])) < 1e-6 and sv.predict(w, -2.5, [2, 4]) == 1)

print("\nvector search")
vs = load("vector_search")
ok_h = ok_i = ok_struct = True
for t in range(10):
    d, n = rng.randint(2, 8), rng.randint(40, 150)
    X = [[rng.gauss(0, 1) for _ in range(d)] for _ in range(n)]
    index = vs.HNSW(M=rng.choice([4, 6, 8]), ef_construction=40, seed=t)
    for x in X:
        index.add(x)
    ivf = vs.IVF(X, nlist=rng.randint(3, 8), seed=t)
    for _ in range(5):
        q = [rng.gauss(0, 1) for _ in range(d)]
        k = rng.randint(1, 5)
        # Independent: sort every distance.
        exact = sorted(range(n), key=lambda i: (sum((a - b) ** 2 for a, b in zip(X[i], q)), i))[:k]
        ok_h &= sorted(index.search(q, k, ef=n)) == sorted(exact)
        ok_i &= ivf.search(q, k, nprobe=len(ivf.centres)) == exact
    for l, layer in enumerate(index.layers):
        cap = 2 * index.M if l == 0 else index.M
        ok_struct &= all(index.levels[i] >= l and len(nbs) <= cap and all(nb in layer for nb in nbs) for i, nbs in layer.items())
    ok_struct &= len(index.layers[0]) == n and sorted(i for lst in ivf.lists for i in lst) == list(range(n))
check("HNSW with ef = n returns exactly the brute-force neighbours (10 random sets)", ok_h)
check("IVF probing every cell is exact", ok_i)
check("HNSW layers nest and respect their link caps; IVF lists hold every vector once", ok_struct)
X = [[rng.gauss(0, 1) for _ in range(16)] for _ in range(600)]
Qs = [[rng.gauss(0, 1) for _ in range(16)] for _ in range(15)]
index = vs.HNSW(M=8, ef_construction=48, seed=1)
for x in X:
    index.add(x)
rec = [sum(vs.recall(index.search(q, 10, ef), vs.brute_force(X, q, 10)) for q in Qs) / len(Qs) for ef in (10, 40, 160)]
check("raising ef raises recall: " + ", ".join(f"{r:.2f}" for r in rec), rec[0] <= rec[1] <= rec[2] and rec[2] > 0.95)

print("\ndbscan and hierarchical clustering")
cl = load("clustering")
ok_db = ok_tree = ok_mst = True
for _ in range(15):
    X = [[rng.uniform(0, 10), rng.uniform(0, 10)] for _ in range(rng.randint(10, 40))]
    eps, min_pts = rng.uniform(0.6, 2), rng.randint(2, 5)
    labels = cl.dbscan(X, eps, min_pts)
    # Independent: core points from the definition, clusters as connected components of core points.
    near = [[j for j in range(len(X)) if math.dist(X[i], X[j]) <= eps] for i in range(len(X))]
    core = [len(nb) >= min_pts for nb in near]
    comp = list(range(len(X)))
    def root(i):
        while comp[i] != i:
            i = comp[i]
        return i
    for i in range(len(X)):
        for j in near[i]:
            if core[i] and core[j]:
                comp[root(i)] = root(j)
    cores = [i for i in range(len(X)) if core[i]]
    ok_db &= all((labels[i] == labels[j]) == (root(i) == root(j)) for i in cores for j in cores)
    for i in range(len(X)):
        if not core[i]:
            reach = {labels[j] for j in near[i] if core[j]}
            ok_db &= (labels[i] == -1) if not reach else (labels[i] in reach)
    # Agglomerative: heights match a brute force that recomputes each linkage from the members.
    P = X[:14]
    for linkage in ("single", "complete", "average", "ward"):
        merges = cl.agglomerative(P, linkage)
        groups = [[i] for i in range(len(P))]
        def link(A, B):
            if linkage == "ward":
                ca = [sum(P[i][k] for i in A) / len(A) for k in range(2)]
                cb = [sum(P[i][k] for i in B) / len(B) for k in range(2)]
                return math.sqrt(2 * len(A) * len(B) / (len(A) + len(B))) * math.dist(ca, cb)
            ds = [math.dist(P[i], P[j]) for i in A for j in B]
            return {"single": min(ds), "complete": max(ds), "average": sum(ds) / len(ds)}[linkage]
        for _, _, h, size in merges:
            best = min((link(A, B), x, y) for x, A in enumerate(groups) for y, B in enumerate(groups) if x < y)
            ok_tree &= abs(best[0] - h) < 1e-9 and len(groups[best[1]]) + len(groups[best[2]]) == size
            groups = [g for k, g in enumerate(groups) if k not in best[1:]] + [groups[best[1]] + groups[best[2]]]
        for k in range(1, len(P) + 1):
            ok_tree &= len(set(cl.cut(merges, len(P), k))) == k
    # Single linkage heights are the minimum spanning tree's edge weights (Kruskal).
    edges = sorted((math.dist(P[i], P[j]), i, j) for i in range(len(P)) for j in range(i + 1, len(P)))
    forest = list(range(len(P)))
    def top(i):
        while forest[i] != i:
            i = forest[i]
        return i
    mst = []
    for w, i, j in edges:
        if top(i) != top(j):
            forest[top(i)] = top(j)
            mst.append(w)
    ok_mst &= all(abs(a - b[2]) < 1e-9 for a, b in zip(mst, cl.agglomerative(P, "single")))
check("DBSCAN matches the definition: core components, border points next to a core point, the rest noise (15 sets)", ok_db)
check("agglomerative heights match a brute-force recomputation for all four linkages, and every cut gives k clusters", ok_tree)
check("single-linkage heights equal the minimum spanning tree's edges", ok_mst)
X = [[1, 1], [1.5, 1], [1, 1.6], [4, 4], [4.5, 4], [7, 1]]
single = cl.agglomerative(X, "single")
check("the page's worked example: A, B, C cluster and D, E, F are noise; heights 0.5, 0.5, 0.6, 3.84, 3.91; Ward 0.7506; cut at 2 gives 3 clusters",
      cl.dbscan(X, 0.8, 3) == [0, 0, 0, -1, -1, -1] and [round(m[2], 2) for m in single] == [0.5, 0.5, 0.6, 3.84, 3.91]
      and abs(cl.agglomerative(X, "ward")[2][2] - math.sqrt(4 / 3) * math.hypot(0.25, 0.6)) < 1e-9 and cl.cut(single, 6, 3) == [0, 0, 0, 1, 1, 2])

print("\nconvolutional neural network")
cn = load("cnn")
ok_conv = ok_grad = True
for _ in range(30):
    n, k = rng.randint(3, 8), rng.randint(1, 3)
    s, p = rng.randint(1, 2), rng.randint(0, 1)
    if k > n:
        continue
    x = [[rng.uniform(-2, 2) for _ in range(n)] for _ in range(n)]
    w = [[rng.uniform(-2, 2) for _ in range(k)] for _ in range(k)]
    out = cn.conv2d(x, w, s, p)
    # Independent: pad explicitly, then slide.
    P = [[0.0] * (n + 2 * p) for _ in range(n + 2 * p)]
    for r in range(n):
        for c in range(n):
            P[r + p][c + p] = x[r][c]
    m = (n + 2 * p - k) // s + 1
    ok_conv &= len(out) == m == cn.out_size(n, k, s, p)
    ok_conv &= all(abs(out[i][j] - sum(w[a][b] * P[i * s + a][j * s + b] for a in range(k) for b in range(k))) < 1e-9 for i in range(m) for j in range(m))
net = cn.TinyCNN(8, filters=3, classes=3, seed=4)
net.kb = [0.1, -0.1, 0.05]  # away from ReLU's corner, where finite differences aren't derivatives
img = [[rng.uniform(0, 1) for _ in range(8)] for _ in range(8)]
loss, dk, dkb, dW, db = net.gradients(img, 1)
lossof = lambda: -math.log(net.forward(img)[3][1])
h = 1e-6
for f, a, b in [(0, 0, 0), (1, 1, 2), (2, 2, 1)]:
    net.k[f][a][b] += h; up = lossof(); net.k[f][a][b] -= 2 * h; down = lossof(); net.k[f][a][b] += h
    ok_grad &= abs((up - down) / (2 * h) - dk[f][a][b]) < 1e-6
for f in range(3):
    net.kb[f] += h; up = lossof(); net.kb[f] -= 2 * h; down = lossof(); net.kb[f] += h
    ok_grad &= abs((up - down) / (2 * h) - dkb[f]) < 1e-6
for c, q in [(0, 5), (2, 20)]:
    net.W[c][q] += h; up = lossof(); net.W[c][q] -= 2 * h; down = lossof(); net.W[c][q] += h
    ok_grad &= abs((up - down) / (2 * h) - dW[c][q]) < 1e-6
check("conv2d matches an explicit pad-and-slide for random sizes, strides and padding (30 cases)", ok_conv)
check("TinyCNN's backpropagated gradients match finite differences for kernels, biases and the dense layer", ok_grad)
fmap = cn.conv2d([[0, 1, 1, 0], [0, 1, 1, 0], [0, 1, 1, 1], [0, 0, 1, 1]], [[1, 0, -1], [2, 0, -2], [1, 0, -1]])
check("the page's worked example: map [[-4, 3], [-4, 0]], pooled 3, sizes 14/16/8, kernel gradient [[0.5, 7], [1, -0.5]]",
      fmap == [[-4, 3], [-4, 0]] and cn.max_pool(cn.relu(fmap)) == [[3]] and (cn.out_size(16, 3), cn.out_size(16, 3, 1, 1), cn.out_size(16, 3, 2, 1)) == (14, 16, 8)
      and cn.conv2d([[1, 2, 0], [0, 1, 3], [2, 1, 1]], [[0.5, -1], [0, 2]]) == [[0.5, 7], [1, -0.5]])
bar = lambda v, at: [[1.0 if (c if v else r) == at else 0.0 for c in range(8)] for r in range(8)]
bars = cn.TinyCNN(8, filters=2, classes=2, seed=1).train([(bar(v, at), int(v)) for v in (True, False) for at in range(1, 7)], epochs=30, lr=0.1)
check("TinyCNN learns vertical vs horizontal bars at every position", all(bars.predict(bar(v, at)) == int(v) for v in (True, False) for at in range(1, 7)))

print("\nrandom forest")
rf = load("random_forest")
forest = rf.RandomForest(n_trees=200, seed=3).fit([[i, 0] for i in range(80)], ["a"] * 80)
left = sum(len(o) for o in forest.out_of_bag) / (200 * 80)
check("bootstrap samples leave out about a third of the rows (≈ 0.366 for n = 80)", abs(left - (1 - 1 / 80) ** 80) < 0.01)
wins = 0
for trial in range(5):
    r = rng
    def noisy(n):
        pts, labs = [], []
        for i in range(n):
            lab = i % 2
            pts.append([r.gauss(6.5 if lab else 3.5, 1.6), r.gauss(6 if lab else 4, 1.6)])
            labs.append(lab if r.random() > 0.15 else 1 - lab)
        return pts, labs
    tr_x, tr_y = noisy(80)
    te_x, te_y = noisy(600)
    tree = rf.build_tree(tr_x, tr_y, random.Random(0), 2)
    single = sum(max(rf.leaf_probs(tree, x).items(), key=lambda kv: kv[1])[0] == y for x, y in zip(te_x, te_y)) / len(te_y)
    model = rf.RandomForest(n_trees=40, seed=trial).fit(tr_x, tr_y)
    combined = sum(model.predict(x) == y for x, y in zip(te_x, te_y)) / len(te_y)
    wins += combined > single
check("the forest beats a single fully grown tree on new noisy points (5 of 5 trials)", wins == 5)

print("\ngradient boosting")
gb = load("gradient_boosting")
m = gb.GradientBoosting(n_trees=1, learning_rate=0.5).fit([1, 2, 3, 4, 5], [1, 3, 2, 5, 4])
check("the page's 5-point example: 2.5 on the left, 3.75 on the right", [round(m.predict(x), 10) for x in [1, 3, 4, 5]] == [2.5, 2.5, 3.75, 3.75])
ok = True
for _ in range(40):
    xs = [rng.uniform(0, 10) for _ in range(rng.randint(5, 30))]
    ys = [rng.uniform(-3, 3) for _ in xs]
    t, l, r = gb.fit_stump(xs, ys)
    def err(t0):
        L = [y for x, y in zip(xs, ys) if x <= t0]
        R = [y for x, y in zip(xs, ys) if x > t0]
        if not L or not R:
            return float("inf")
        lm, rm = sum(L) / len(L), sum(R) / len(R)
        return sum((y - lm) ** 2 for y in L) + sum((y - rm) ** 2 for y in R)
    ok &= abs(err(t) - min(err(x) for x in xs)) < 1e-9
check("fit_stump finds the lowest squared error (40 random sets)", ok)
ok = True
for _ in range(20):
    xs = [rng.uniform(0, 10) for _ in range(25)]
    ys = [math.sin(x) + rng.gauss(0, 0.3) for x in xs]
    prev = float("inf")
    for n in range(0, 30, 3):
        mdl = gb.GradientBoosting(n_trees=n, learning_rate=0.3).fit(xs, ys)
        e = sum((y - mdl.predict(x)) ** 2 for x, y in zip(xs, ys))
        ok &= e <= prev + 1e-9
        prev = e
check("training error never goes up as trees are added (lr <= 1)", ok)

print("\nNeetCode 150: Arrays & Hashing")
nc = {name: load(f"neetcode/{name}") for name in ["contains_duplicate", "valid_anagram", "two_sum", "group_anagrams", "top_k_frequent", "product_except_self", "valid_sudoku", "encode_decode", "longest_consecutive"]}
ok = True
for _ in range(300):
    nums = [rng.randint(-5, 9) for _ in range(rng.randint(0, 9))]
    ok &= nc["contains_duplicate"].contains_duplicate(nums) == (len(set(nums)) != len(nums))
check("contains duplicate matches a set-size check (300 cases)", ok)
ok = True
for _ in range(300):
    s = "".join(rng.choice("abc") for _ in range(rng.randint(0, 6)))
    t = "".join(rng.choice("abc") for _ in range(rng.randint(0, 6)))
    ok &= nc["valid_anagram"].is_anagram(s, t) == (sorted(s) == sorted(t))
check("valid anagram matches comparing sorted strings (300 cases)", ok)
ok = True
for _ in range(300):
    nums = rng.sample(range(-20, 20), rng.randint(2, 8))
    i, j = sorted(rng.sample(range(len(nums)), 2))
    target = nums[i] + nums[j]
    a, b = nc["two_sum"].two_sum(nums, target)
    ok &= a < b and nums[a] + nums[b] == target
check("two sum returns two indices that add to the target (300 cases)", ok)
ok = True
for _ in range(200):
    words = ["".join(rng.choice("abc") for _ in range(rng.randint(0, 3))) for _ in range(rng.randint(0, 7))]
    got = sorted(sorted(g) for g in nc["group_anagrams"].group_anagrams(words))
    want = {}
    for w in words:
        want.setdefault("".join(sorted(w)), []).append(w)
    ok &= got == sorted(sorted(g) for g in want.values())
check("group anagrams matches grouping by sorted word (200 cases)", ok)
ok = True
for _ in range(200):
    vals = rng.sample(range(10), rng.randint(2, 5))
    freqs = rng.sample(range(1, 7), len(vals))
    nums = [v for v, f in zip(vals, freqs) for _ in range(f)]
    rng.shuffle(nums)
    k = rng.randint(1, len(vals))
    want = {v for v, f in sorted(zip(vals, freqs), key=lambda x: -x[1])[:k]}
    ok &= set(nc["top_k_frequent"].top_k_frequent(nums, k)) == want
check("top k frequent returns the k most common values (200 cases)", ok)
ok = True
for _ in range(300):
    nums = [rng.randint(-3, 4) for _ in range(rng.randint(1, 7))]
    want = [math.prod(nums[:i] + nums[i + 1 :]) for i in range(len(nums))]
    ok &= nc["product_except_self"].product_except_self(nums) == want
check("product except self matches multiplying the others (300 cases)", ok)
ok = True
for _ in range(200):
    board = [[rng.choice(".........123456789") for _ in range(9)] for _ in range(9)]
    def brute_valid(b):
        groups = [[b[r][c] for c in range(9)] for r in range(9)] + [[b[r][c] for r in range(9)] for c in range(9)]
        groups += [[b[r][c] for r in range(br, br + 3) for c in range(bc, bc + 3)] for br in (0, 3, 6) for bc in (0, 3, 6)]
        return all(len([d for d in g if d != "."]) == len({d for d in g if d != "."}) for g in groups)
    ok &= nc["valid_sudoku"].is_valid_sudoku(board) == brute_valid(board)
check("valid sudoku matches checking all 27 groups (200 boards)", ok)
ok = True
for _ in range(300):
    words = ["".join(rng.choice("a#1 2") for _ in range(rng.randint(0, 12))) for _ in range(rng.randint(0, 5))]
    ok &= nc["encode_decode"].decode(nc["encode_decode"].encode(words)) == words
check("decode(encode(words)) == words, with # and digits (300 cases)", ok)
ok = True
for _ in range(300):
    nums = [rng.randint(0, 15) for _ in range(rng.randint(0, 10))]
    s, best = set(nums), 0
    for n in s:
        l = 0
        while n + l in s:
            l += 1
        best = max(best, l)
    ok &= nc["longest_consecutive"].longest_consecutive(nums) == best
check("longest consecutive matches counting up from every number (300 cases)", ok)

print("\nNeetCode 150: Two Pointers")
tp = {name: load(f"neetcode/{name}") for name in ["valid_palindrome", "two_sum_ii", "three_sum", "container_most_water", "trapping_rain_water"]}
ok = True
for _ in range(300):
    s = "".join(rng.choice("abAB ,.1") for _ in range(rng.randint(0, 10)))
    if rng.random() < 0.5:
        s = s + s[::-1]
    clean = [c.lower() for c in s if c.isalnum()]
    ok &= tp["valid_palindrome"].is_palindrome(s) == (clean == clean[::-1])
check("valid palindrome matches comparing the cleaned string with its reverse (300 cases)", ok)
ok = True
for _ in range(300):
    nums = sorted(rng.sample(range(-15, 30), rng.randint(2, 9)))
    i, j = sorted(rng.sample(range(len(nums)), 2))
    target = nums[i] + nums[j]
    a, b = tp["two_sum_ii"].two_sum_sorted(nums, target)
    ok &= a < b and nums[a - 1] + nums[b - 1] == target
check("two sum II returns 1-based positions that add to the target (300 cases)", ok)
ok = True
for _ in range(200):
    nums = [rng.randint(-4, 4) for _ in range(rng.randint(0, 9))]
    want = sorted({tuple(sorted(t)) for t in itertools.combinations(nums, 3) if sum(t) == 0})
    got = sorted(tuple(t) for t in tp["three_sum"].three_sum(nums))
    ok &= got == want
check("3sum matches checking every triple, with no repeats (200 cases)", ok)
ok = True
for _ in range(300):
    h = [rng.randint(0, 9) for _ in range(rng.randint(2, 12))]
    want = max(min(h[i], h[j]) * (j - i) for i in range(len(h)) for j in range(i + 1, len(h)))
    ok &= tp["container_most_water"].max_area(h) == want
check("container with most water matches trying every pair (300 cases)", ok)
ok = True
for _ in range(300):
    h = [rng.randint(0, 6) for _ in range(rng.randint(0, 14))]
    want = sum(min(max(h[: i + 1]), max(h[i:])) - h[i] for i in range(len(h)))
    ok &= tp["trapping_rain_water"].trap(h) == want
check("trapping rain water matches min(left max, right max) - height per bar (300 cases)", ok)

print("\nNeetCode 150: Sliding Window")
sw = {name: load(f"neetcode/{name}") for name in ["best_time_stock", "longest_substring", "character_replacement", "permutation_in_string", "minimum_window", "sliding_window_max"]}
ok = True
for _ in range(300):
    p = [rng.randint(1, 9) for _ in range(rng.randint(1, 10))]
    want = max([0] + [p[j] - p[i] for i in range(len(p)) for j in range(i + 1, len(p))])
    ok &= sw["best_time_stock"].max_profit(p) == want
check("best time to buy and sell matches trying every buy/sell pair (300 cases)", ok)
ok = True
for _ in range(300):
    s = "".join(rng.choice("abcd ") for _ in range(rng.randint(0, 12)))
    want = max([0] + [j - i for i in range(len(s)) for j in range(i + 1, len(s) + 1) if len(set(s[i:j])) == j - i])
    ok &= sw["longest_substring"].length_of_longest_substring(s) == want
check("longest substring without repeats matches checking every substring (300 cases)", ok)
ok = True
for _ in range(300):
    s = "".join(rng.choice("ABC") for _ in range(rng.randint(0, 12)))
    k = rng.randint(0, 3)
    want = max([0] + [j - i for i in range(len(s)) for j in range(i + 1, len(s) + 1) if (j - i) - max(s[i:j].count(c) for c in "ABC") <= k])
    ok &= sw["character_replacement"].character_replacement(s, k) == want
check("character replacement matches checking every substring (300 cases)", ok)
ok = True
for _ in range(300):
    s1 = "".join(rng.choice("abcd") for _ in range(rng.randint(1, 4)))
    s2 = "".join(rng.choice("abcd") for _ in range(rng.randint(0, 10)))
    want = any(sorted(s2[i : i + len(s1)]) == sorted(s1) for i in range(len(s2) - len(s1) + 1))
    ok &= sw["permutation_in_string"].check_inclusion(s1, s2) == want
check("permutation in string matches sorting every window (300 cases)", ok)
ok = True
for _ in range(300):
    s = "".join(rng.choice("abcx") for _ in range(rng.randint(0, 12)))
    t = "".join(rng.choice("abc") for _ in range(rng.randint(1, 3)))
    cands = [s[i:j] for i in range(len(s)) for j in range(i + 1, len(s) + 1) if all(s[i:j].count(c) >= t.count(c) for c in set(t))]
    got = sw["minimum_window"].min_window(s, t)
    want_len = min((len(w) for w in cands), default=0)
    ok &= len(got) == want_len and (got in cands or (got == "" and not cands))
check("minimum window is a shortest window that covers t (300 cases)", ok)
ok = True
for _ in range(300):
    nums = [rng.randint(-5, 9) for _ in range(rng.randint(1, 12))]
    k = rng.randint(1, len(nums))
    ok &= sw["sliding_window_max"].max_sliding_window(nums, k) == [max(nums[i : i + k]) for i in range(len(nums) - k + 1)]
check("sliding window maximum matches max() of every window (300 cases)", ok)

print("\nNeetCode 150: Stack")
st = {name: load(f"neetcode/{name}") for name in ["valid_parentheses", "min_stack", "eval_rpn", "generate_parentheses", "daily_temperatures", "car_fleet", "largest_rectangle"]}
ok = True
for _ in range(300):
    s = "".join(rng.choice("()[]{}") for _ in range(rng.randint(0, 10)))
    t = s
    while True:
        u = t.replace("()", "").replace("[]", "").replace("{}", "")
        if u == t:
            break
        t = u
    ok &= st["valid_parentheses"].is_valid(s) == (t == "")
check("valid parentheses matches deleting adjacent pairs until none are left (300 cases)", ok)
ok = True
for _ in range(200):
    ms, ref = st["min_stack"].MinStack(), []
    for _ in range(20):
        if not ref or rng.random() < 0.5:
            v = rng.randint(-9, 9)
            ms.push(v)
            ref.append(v)
        elif rng.random() < 0.3:
            ms.pop()
            ref.pop()
        else:
            ok &= ms.top() == ref[-1] and ms.getMin() == min(ref)
check("min stack's top and getMin match a plain list (200 runs)", ok)
ok = True
for _ in range(300):
    def expr(d):
        if d == 0 or rng.random() < 0.3:
            v = rng.randint(-9, 9)
            return [str(v)], v
        (lt, lv), (rt, rv) = expr(d - 1), expr(d - 1)
        op = rng.choice("+-*/")
        if op == "/" and rv == 0:
            op = "+"
        # Reference maths with fractions, truncated towards zero at each division.
        from fractions import Fraction
        v = {"+": lv + rv, "-": lv - rv, "*": lv * rv}.get(op)
        if op == "/":
            q = Fraction(lv, rv)
            v = int(q) if q >= 0 else -int(-q)
        return lt + rt + [op], v
    tokens, want = expr(4)
    ok &= st["eval_rpn"].eval_rpn(tokens) == want
check("RPN matches evaluating the expression tree, dividing towards zero (300 cases)", ok)
ok = True
for n in range(1, 8):
    def valid(s):
        d = 0
        for c in s:
            d += 1 if c == "(" else -1
            if d < 0:
                return False
        return d == 0
    want = sorted("".join(p) for p in itertools.product("()", repeat=2 * n) if valid(p))
    ok &= sorted(st["generate_parentheses"].generate_parenthesis(n)) == want
check("generate parentheses matches filtering all 2^(2n) strings, n = 1..7", ok)
ok = True
for _ in range(300):
    t = [rng.randint(60, 75) for _ in range(rng.randint(0, 12))]
    want = [next((j - i for j in range(i + 1, len(t)) if t[j] > t[i]), 0) for i in range(len(t))]
    ok &= st["daily_temperatures"].daily_temperatures(t) == want
check("daily temperatures matches scanning forward from each day (300 cases)", ok)
ok = True
for _ in range(300):
    target = rng.randint(10, 30)
    pos = rng.sample(range(target), rng.randint(1, 8))
    spd = [rng.randint(1, 6) for _ in pos]
    # Simulate in exact time steps: a car leads a fleet if it is slower to arrive than every car ahead.
    from fractions import Fraction
    times = {p: Fraction(target - p, s) for p, s in zip(pos, spd)}
    want = sum(1 for p in pos if all(times[p] > times[q] for q in pos if q > p))
    ok &= st["car_fleet"].car_fleet(target, pos, spd) == want
check("car fleet matches counting cars slower than every car ahead (300 cases)", ok)
ok = True
for _ in range(300):
    h = [rng.randint(0, 8) for _ in range(rng.randint(0, 12))]
    want = max([0] + [min(h[i : j + 1]) * (j - i + 1) for i in range(len(h)) for j in range(i, len(h))])
    ok &= st["largest_rectangle"].largest_rectangle_area(h) == want
check("largest rectangle matches trying every range of bars (300 cases)", ok)

print("\nNeetCode 150: Binary Search")
bs = {name: load(f"neetcode/{name}") for name in ["binary_search", "search_2d_matrix", "koko_bananas", "find_min_rotated", "search_rotated", "time_map", "median_two_arrays"]}
ok = True
for _ in range(300):
    nums = sorted(rng.sample(range(-20, 40), rng.randint(0, 12)))
    target = rng.randint(-22, 42)
    ok &= bs["binary_search"].search(nums, target) == (nums.index(target) if target in nums else -1)
check("binary search matches list.index (300 cases)", ok)
ok = True
for _ in range(300):
    rows, cols = rng.randint(1, 5), rng.randint(1, 5)
    flat = sorted(rng.sample(range(0, 60), rows * cols))
    matrix = [flat[r * cols : (r + 1) * cols] for r in range(rows)]
    target = rng.randint(-1, 61)
    ok &= bs["search_2d_matrix"].search_matrix(matrix, target) == (target in flat)
check("search a 2D matrix matches checking every cell (300 cases)", ok)
ok = True
for _ in range(300):
    piles = [rng.randint(1, 30) for _ in range(rng.randint(1, 7))]
    h = rng.randint(len(piles), len(piles) * 4)
    want = next(k for k in range(1, max(piles) + 1) if sum(-(-p // k) for p in piles) <= h)
    ok &= bs["koko_bananas"].min_eating_speed(piles, h) == want
check("koko eating bananas matches trying every speed from 1 up (300 cases)", ok)
ok = True
for _ in range(300):
    s = sorted(rng.sample(range(-20, 40), rng.randint(1, 12)))
    k = rng.randrange(len(s))
    nums = s[k:] + s[:k]
    target = rng.randint(-22, 42)
    ok &= bs["find_min_rotated"].find_min(nums) == min(nums)
    ok &= bs["search_rotated"].search(nums, target) == (nums.index(target) if target in nums else -1)
check("rotated array: find min matches min(), search matches list.index (300 cases)", ok)
ok = True
for _ in range(200):
    tm, ref, t = bs["time_map"].TimeMap(), [], 0
    for _ in range(25):
        key = rng.choice("abc")
        if rng.random() < 0.5:
            t += rng.randint(1, 3)
            val = rng.choice(["x", "y", "z"]) + str(t)
            tm.set(key, val, t)
            ref.append((key, t, val))
        else:
            q = rng.randint(0, t + 2)
            hits = [v for k, tt, v in ref if k == key and tt <= q]
            ok &= tm.get(key, q) == (hits[-1] if hits else "")
check("time map's get matches scanning every version (200 runs)", ok)
ok = True
for _ in range(300):
    a = sorted(rng.randint(-10, 30) for _ in range(rng.randint(0, 8)))
    b = sorted(rng.randint(-10, 30) for _ in range(rng.randint(0 if a else 1, 8)))
    allv = sorted(a + b)
    n = len(allv)
    want = allv[n // 2] if n % 2 else (allv[n // 2 - 1] + allv[n // 2]) / 2
    ok &= bs["median_two_arrays"].find_median_sorted_arrays(a, b) == want
check("median of two sorted arrays matches merging and taking the middle (300 cases)", ok)

print("\nNeetCode 150: Linked List")
ll = {name: load(f"neetcode/{name}") for name in ["reverse_list", "merge_two_lists", "reorder_list", "remove_nth_from_end", "copy_random_list", "add_two_numbers", "linked_list_cycle", "find_duplicate", "lru_cache", "merge_k_lists", "reverse_k_group"]}
def lst(m, xs):
    return m.build(xs)
ok = True
for _ in range(300):
    xs = [rng.randint(0, 9) for _ in range(rng.randint(0, 8))]
    m = ll["reverse_list"]
    ok &= m.to_list(m.reverse_list(m.build(xs))) == xs[::-1]
check("reverse list matches xs[::-1] (300 cases)", ok)
ok = True
for _ in range(300):
    a = sorted(rng.randint(0, 9) for _ in range(rng.randint(0, 6)))
    b = sorted(rng.randint(0, 9) for _ in range(rng.randint(0, 6)))
    m = ll["merge_two_lists"]
    ok &= m.to_list(m.merge_two_lists(m.build(a), m.build(b))) == sorted(a + b)
check("merge two sorted lists matches sorted(a + b) (300 cases)", ok)
ok = True
for n in range(1, 12):
    xs = list(range(n))
    m = ll["reorder_list"]
    h = m.build(xs)
    m.reorder_list(h)
    want, l, r = [], 0, n - 1
    while l <= r:
        want.append(xs[l])
        if l != r:
            want.append(xs[r])
        l, r = l + 1, r - 1
    ok &= m.to_list(h) == want
check("reorder list alternates front and back, n = 1..11", ok)
ok = True
for _ in range(300):
    xs = list(range(rng.randint(1, 8)))
    k = rng.randint(1, len(xs))
    m = ll["remove_nth_from_end"]
    ok &= m.to_list(m.remove_nth_from_end(m.build(xs), k)) == xs[: len(xs) - k] + xs[len(xs) - k + 1 :]
check("remove nth from end matches slicing the list (300 cases)", ok)
ok = True
for _ in range(200):
    n = rng.randint(0, 7)
    vals = [rng.randint(0, 9) for _ in range(n)]
    rand = [rng.choice([None] + list(range(n))) for _ in range(n)]
    m = ll["copy_random_list"]
    h = m.build(vals, rand)
    c = m.copy_random_list(h)
    originals, node = set(), h
    while node:
        originals.add(id(node))
        node = node.next
    copies, node = set(), c
    while node:
        copies.add(id(node))
        node = node.next
    ok &= m.serialise(c) == [[v, r] for v, r in zip(vals, rand)] and not (originals & copies)
check("copy random list has the same shape and shares no nodes (200 cases)", ok)
ok = True
for _ in range(300):
    x, y = rng.randint(0, 10**12), rng.randint(0, 10**12)
    m = ll["add_two_numbers"]
    digits = lambda v: [int(d) for d in str(v)[::-1]]
    ok &= m.to_list(m.add_two_numbers(m.build(digits(x)), m.build(digits(y)))) == digits(x + y)
check("add two numbers matches Python's big integers (300 cases)", ok)
ok = True
for _ in range(300):
    n = rng.randint(1, 8)
    pos = rng.choice([-1] + list(range(n)))
    ok &= ll["linked_list_cycle"].has_cycle(ll["linked_list_cycle"].build(list(range(n)), pos)) == (pos >= 0)
check("linked list cycle detects every planted loop (300 cases)", ok)
ok = True
for _ in range(300):
    n = rng.randint(1, 12)
    dup = rng.randint(1, n)
    nums = list(range(1, n + 1)) + [dup] * rng.randint(1, 3)
    nums = [v if v != 0 else dup for v in nums]
    # keep n + 1 values in 1..n: replace some distinct values with the duplicate
    nums = nums[: n + 1]
    rng.shuffle(nums)
    want = next(v for v in nums if nums.count(v) > 1)
    ok &= ll["find_duplicate"].find_duplicate(nums) == want
check("find the duplicate matches counting (300 cases)", ok)
ok = True
for _ in range(200):
    cap = rng.randint(1, 4)
    c, ref = ll["lru_cache"].LRUCache(cap), []
    for _ in range(30):
        key = rng.randint(1, 6)
        if rng.random() < 0.5:
            v = rng.randint(0, 99)
            c.put(key, v)
            ref = [(k, x) for k, x in ref if k != key] + [(key, v)]
            ref = ref[-cap:]
        else:
            hit = [x for k, x in ref if k == key]
            if hit:
                ref = [(k, x) for k, x in ref if k != key] + [(key, hit[0])]
            ok &= c.get(key) == (hit[0] if hit else -1)
check("LRU cache matches a list kept in order of use (200 runs)", ok)
ok = True
for _ in range(200):
    lists = [sorted(rng.randint(0, 20) for _ in range(rng.randint(0, 5))) for _ in range(rng.randint(0, 6))]
    m = ll["merge_k_lists"]
    ok &= m.to_list(m.merge_k_lists([m.build(l) for l in lists])) == sorted(sum(lists, []))
check("merge k sorted lists matches sorting everything (200 cases)", ok)
ok = True
for _ in range(300):
    xs = list(range(rng.randint(0, 10)))
    k = rng.randint(1, 4)
    want = []
    for i in range(0, len(xs), k):
        g = xs[i : i + k]
        want += g[::-1] if len(g) == k else g
    m = ll["reverse_k_group"]
    ok &= m.to_list(m.reverse_k_group(m.build(xs), k)) == want
check("reverse nodes in k-group matches reversing each full block (300 cases)", ok)

print("\nNeetCode 150: Trees")
tr = {name: load(f"neetcode/{name}") for name in ["invert_tree", "max_depth", "diameter_tree", "balanced_tree", "same_tree", "subtree", "lca_bst", "level_order", "right_side_view", "good_nodes", "validate_bst", "kth_smallest", "build_tree", "max_path_sum", "serialize_tree"]}
B = tr["invert_tree"]  # every module has the same build / to_level helpers
def rtree(n, lo=1, hi=9, unique=False):
    """A random tree in level order, plus its nodes as (value, left, right) dicts."""
    if n == 0:
        return []
    vals = rng.sample(range(lo, hi + 1), n) if unique else [rng.randint(lo, hi) for _ in range(n)]
    root = B.TreeNode(vals[0])
    nodes = [root]
    for v in vals[1:]:
        while True:
            t = rng.choice(nodes)
            side = rng.choice(["left", "right"])
            if getattr(t, side) is None:
                c = B.TreeNode(v)
                setattr(t, side, c)
                nodes.append(c)
                break
    return B.to_level(root)
def bst(n):
    vals = rng.sample(range(1, 50), n)
    root = None
    for v in vals:
        if root is None:
            root = B.TreeNode(v)
            continue
        t = root
        while True:
            side = "left" if v < t.val else "right"
            if getattr(t, side) is None:
                setattr(t, side, B.TreeNode(v))
                break
            t = getattr(t, side)
    return B.to_level(root), sorted(vals)
def nodes_of(t):
    return [t] + nodes_of(t.left) + nodes_of(t.right) if t else []
def h(t):
    return 1 + max(h(t.left), h(t.right)) if t else 0
def mirror(t):
    return B.TreeNode(t.val, mirror(t.right), mirror(t.left)) if t else None
ok = True
for _ in range(200):
    lv = rtree(rng.randint(0, 9))
    ok &= tr["invert_tree"].to_level(tr["invert_tree"].invert_tree(tr["invert_tree"].build(lv))) == B.to_level(mirror(B.build(lv)))
    ok &= tr["max_depth"].max_depth(tr["max_depth"].build(lv)) == h(B.build(lv))
    ok &= tr["diameter_tree"].diameter_of_binary_tree(tr["diameter_tree"].build(lv)) == max([0] + [h(t.left) + h(t.right) for t in nodes_of(B.build(lv))])
    ok &= tr["balanced_tree"].is_balanced(tr["balanced_tree"].build(lv)) == all(abs(h(t.left) - h(t.right)) <= 1 for t in nodes_of(B.build(lv)))
check("invert, max depth, diameter and balanced match direct definitions (200 trees)", ok)
ok = True
for _ in range(300):
    a = rtree(rng.randint(0, 6), 1, 3)
    b = a if rng.random() < 0.4 else rtree(rng.randint(0, 6), 1, 3)
    ok &= tr["same_tree"].is_same_tree(tr["same_tree"].build(a), tr["same_tree"].build(b)) == (a == b)
    sub = rtree(rng.randint(1, 3), 1, 3)
    if rng.random() < 0.5 and a:
        sub = B.to_level(rng.choice(nodes_of(B.build(a))))
    want = any(B.to_level(t) == sub for t in nodes_of(B.build(a)))
    ok &= tr["subtree"].is_subtree(tr["subtree"].build(a), tr["subtree"].build(sub)) == want
check("same tree and subtree match comparing level-order lists (300 cases)", ok)
ok = True
for _ in range(300):
    lv, vals = bst(rng.randint(2, 12))
    p, q = rng.sample(vals, 2)
    root = B.build(lv)
    def path(t, v):
        out = []
        while t:
            out.append(t.val)
            if t.val == v:
                return out
            t = t.left if v < t.val else t.right
    pa, pb = path(root, p), path(root, q)
    i = 0
    while i < min(len(pa), len(pb)) and pa[i] == pb[i]:
        i += 1
    ok &= tr["lca_bst"].lowest_common_ancestor(tr["lca_bst"].build(lv), p, q) == pa[i - 1]
    k = rng.randint(1, len(vals))
    ok &= tr["kth_smallest"].kth_smallest(tr["kth_smallest"].build(lv), k) == vals[k - 1]
check("LCA of a BST matches comparing root paths; kth smallest matches sorting (300 cases)", ok)
ok = True
for _ in range(300):
    lv = rtree(rng.randint(0, 10))
    levels, depth_of = {}, {}
    def walk(t, d):
        if t:
            levels.setdefault(d, []).append(t.val)
            walk(t.left, d + 1)
            walk(t.right, d + 1)
    walk(B.build(lv), 0)
    want = [levels[d] for d in sorted(levels)]
    ok &= tr["level_order"].level_order(tr["level_order"].build(lv)) == want
    ok &= tr["right_side_view"].right_side_view(tr["right_side_view"].build(lv)) == [l[-1] for l in want]
check("level order and right side view match a depth-tagged DFS (300 cases)", ok)
ok = True
for _ in range(300):
    lv = rtree(rng.randint(1, 10))
    good = 0
    def walk(t, path):
        global good
        if t:
            good += all(v <= t.val for v in path)
            walk(t.left, path + [t.val])
            walk(t.right, path + [t.val])
    walk(B.build(lv), [])
    ok &= tr["good_nodes"].good_nodes(tr["good_nodes"].build(lv)) == good
check("count good nodes matches checking every root path (300 cases)", ok)
ok = True
for _ in range(300):
    lv, vals = bst(rng.randint(1, 10))
    if rng.random() < 0.5 and len(vals) > 1:
        idx = [i for i, v in enumerate(lv) if v is not None]
        i, j = rng.sample(idx, 2)
        lv[i], lv[j] = lv[j], lv[i]
    ino = []
    def inorder(t):
        if t:
            inorder(t.left)
            ino.append(t.val)
            inorder(t.right)
    inorder(B.build(lv))
    ok &= tr["validate_bst"].is_valid_bst(tr["validate_bst"].build(lv)) == all(a < b for a, b in zip(ino, ino[1:]))
check("validate BST matches “inorder is strictly increasing” (300 cases)", ok)
ok = True
for _ in range(300):
    lv = rtree(rng.randint(1, 10), 1, 40, unique=True)
    pre, ino = [], []
    def walk(t):
        if t:
            pre.append(t.val)
            walk(t.left)
            ino.append(t.val)
            walk(t.right)
    walk(B.build(lv))
    m = tr["build_tree"]
    ok &= m.to_level(m.build_tree(pre, ino)) == lv
check("construct tree from preorder and inorder rebuilds the tree (300 cases)", ok)
ok = True
for _ in range(300):
    lv = rtree(rng.randint(1, 9), -8, 8)
    root = B.build(lv)
    adj = {}
    for t in nodes_of(root):
        adj.setdefault(id(t), [])
        for c in (t.left, t.right):
            if c:
                adj[id(t)].append(c)
                adj.setdefault(id(c), []).append(t)
    best = -10**9
    def dfs(t, seen, total):
        global best
        best = max(best, total)
        for n in adj[id(t)]:
            if id(n) not in seen:
                dfs(n, seen | {id(n)}, total + n.val)
    for t in nodes_of(root):
        dfs(t, {id(t)}, t.val)
    ok &= tr["max_path_sum"].max_path_sum(tr["max_path_sum"].build(lv)) == best
check("max path sum matches trying every path in the tree (300 cases)", ok)
ok = True
for _ in range(300):
    lv = rtree(rng.randint(0, 10), -20, 20)
    c = tr["serialize_tree"].Codec()
    ok &= tr["serialize_tree"].to_level(c.deserialize(c.serialize(tr["serialize_tree"].build(lv)))) == lv
check("serialize then deserialize gives back the same tree (300 cases)", ok)

print("\nNeetCode 150: Tries")
tri = {name: load(f"neetcode/{name}") for name in ["implement_trie", "word_dictionary", "word_search_ii"]}
ok = True
for _ in range(300):
    t, words = tri["implement_trie"].Trie(), set()
    for _ in range(rng.randint(3, 12)):
        w = "".join(rng.choice("abc") for _ in range(rng.randint(1, 4)))
        op = rng.choice(["insert", "search", "startsWith"])
        if op == "insert":
            t.insert(w); words.add(w)
        elif op == "search":
            ok &= t.search(w) == (w in words)
        else:
            ok &= t.startsWith(w) == any(x.startswith(w) for x in words)
check("trie matches a plain set of words (300 runs)", ok)
ok = True
for _ in range(300):
    d, words = tri["word_dictionary"].WordDictionary(), []
    for _ in range(rng.randint(3, 10)):
        w = "".join(rng.choice("abc") for _ in range(rng.randint(1, 3)))
        if rng.random() < 0.5:
            d.addWord(w); words.append(w)
        else:
            p = "".join("." if rng.random() < 0.4 else c for c in w)
            ok &= d.search(p) == any(len(x) == len(p) and all(a in (".", b) for a, b in zip(p, x)) for x in words)
check("add and search words matches comparing with every word (300 runs)", ok)
def word_on_board(board, w):
    rows, cols = len(board), len(board[0])
    def go(r, c, i, used):
        if not (0 <= r < rows and 0 <= c < cols) or (r, c) in used or board[r][c] != w[i]:
            return False
        if i == len(w) - 1:
            return True
        return any(go(r + dr, c + dc, i + 1, used | {(r, c)}) for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    return any(go(r, c, 0, frozenset()) for r in range(rows) for c in range(cols))
ok = True
for _ in range(300):
    rows, cols = rng.randint(1, 4), rng.randint(1, 4)
    board = [[rng.choice("abc") for _ in range(cols)] for _ in range(rows)]
    words = list({"".join(rng.choice("abc") for _ in range(rng.randint(1, 5))) for _ in range(rng.randint(1, 8))})
    got = tri["word_search_ii"].find_words([row[:] for row in board], words)
    ok &= len(got) == len(set(got)) and sorted(got) == sorted(w for w in words if word_on_board(board, w))
check("word search ii matches a separate search per word (300 boards)", ok)

print("\nNeetCode 150: Heap / Priority Queue")
hp = {name: load(f"neetcode/{name}") for name in ["kth_largest_stream", "last_stone_weight", "k_closest", "kth_largest_array", "task_scheduler", "design_twitter", "find_median"]}
ok = True
for _ in range(300):
    k = rng.randint(1, 4)
    nums = [rng.randint(-9, 9) for _ in range(rng.randint(k - 1, 6))]
    seen, kth = nums[:], hp["kth_largest_stream"].KthLargest(k, nums[:])
    for _ in range(rng.randint(1, 6)):
        v = rng.randint(-9, 9)
        seen.append(v)
        ok &= kth.add(v) == sorted(seen, reverse=True)[k - 1]
check("kth largest in a stream matches sorting everything (300 runs)", ok)
def stones_slow(s):
    s = sorted(s)
    while len(s) > 1:
        a, b = s.pop(), s.pop()
        if a != b:
            s.append(a - b)
            s.sort()
    return s[0] if s else 0
check("last stone weight matches re-sorting each turn (300 cases)", all(hp["last_stone_weight"].last_stone_weight(s[:]) == stones_slow(s) for s in ([rng.randint(1, 20) for _ in range(rng.randint(1, 9))] for _ in range(300))))
ok = True
for _ in range(300):
    pts = [[rng.randint(-6, 6), rng.randint(-6, 6)] for _ in range(rng.randint(1, 8))]
    k = rng.randint(1, len(pts))
    want = sorted(x * x + y * y for x, y in pts)[:k]
    for f in (hp["k_closest"].k_closest, hp["k_closest"].k_closest_heapify):
        got = f([p[:] for p in pts], k)
        ok &= sorted(x * x + y * y for x, y in got) == want and all(p in pts for p in got)
check("k closest points: both heap versions keep k points at the k smallest distances (300 cases)", ok)
ok = True
for _ in range(300):
    nums = [rng.randint(-9, 9) for _ in range(rng.randint(1, 10))]
    k = rng.randint(1, len(nums))
    want = sorted(nums, reverse=True)[k - 1]
    ok &= hp["kth_largest_array"].find_kth_largest(nums[:], k) == want and hp["kth_largest_array"].quickselect(nums[:], k) == want
check("kth largest in an array: heap and quickselect match sorting (300 cases)", ok)
def schedule_formula(tasks, n):
    counts = [tasks.count(t) for t in set(tasks)]
    most = max(counts)
    return max(len(tasks), (most - 1) * (n + 1) + counts.count(most))
check("task scheduler matches the counting formula (300 cases)", all(hp["task_scheduler"].least_interval(list(t), n) == schedule_formula(t, n) for t, n in (("".join(rng.choice("ABCD") for _ in range(rng.randint(1, 12))), rng.randint(0, 4)) for _ in range(300))))
ok = True
for _ in range(300):
    tw, posts, follows, tid = hp["design_twitter"].Twitter(), [], {}, 0
    for _ in range(rng.randint(3, 25)):
        op, a, b = rng.random(), rng.randint(1, 3), rng.randint(1, 3)
        if op < 0.5:
            tid += 1
            tw.postTweet(a, tid); posts.append((a, tid))
        elif op < 0.65:
            tw.follow(a, b); follows.setdefault(a, set()).add(b)
        elif op < 0.75:
            tw.unfollow(a, b); follows.setdefault(a, set()).discard(b)
        else:
            who = follows.get(a, set()) | {a}
            ok &= tw.getNewsFeed(a) == [t for u, t in reversed(posts) if u in who][:10]
check("design twitter feeds match filtering every post (300 runs)", ok)
ok = True
for _ in range(300):
    m, seen = hp["find_median"].MedianFinder(), []
    for _ in range(rng.randint(1, 12)):
        v = rng.randint(-20, 20)
        m.addNum(v); seen.append(v)
        s, n = sorted(seen), len(seen)
        ok &= m.findMedian() == (s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2)
check("find median matches sorting after every add (300 runs)", ok)

print("\nNeetCode 150: Backtracking")
bt = {name: load(f"neetcode/{name}") for name in ["subsets", "combination_sum", "permutations", "subsets_ii", "combination_sum_ii", "word_search", "palindrome_partitioning", "letter_combinations", "n_queens"]}
def canon(lists, inner=True):
    return sorted(tuple(sorted(l)) if inner else tuple(l) for l in lists)
ok = True
for _ in range(200):
    nums = rng.sample(range(1, 10), rng.randint(0, 5))
    every = [[x for j, x in enumerate(nums) if m >> j & 1] for m in range(1 << len(nums))]
    ok &= canon(bt["subsets"].subsets(nums)) == canon(every)
    ok &= canon(bt["permutations"].permute(nums), False) == canon(itertools.permutations(nums), False)
    ok &= canon(bt["permutations"].permute_insert(nums), False) == canon(itertools.permutations(nums), False)
check("subsets and both permutation versions match itertools / bitmasks (200 cases)", ok)
ok = True
for _ in range(200):
    nums = [rng.randint(1, 3) for _ in range(rng.randint(0, 6))]
    want = sorted({tuple(sorted(c)) for r in range(len(nums) + 1) for c in itertools.combinations(nums, r)})
    got = bt["subsets_ii"].subsets_with_dup(nums[:])
    ok &= len(got) == len(want) and canon(got) == want
check("subsets ii: every distinct subset exactly once (200 cases)", ok)
ok = True
for _ in range(200):
    cands = rng.sample(range(2, 9), rng.randint(1, 4))
    target = rng.randint(1, 16)
    want = sorted({tuple(sorted(c)) for r in range(1, target // min(cands) + 1) for c in itertools.combinations_with_replacement(cands, r) if sum(c) == target})
    got = bt["combination_sum"].combination_sum(cands, target)
    ok &= len(got) == len(want) and canon(got) == want
    many = [rng.randint(1, 5) for _ in range(rng.randint(1, 8))]
    want2 = sorted({tuple(sorted(c)) for r in range(1, len(many) + 1) for c in itertools.combinations(many, r) if sum(c) == target})
    got2 = bt["combination_sum_ii"].combination_sum2(many[:], target)
    ok &= len(got2) == len(want2) and canon(got2) == want2
check("combination sum i and ii match itertools, with no repeats (200 cases)", ok)
def on_board(board, w):
    R, C = len(board), len(board[0])
    def go(r, c, i, used):
        if not (0 <= r < R and 0 <= c < C) or (r, c) in used or board[r][c] != w[i]:
            return False
        return i == len(w) - 1 or any(go(r + a, c + b, i + 1, used | {(r, c)}) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    return any(go(r, c, 0, frozenset()) for r in range(R) for c in range(C))
ok = True
for _ in range(300):
    cols = rng.randint(1, 4)
    board = [[rng.choice("ABC") for _ in range(cols)] for _ in range(rng.randint(1, 3))]
    w = "".join(rng.choice("ABC") for _ in range(rng.randint(1, 5)))
    ok &= bt["word_search"].exist([r[:] for r in board], w) == on_board(board, w)
check("word search matches a separate path search (300 boards)", ok)
ok = True
for _ in range(200):
    s = "".join(rng.choice("ab") for _ in range(rng.randint(1, 8)))
    want = []
    for m in range(1 << (len(s) - 1)):
        parts, start = [], 0
        for j in range(len(s)):
            if j == len(s) - 1 or m >> j & 1:
                parts.append(s[start:j + 1]); start = j + 1
        if all(p == p[::-1] for p in parts):
            want.append(parts)
    ok &= sorted(bt["palindrome_partitioning"].partition(s)) == sorted(want)
check("palindrome partitioning matches trying every cut (200 strings)", ok)
keys = {"2": "abc", "3": "def", "4": "ghi", "5": "jkl", "6": "mno", "7": "pqrs", "8": "tuv", "9": "wxyz"}
ok = bt["letter_combinations"].letter_combinations("") == []
for _ in range(100):
    d = "".join(rng.choice("23456789") for _ in range(rng.randint(1, 4)))
    ok &= sorted(bt["letter_combinations"].letter_combinations(d)) == sorted("".join(p) for p in itertools.product(*(keys[c] for c in d)))
check("letter combinations match itertools.product (100 cases, and empty input)", ok)
def queens_ok(b):
    q = [(r, row.index("Q")) for r, row in enumerate(b)]
    return all(row.count("Q") == 1 for row in b) and len({c for _, c in q}) == len(q) and all(abs(r1 - r2) != abs(c1 - c2) for (r1, c1), (r2, c2) in itertools.combinations(q, 2))
check("n-queens: 1, 0, 0, 2, 10, 4, 40, 92 solutions for n = 1..8, all valid and distinct", all(len(sols := bt["n_queens"].solve_n_queens(n)) == c and len({tuple(b) for b in sols}) == c and all(queens_ok(b) for b in sols) for n, c in zip(range(1, 9), [1, 0, 0, 2, 10, 4, 40, 92])))

print("\nNeetCode 150: Graphs")
gr = {name: load(f"neetcode/{name}") for name in ["num_islands", "clone_graph", "max_area_island", "pacific_atlantic", "surrounded_regions", "rotting_oranges", "walls_and_gates", "course_schedule", "course_schedule_ii", "redundant_connection", "count_components", "graph_valid_tree", "word_ladder"]}
def rgrid(vals, R=None, C=None):
    R, C = R or rng.randint(1, 5), C or rng.randint(1, 5)
    return [[rng.choice(vals) for _ in range(C)] for _ in range(R)]
def comps(cells, nbrs):
    """Connected groups of cells by a plain union-find."""
    par = {c: c for c in cells}
    def find(x):
        while par[x] != x:
            x = par[x]
        return x
    for c in cells:
        for d in nbrs(c):
            if d in par:
                par[find(c)] = find(d)
    groups = {}
    for c in cells:
        groups.setdefault(find(c), []).append(c)
    return list(groups.values())
four = lambda rc: [(rc[0] + 1, rc[1]), (rc[0] - 1, rc[1]), (rc[0], rc[1] + 1), (rc[0], rc[1] - 1)]
ok = ok2 = True
for _ in range(300):
    g = rgrid("01")
    land = [(r, c) for r in range(len(g)) for c in range(len(g[0])) if g[r][c] == "1"]
    groups = comps(land, four)
    ok &= gr["num_islands"].num_islands(g) == len(groups)
    ok2 &= gr["max_area_island"].max_area_of_island([[int(v) for v in row] for row in g]) == max((len(x) for x in groups), default=0)
check("number of islands matches union-find (300 grids)", ok)
check("max area of island matches union-find (300 grids)", ok2)
ok = True
for _ in range(200):
    n = rng.randint(1, 6)
    edges = {(rng.randrange(i), i) for i in range(1, n)} | {tuple(sorted(rng.sample(range(n), 2))) for _ in range(rng.randint(0, 3)) if n > 1}
    adj = [sorted(b + 1 for a, b in edges if a == i) + sorted(a + 1 for a, b in edges if b == i) for i in range(n)]
    adj = [sorted(set(l)) for l in adj]
    orig = gr["clone_graph"].build(adj)
    copy = gr["clone_graph"].clone_graph(orig)
    seen, stack, fresh = set(), [copy], True
    while stack:
        x = stack.pop()
        if id(x) in seen:
            continue
        seen.add(id(x))
        stack.extend(x.neighbors)
    orig_ids, stack = set(), [orig]
    while stack:
        x = stack.pop()
        if id(x) in orig_ids:
            continue
        orig_ids.add(id(x))
        stack.extend(x.neighbors)
    ok &= gr["clone_graph"].to_adj(copy) == adj and not (seen & orig_ids)
check("clone graph: same shape, and no node shared with the original (200 graphs)", ok)
def drains(h, r, c):
    R, C = len(h), len(h[0])
    seen, stack, p, a = {(r, c)}, [(r, c)], False, False
    while stack:
        y, x = stack.pop()
        p |= y == 0 or x == 0
        a |= y == R - 1 or x == C - 1
        for ny, nx in four((y, x)):
            if 0 <= ny < R and 0 <= nx < C and (ny, nx) not in seen and h[ny][nx] <= h[y][x]:
                seen.add((ny, nx)); stack.append((ny, nx))
    return p and a
ok = True
for _ in range(200):
    h = rgrid(range(1, 6))
    ok &= sorted(gr["pacific_atlantic"].pacific_atlantic(h)) == [[r, c] for r in range(len(h)) for c in range(len(h[0])) if drains(h, r, c)]
check("pacific atlantic matches following the water from every cell (200 grids)", ok)
ok = True
for _ in range(300):
    b = rgrid("XO")
    R, C = len(b), len(b[0])
    os_ = [(r, c) for r in range(R) for c in range(C) if b[r][c] == "O"]
    want = [row[:] for row in b]
    for grp in comps(os_, four):
        if not any(r in (0, R - 1) or c in (0, C - 1) for r, c in grp):
            for r, c in grp:
                want[r][c] = "X"
    got = [row[:] for row in b]
    gr["surrounded_regions"].solve(got)
    ok &= got == want
check("surrounded regions matches capturing every region that misses the border (300 boards)", ok)
def rot_slow(g):
    g = [row[:] for row in g]
    t = 0
    while True:
        new = [(r, c) for r in range(len(g)) for c in range(len(g[0])) if g[r][c] == 1 and any(0 <= y < len(g) and 0 <= x < len(g[0]) and g[y][x] == 2 for y, x in four((r, c)))]
        if not new:
            break
        for r, c in new:
            g[r][c] = 2
        t += 1
    return -1 if any(1 in row for row in g) else t
check("rotting oranges matches a minute-by-minute simulation (300 grids)", all(gr["rotting_oranges"].oranges_rotting([row[:] for row in g]) == rot_slow(g) for g in (rgrid([0, 1, 1, 2]) for _ in range(300))))
INF = gr["walls_and_gates"].INF
ok = True
for _ in range(300):
    g = rgrid([INF, INF, -1, 0])
    R, C = len(g), len(g[0])
    want = [row[:] for row in g]
    for r in range(R):
        for c in range(C):
            if g[r][c] != INF:
                continue
            seen, frontier, d = {(r, c)}, [(r, c)], 0
            while frontier and want[r][c] == INF:
                d += 1
                nxt = []
                for y, x in frontier:
                    for ny, nx in four((y, x)):
                        if 0 <= ny < R and 0 <= nx < C and (ny, nx) not in seen and g[ny][nx] != -1:
                            if g[ny][nx] == 0:
                                want[r][c] = d
                            seen.add((ny, nx)); nxt.append((ny, nx))
                frontier = nxt
    got = [row[:] for row in g]
    gr["walls_and_gates"].walls_and_gates(got)
    ok &= got == want
check("walls and gates matches a BFS from every room to its nearest gate (300 grids)", ok)
ok = True
for _ in range(300):
    n = rng.randint(1, 6)
    pre = list({(a, b) for a, b in (rng.sample(range(n), 2) for _ in range(rng.randint(0, n + 1)) if n > 1)})
    taken, order, progress = set(), [], True
    while progress:
        progress = False
        for c in range(n):
            if c not in taken and all(b in taken for a, b in pre if a == c):
                taken.add(c); order.append(c); progress = True
    possible = len(order) == n
    ok &= gr["course_schedule"].can_finish(n, [list(p) for p in pre]) == possible
    got = gr["course_schedule_ii"].find_order(n, [list(p) for p in pre])
    if possible:
        pos = {c: i for i, c in enumerate(got)}
        ok &= sorted(got) == list(range(n)) and all(pos[b] < pos[a] for a, b in pre)
    else:
        ok &= got == []
check("course schedule i and ii: possible exactly when Kahn finishes, and every order respects the prerequisites (300 cases)", ok)
ok = True
for _ in range(300):
    n = rng.randint(3, 8)
    edges = [[rng.randint(1, v - 1), v] for v in range(2, n + 1)]
    while True:
        a, b = sorted(rng.sample(range(1, n + 1), 2))
        if [a, b] not in edges and [b, a] not in edges:
            edges.append([a, b]); break
    rng.shuffle(edges)
    want = None
    for i in range(len(edges) - 1, -1, -1):
        rest = edges[:i] + edges[i + 1:]
        if len(comps(list(range(1, n + 1)), lambda v: [b for a, b in rest if a == v] + [a for a, b in rest if b == v])) == 1:
            want = edges[i]; break
    ok &= gr["redundant_connection"].find_redundant_connection([e[:] for e in edges]) == want
check("redundant connection matches removing each edge and checking for a tree (300 cases)", ok)
ok = True
for _ in range(300):
    n = rng.randint(1, 7)
    edges = [list(e) for e in {tuple(sorted(rng.sample(range(n), 2))) for _ in range(rng.randint(0, n)) if n > 1}]
    groups = comps(list(range(n)), lambda v: [b for a, b in edges if a == v] + [a for a, b in edges if b == v])
    ok &= gr["count_components"].count_components(n, edges) == len(groups)
    ok &= gr["graph_valid_tree"].valid_tree(n, edges) == (len(groups) == 1 and len(edges) == n - 1)
check("connected components and valid tree match union-find and the n - 1 edges rule (300 graphs)", ok)
ok = True
for _ in range(300):
    words = list({"".join(rng.choice("abc") for _ in range(3)) for _ in range(rng.randint(2, 8))})
    begin, end = "".join(rng.choice("abc") for _ in range(3)), rng.choice(words)
    dist, frontier = {begin: 1}, [begin]
    while frontier:
        nxt = []
        for w in frontier:
            for x in words:
                if x not in dist and sum(p != q for p, q in zip(w, x)) == 1:
                    dist[x] = dist[w] + 1; nxt.append(x)
        frontier = nxt
    want = dist.get(end, 0) if begin != end else 1
    ok &= gr["word_ladder"].ladder_length(begin, end, words[:]) == want
check("word ladder matches a BFS that compares every pair of words (300 cases)", ok)

print("\nNeetCode 150: Advanced Graphs")
ag = {name: load(f"neetcode/{name}") for name in ["reconstruct_itinerary", "min_cost_connect", "network_delay", "swim_rising_water", "alien_dictionary", "cheapest_flights"]}
ok = True
for _ in range(200):
    names = ["JFK", "ATL", "SFO", "LHR"][:rng.randint(2, 4)]
    at, tickets = "JFK", []
    for _ in range(rng.randint(1, 6)):
        to = rng.choice([x for x in names if x != at]); tickets.append([at, to]); at = to
    rng.shuffle(tickets)
    # Every ordering of the tickets that forms a path from JFK; the answer is the smallest.
    best = min((["JFK"] + [b for _, b in perm]) for perm in itertools.permutations(tickets) if perm[0][0] == "JFK" and all(perm[i][1] == perm[i + 1][0] for i in range(len(perm) - 1)))
    ok &= ag["reconstruct_itinerary"].find_itinerary([t[:] for t in tickets]) == best
check("reconstruct itinerary matches the smallest valid ordering of the tickets (200 cases)", ok)
def mst_brute(pts):
    """Kruskal, as an independent method."""
    n = len(pts)
    es = sorted((abs(a[0] - b[0]) + abs(a[1] - b[1]), i, j) for i, a in enumerate(pts) for j, b in enumerate(pts) if i < j)
    par = list(range(n))
    def find(x):
        while par[x] != x:
            x = par[x]
        return x
    total = 0
    for d, i, j in es:
        if find(i) != find(j):
            par[find(i)] = find(j); total += d
    return total
check("min cost to connect points matches Kruskal (200 cases)", all(ag["min_cost_connect"].min_cost_connect_points(p) == mst_brute(p) for p in ([[rng.randint(-9, 9), rng.randint(-9, 9)] for _ in range(rng.randint(1, 8))] for _ in range(200))))
ok = ok2 = True
for _ in range(200):
    n = rng.randint(1, 6)
    edges = [[rng.randint(1, n), rng.randint(1, n), rng.randint(1, 9)] for _ in range(rng.randint(0, 10))]
    edges = [e for e in edges if e[0] != e[1]]
    k = rng.randint(1, n)
    d = {k: 0}
    for _ in range(n):
        for u, v, w in edges:
            if u in d and d[u] + w < d.get(v, float("inf")):
                d[v] = d[u] + w
    ok &= ag["network_delay"].network_delay_time(edges, n, k) == (max(d.values()) if len(d) == n else -1)
    m = rng.randint(2, 5)
    fl = [[a, b, rng.randint(1, 9) * 10] for a, b in {(rng.randrange(m), rng.randrange(m)) for _ in range(rng.randint(1, 8))} if a != b]
    src, dst, kk = rng.randrange(m), rng.randrange(m), rng.randint(0, 2)
    best = [float("inf")]
    def go(c, cost, left):
        if c == dst:
            best[0] = min(best[0], cost)
        if left:
            for a, b, p in fl:
                if a == c:
                    go(b, cost + p, left - 1)
    go(src, 0, kk + 1)
    ok2 &= ag["cheapest_flights"].find_cheapest_price(m, fl, src, dst, kk) == (-1 if best[0] == float("inf") else best[0])
check("network delay time matches Bellman-Ford (200 cases)", ok)
check("cheapest flights matches trying every route of up to k + 1 flights (200 cases)", ok2)
ok = True
for _ in range(200):
    n = rng.randint(1, 4)
    vals = rng.sample(range(n * n), n * n)
    g = [vals[r * n:(r + 1) * n] for r in range(n)]
    t = 0
    while True:
        seen, stack = ({(0, 0)}, [(0, 0)]) if g[0][0] <= t else (set(), [])
        while stack:
            r, c = stack.pop()
            for y, x in four((r, c)):
                if 0 <= y < n and 0 <= x < n and (y, x) not in seen and g[y][x] <= t:
                    seen.add((y, x)); stack.append((y, x))
        if (n - 1, n - 1) in seen:
            break
        t += 1
    ok &= ag["swim_rising_water"].swim_in_water(g) == t
check("swim in rising water matches trying t = 0, 1, 2, ... (200 grids)", ok)
ok = True
for _ in range(300):
    alpha = rng.sample("abcd", 4)
    words = sorted(("".join(rng.choice(alpha) for _ in range(rng.randint(1, 3))) for _ in range(rng.randint(1, 5))), key=lambda w: [alpha.index(c) for c in w])
    if rng.random() < 0.3 and len(words) > 1:
        words[0], words[1] = words[1], words[0]
    got = ag["alien_dictionary"].alien_order(words[:])
    letters = sorted(set("".join(words)))
    def fits(order):
        key = lambda w: [order.index(c) for c in w]
        return all(key(words[i]) <= key(words[i + 1]) for i in range(len(words) - 1))
    possible = any(fits("".join(p)) for p in itertools.permutations(letters))
    ok &= (sorted(got) == letters and fits(got)) if possible else got == ""
check("alien dictionary: a valid alphabet exactly when one exists (300 cases)", ok)

print("\nNeetCode 150: 1-D Dynamic Programming")
d1 = {name: load(f"neetcode/{name}") for name in ["climbing_stairs", "min_cost_stairs", "house_robber", "house_robber_ii", "longest_palindrome", "palindromic_substrings", "decode_ways", "coin_change", "max_product", "word_break", "lis", "partition_subset"]}
@lru_cache(maxsize=None)
def stairs(n):
    return 1 if n <= 1 else stairs(n - 1) + stairs(n - 2)
check("climbing stairs matches the recursion for n = 1..30", all(d1["climbing_stairs"].climb_stairs(n) == stairs(n) for n in range(1, 31)))
ok = ok2 = ok3 = True
for _ in range(300):
    cost = [rng.randint(0, 20) for _ in range(rng.randint(2, 9))]
    def mc(i):
        return 0 if i >= len(cost) else cost[i] + min(mc(i + 1), mc(i + 2))
    ok &= d1["min_cost_stairs"].min_cost_climbing_stairs(cost[:]) == min(mc(0), mc(1))
    nums = [rng.randint(0, 12) for _ in range(rng.randint(1, 9))]
    n = len(nums)
    def best(idx):
        return max((sum(nums[i] for i in c) for r in range(len(idx) + 1) for c in itertools.combinations(idx, r) if all(b - a > 1 for a, b in zip(c, c[1:]))), default=0)
    ok2 &= d1["house_robber"].rob(nums) == best(list(range(n)))
    circle = max((sum(nums[i] for i in c) for r in range(n + 1) for c in itertools.combinations(range(n), r) if all(b - a > 1 for a, b in zip(c, c[1:])) and not (n > 1 and 0 in c and n - 1 in c)), default=0)
    ok3 &= d1["house_robber_ii"].rob(nums) == circle
check("min cost climbing stairs matches the recursion (300 cases)", ok)
check("house robber matches trying every non-adjacent set (300 cases)", ok2)
check("house robber ii matches trying every set with no neighbours round the circle (300 cases)", ok3)
ok = True
for _ in range(300):
    s = "".join(rng.choice("abc") for _ in range(rng.randint(1, 9)))
    subs = [s[i:j] for i in range(len(s)) for j in range(i + 1, len(s) + 1)]
    pals = [t for t in subs if t == t[::-1]]
    got = d1["longest_palindrome"].longest_palindrome(s)
    ok &= got == got[::-1] and got in s and len(got) == max(map(len, pals))
    ok &= d1["palindromic_substrings"].count_substrings(s) == len(pals)
check("longest palindrome and palindromic substrings match checking every substring (300 strings)", ok)
ok = True
for _ in range(300):
    s = "".join(rng.choice("0112223456") for _ in range(rng.randint(1, 8)))
    def dec(i):
        if i == len(s):
            return 1
        if s[i] == "0":
            return 0
        return dec(i + 1) + (dec(i + 2) if i + 1 < len(s) and 10 <= int(s[i:i + 2]) <= 26 else 0)
    ok &= d1["decode_ways"].num_decodings(s) == dec(0)
check("decode ways matches the recursion (300 strings)", ok)
ok = True
for _ in range(300):
    coins = rng.sample(range(1, 8), rng.randint(1, 3))
    amount = rng.randint(0, 15)
    fewest = min((r for r in range(amount + 1) for c in itertools.combinations_with_replacement(coins, r) if sum(c) == amount), default=-1)
    ok &= d1["coin_change"].coin_change(coins, amount) == fewest
check("coin change matches trying every multiset of coins (300 cases)", ok)
ok = True
for _ in range(300):
    nums = [rng.randint(-4, 4) for _ in range(rng.randint(1, 8))]
    want = max(math.prod(nums[i:j]) for i in range(len(nums)) for j in range(i + 1, len(nums) + 1))
    ok &= d1["max_product"].max_product(nums) == want
check("maximum product subarray matches every subarray (300 cases)", ok)
ok = True
for _ in range(300):
    words = list({"".join(rng.choice("ab") for _ in range(rng.randint(1, 3))) for _ in range(rng.randint(1, 3))})
    s = "".join(rng.choice("ab") for _ in range(rng.randint(1, 8)))
    def wb(i):
        return i == len(s) or any(s.startswith(w, i) and wb(i + len(w)) for w in words)
    ok &= d1["word_break"].word_break(s, words) == wb(0)
check("word break matches the recursion (300 cases)", ok)
ok = True
for _ in range(300):
    nums = [rng.randint(0, 9) for _ in range(rng.randint(1, 10))]
    want = max(len(c) for r in range(1, len(nums) + 1) for c in itertools.combinations(nums, r) if all(a < b for a, b in zip(c, c[1:])))
    ok &= d1["lis"].length_of_lis(nums) == want
    parts = [rng.randint(1, 9) for _ in range(rng.randint(1, 9))]
    ok &= d1["partition_subset"].can_partition(parts) == any(2 * sum(c) == sum(parts) for r in range(len(parts) + 1) for c in itertools.combinations(parts, r))
check("lis and partition equal subset sum match trying every subsequence / subset (300 cases)", ok)

print("\nNeetCode 150: 2-D Dynamic Programming")
import re  # to check regex matching against Python's own engine
d2 = {name: load(f"neetcode/{name}") for name in ["unique_paths", "lcs", "stock_cooldown", "coin_change_ii", "target_sum", "interleaving_string", "longest_increasing_path", "distinct_subsequences", "edit_distance_nc", "burst_balloons", "regex_matching"]}
check("unique paths matches the binomial coefficient (m, n = 1..9)", all(d2["unique_paths"].unique_paths(m, n) == math.comb(m + n - 2, m - 1) for m in range(1, 10) for n in range(1, 10)))
def rs(alpha, lo, hi):
    return "".join(rng.choice(alpha) for _ in range(rng.randint(lo, hi)))
ok = True
for _ in range(300):
    a, b = rs("abc", 0, 6), rs("abc", 0, 6)
    best = max((r for r in range(min(len(a), len(b)) + 1) for c in itertools.combinations(a, r) if any(c == d for d in itertools.combinations(b, r))), default=0)
    ok &= d2["lcs"].longest_common_subsequence(a, b) == best
    ok &= d2["edit_distance_nc"].min_distance(a, b) == edit_distance(a, b)
    t = rs("ab", 1, 3)
    ok &= d2["distinct_subsequences"].num_distinct(a, t) == sum(1 for c in itertools.combinations(range(len(a)), len(t)) if "".join(a[i] for i in c) == t)
check("lcs, edit distance and distinct subsequences match brute force (300 cases)", ok)
ok = True
for _ in range(300):
    prices = [rng.randint(0, 9) for _ in range(rng.randint(1, 8))]
    def best(i, holding):
        if i >= len(prices):
            return 0
        wait = best(i + 1, holding)
        return max(wait, prices[i] + best(i + 2, False)) if holding else max(wait, -prices[i] + best(i + 1, True))
    ok &= d2["stock_cooldown"].max_profit(prices) == best(0, False)
check("stock with cooldown matches the plain recursion (300 cases)", ok)
ok = True
for _ in range(300):
    coins = rng.sample(range(1, 7), rng.randint(1, 3))
    amount = rng.randint(0, 12)
    combos = {tuple(sorted(c)) for r in range(amount + 1) for c in itertools.combinations_with_replacement(coins, r) if sum(c) == amount}
    ok &= d2["coin_change_ii"].change(amount, coins) == len(combos)
    nums = [rng.randint(0, 4) for _ in range(rng.randint(1, 6))]
    target = rng.randint(-5, 5)
    ok &= d2["target_sum"].find_target_sum_ways(nums, target) == sum(1 for signs in itertools.product((1, -1), repeat=len(nums)) if sum(s * v for s, v in zip(signs, nums)) == target)
check("coin change ii and target sum match counting every combination / sign choice (300 cases)", ok)
def interleaves(s1, s2, s3):
    """Try every set of positions in s3 for s1's letters; s2 fills the rest."""
    if len(s1) + len(s2) != len(s3):
        return False
    for pos in itertools.combinations(range(len(s3)), len(s1)):
        a, b, chosen = iter(s1), iter(s2), set(pos)
        if "".join(next(a) if k in chosen else next(b) for k in range(len(s3))) == s3:
            return True
    return False
ok = True
for _ in range(300):
    s1, s2 = rs("ab", 0, 4), rs("ab", 0, 4)
    s3 = rs("ab", len(s1) + len(s2), len(s1) + len(s2)) if rng.random() < 0.5 else "".join(rng.sample(s1 + s2, len(s1 + s2)))
    want = interleaves(s1, s2, s3)
    ok &= d2["interleaving_string"].is_interleave(s1, s2, s3) == want
check("interleaving string matches trying every way to place s1's letters (300 cases)", ok)
ok = True
for _ in range(300):
    s, p = rs("ab", 0, 5), "".join(rng.choice(["a", "b", ".", "a*", "b*", ".*"]) for _ in range(rng.randint(0, 4)))
    ok &= d2["regex_matching"].is_match(s, p) == bool(re.fullmatch(p, s))
check("regular expression matching agrees with Python's re.fullmatch (300 cases)", ok)
ok = True
for _ in range(200):
    R, C = rng.randint(1, 4), rng.randint(1, 4)
    m = [[rng.randint(0, 9) for _ in range(C)] for _ in range(R)]
    def walk(r, c):
        return 1 + max([walk(y, x) for y, x in four((r, c)) if 0 <= y < R and 0 <= x < C and m[y][x] > m[r][c]], default=0)
    ok &= d2["longest_increasing_path"].longest_increasing_path(m) == max(walk(r, c) for r in range(R) for c in range(C))
    b = [rng.randint(1, 9) for _ in range(rng.randint(1, 5))]
    def burst(bs):
        return max(((bs[i - 1] if i else 1) * bs[i] * (bs[i + 1] if i + 1 < len(bs) else 1) + burst(bs[:i] + bs[i + 1:]) for i in range(len(bs))), default=0)
    ok &= d2["burst_balloons"].max_coins(b[:]) == burst(b)
check("longest increasing path and burst balloons match exhaustive search (200 cases)", ok)

print("\nNeetCode 150: Greedy")
gd = {name: load(f"neetcode/{name}") for name in ["max_subarray", "jump_game", "jump_game_ii", "gas_station", "hand_of_straights", "merge_triplets", "partition_labels", "valid_parenthesis_string"]}
ok = True
for _ in range(300):
    nums = [rng.randint(-6, 6) for _ in range(rng.randint(1, 9))]
    ok &= gd["max_subarray"].max_sub_array(nums) == max(sum(nums[i:j]) for i in range(len(nums)) for j in range(i + 1, len(nums) + 1))
    jumps = [rng.randint(0, 3) for _ in range(rng.randint(1, 8))]
    reach = {0}
    for i in range(len(jumps)):
        if i in reach:
            reach |= set(range(i + 1, i + jumps[i] + 1))
    ok &= gd["jump_game"].can_jump(jumps) == (len(jumps) - 1 in reach)
    steps = [rng.randint(1, 3) for _ in range(rng.randint(1, 8))]
    dist, queue = {0: 0}, [0]  # plain BFS over indexes
    for i in queue:
        for j in range(i + 1, min(len(steps), i + steps[i] + 1)):
            if j not in dist:
                dist[j] = dist[i] + 1
                queue.append(j)
    ok &= gd["jump_game_ii"].jump(steps) == dist[len(steps) - 1]
check("maximum subarray, jump game and jump game ii match brute force (300 cases)", ok)
ok = True
for _ in range(300):
    n = rng.randint(1, 6)
    gas, cost = [rng.randint(0, 5) for _ in range(n)], [rng.randint(0, 5) for _ in range(n)]
    def works(s):
        tank = 0
        for k in range(n):
            i = (s + k) % n
            tank += gas[i] - cost[i]
            if tank < 0:
                return False
        return True
    ok &= gd["gas_station"].can_complete_circuit(gas, cost) == next((s for s in range(n) if works(s)), -1)
check("gas station matches trying every start (300 cases)", ok)
ok = True
for _ in range(300):
    size = rng.randint(1, 3)
    hand = [rng.randint(1, 6) for _ in range(rng.randint(1, 9))]
    def can_group(cards):
        if not cards:
            return True
        low = min(cards)
        rest = list(cards)
        for v in range(low, low + size):
            if v not in rest:
                return False
            rest.remove(v)
        return can_group(rest)
    ok &= gd["hand_of_straights"].is_n_straight_hand(hand[:], size) == (len(hand) % size == 0 and can_group(hand))
    trips = [[rng.randint(1, 5) for _ in range(3)] for _ in range(rng.randint(1, 5))]
    target = [rng.randint(1, 5) for _ in range(3)]
    ok &= gd["merge_triplets"].merge_triplets(trips, target) == any([max(t[k] for t in c) for k in range(3)] == target for r in range(1, len(trips) + 1) for c in itertools.combinations(trips, r))
check("hand of straights and merge triplets match exhaustive search (300 cases)", ok)
ok = True
for _ in range(300):
    s = "".join(rng.choice("abcde") for _ in range(rng.randint(1, 10)))
    # The most parts: cut after i whenever no letter in s[:i+1] appears again later.
    want, size = [], 0
    for i in range(len(s)):
        size += 1
        if not set(s[:i + 1]) & set(s[i + 1:]):
            want.append(size); size = 0
    ok &= gd["partition_labels"].partition_labels(s) == want
    t = "".join(rng.choice("()*") for _ in range(rng.randint(1, 8)))
    def balanced(x):
        depth = 0
        for c in x:
            depth += 1 if c == "(" else -1
            if depth < 0:
                return False
        return depth == 0
    stars = [i for i, c in enumerate(t) if c == "*"]
    any_ok = any(balanced("".join(choice[stars.index(i)] if c == "*" else c for i, c in enumerate(t))) for choice in itertools.product(["(", ")", ""], repeat=len(stars)))
    ok &= gd["valid_parenthesis_string"].check_valid_string(t) == any_ok
check("partition labels and valid parenthesis string match brute force (300 cases)", ok)

print("\nNeetCode 150: Intervals")
iv = {name: load(f"neetcode/{name}") for name in ["insert_interval", "merge_intervals", "non_overlapping", "meeting_rooms", "meeting_rooms_ii", "min_interval_query"]}
def covered(ivs):
    """Merge by marking every half-step covered, as an independent check."""
    pts = sorted({x for a, b in ivs for x in (a, b)})
    if not pts:
        return []
    cover = set()
    for a, b in ivs:
        cover |= {2 * x for x in range(a, b + 1)} | {2 * x + 1 for x in range(a, b)}
    out, cur = [], None
    for h in range(2 * pts[0], 2 * pts[-1] + 1):
        if h in cover:
            cur = [h // 2, h // 2] if cur is None else [cur[0], (h + 1) // 2 if h % 2 else h // 2]
        elif cur is not None:
            out.append(cur); cur = None
    if cur is not None:
        out.append(cur)
    return out
def rand_ivs(n_lo, n_hi):
    return [[a, a + rng.randint(1, 4)] for a in (rng.randint(0, 10) for _ in range(rng.randint(n_lo, n_hi)))]
ok = True
for _ in range(300):
    ivs = rand_ivs(1, 6)
    ok &= iv["merge_intervals"].merge([x[:] for x in ivs]) == covered(ivs)
    base = covered(rand_ivs(0, 4))
    a = rng.randint(0, 10)
    new = [a, a + rng.randint(0, 4)]
    ok &= iv["insert_interval"].insert([x[:] for x in base], new[:]) == covered(base + [new])
check("merge and insert interval match marking the covered points (300 cases)", ok)
ok = True
for _ in range(300):
    ivs = rand_ivs(1, 7)
    best = max(r for r in range(len(ivs) + 1) for c in itertools.combinations(sorted(ivs), r) if all(c[k][0] >= c[k - 1][1] for k in range(1, r)))
    ok &= iv["non_overlapping"].erase_overlap_intervals([x[:] for x in ivs]) == len(ivs) - best
    clash = any(a[0] < b[1] and b[0] < a[1] for a, b in itertools.combinations(ivs, 2))
    ok &= iv["meeting_rooms"].can_attend_meetings([x[:] for x in ivs]) == (not clash)
    ok &= iv["meeting_rooms_ii"].min_meeting_rooms([x[:] for x in ivs]) == max(sum(1 for a, b in ivs if a <= t < b) for t in range(0, 16))
check("non-overlapping intervals and meeting rooms i and ii match brute force (300 cases)", ok)
ok = True
for _ in range(300):
    ivs = rand_ivs(1, 5)
    qs = [rng.randint(0, 15) for _ in range(rng.randint(1, 5))]
    want = [min((b - a + 1 for a, b in ivs if a <= q <= b), default=-1) for q in qs]
    ok &= iv["min_interval_query"].min_interval([x[:] for x in ivs], qs) == want
check("minimum interval for each query matches scanning every interval (300 cases)", ok)

print("\nNeetCode 150: Math & Geometry")
mg = {name: load(f"neetcode/{name}") for name in ["rotate_image", "spiral_matrix", "set_matrix_zeroes", "happy_number", "plus_one", "pow_x_n", "multiply_strings", "detect_squares"]}
ok = True
for _ in range(200):
    n = rng.randint(1, 5)
    m = [[rng.randint(0, 9) for _ in range(n)] for _ in range(n)]
    got = [row[:] for row in m]
    mg["rotate_image"].rotate(got)
    ok &= got == [list(r) for r in zip(*m[::-1])]
    R, C = rng.randint(1, 5), rng.randint(1, 5)
    g = [[r * C + c for c in range(C)] for r in range(R)]
    want, grid_ = [], [row[:] for row in g]
    while grid_:
        want += grid_.pop(0)
        grid_ = [list(r) for r in zip(*grid_)][::-1]  # turn the rest anticlockwise
    ok &= mg["spiral_matrix"].spiral_order(g) == want
    z = [[0 if rng.random() < 0.2 else 1 for _ in range(C)] for _ in range(R)]
    zr = {r for r in range(R) if 0 in z[r]}
    zc = {c for c in range(C) if any(z[r][c] == 0 for r in range(R))}
    got = [row[:] for row in z]
    mg["set_matrix_zeroes"].set_zeroes(got)
    ok &= got == [[0 if r in zr or c in zc else z[r][c] for c in range(C)] for r in range(R)]
check("rotate image, spiral matrix and set matrix zeroes match simple rebuilds (200 cases)", ok)
def happy_slow(n):
    for _ in range(1000):
        if n == 1:
            return True
        n = sum(int(d) ** 2 for d in str(n))
    return n == 1
check("happy number matches 1,000 rounds of the process (n = 1..500)", all(mg["happy_number"].is_happy(n) == happy_slow(n) for n in range(1, 501)))
ok = True
for _ in range(300):
    digits = [rng.randint(1, 9)] + [rng.choice([9, 9, 0, 5]) for _ in range(rng.randint(0, 6))]
    ok &= mg["plus_one"].plus_one(digits[:]) == [int(d) for d in str(int("".join(map(str, digits))) + 1)]
    a, b = str(rng.randint(0, 10 ** rng.randint(1, 12))), str(rng.randint(0, 10 ** rng.randint(1, 12)))
    ok &= mg["multiply_strings"].multiply(a, b) == str(int(a) * int(b))
    x, e = rng.choice([2, 3, -2, 0.5, 1.5]), rng.randint(-8, 12)
    ok &= math.isclose(mg["pow_x_n"].my_pow(x, e), x ** e, rel_tol=1e-9)
check("plus one, multiply strings and pow match Python's own arithmetic (300 cases)", ok)
ok = True
for _ in range(200):
    ds, pts = mg["detect_squares"].DetectSquares(), []
    for _ in range(rng.randint(3, 12)):
        q = [rng.randint(0, 3), rng.randint(0, 3)]
        if rng.random() < 0.7:
            ds.add(q); pts.append(tuple(q))
        else:
            want = sum(1 for a in pts for b in pts for c in pts
                       if a[0] != q[0] and abs(a[0] - q[0]) == abs(a[1] - q[1]) and b == (a[0], q[1]) and c == (q[0], a[1]))
            ok &= ds.count(q) == want
check("detect squares matches trying every triple of stored points (200 runs)", ok)

print("\nNeetCode 150: Bit Manipulation")
bm = {name: load(f"neetcode/{name}") for name in ["single_number", "number_of_1_bits", "counting_bits", "reverse_bits", "missing_number", "sum_two_integers", "reverse_integer"]}
ok = True
for _ in range(300):
    vals = rng.sample(range(-50, 50), rng.randint(1, 6))
    nums = vals[1:] * 2 + vals[:1]
    rng.shuffle(nums)
    ok &= bm["single_number"].single_number(nums) == vals[0]
    n = rng.randint(0, 2 ** 32 - 1)
    ok &= bm["number_of_1_bits"].hamming_weight(n) == bin(n).count("1")
    ok &= bm["reverse_bits"].reverse_bits(n) == int(format(n, "032b")[::-1], 2)
    m = rng.randint(1, 30)
    ok &= bm["missing_number"].missing_number([v for v in rng.sample(range(m + 1), m + 1) if v != m // 2]) == m // 2
    a, b = rng.randint(-1000, 1000), rng.randint(-1000, 1000)
    ok &= bm["sum_two_integers"].get_sum(a, b) == a + b
check("single number, 1 bits, reverse bits, missing number and sum of two integers match Python (300 cases)", ok)
check("counting bits matches bin(i).count('1') for n = 0..300", all(bm["counting_bits"].count_bits(n) == [bin(i).count("1") for i in range(n + 1)] for n in range(0, 301, 7)))
def rev_ref(x):
    r = int(str(abs(x))[::-1]) * (1 if x >= 0 else -1)
    return r if -2 ** 31 <= r <= 2 ** 31 - 1 else 0
xs = [rng.randint(-2 ** 31, 2 ** 31 - 1) for _ in range(300)] + [0, 2 ** 31 - 1, -2 ** 31, 1463847412, -1463847412, 1534236469]
check("reverse integer matches reversing the string with full-size ints, including the 32-bit edges", all(bm["reverse_integer"].reverse(x) == rev_ref(x) for x in xs))

print("\nRAG: standard-library teaching pipeline")
rag = load("rag")
check("cosine handles identical, perpendicular, opposite and scaled vectors",
      math.isclose(rag.cosine([3, 4], [6, 8]), 1) and rag.cosine([1, 0], [0, 1]) == 0
      and rag.cosine([1, 0], [-1, 0]) == -1 and math.isclose(rag.cosine([1, 0], [3, 4]), 0.6))
invalid_vectors = [([], []), ([0, 0], [1, 0]), ([1], [1, 2]), ([math.nan], [1]), ([math.inf], [1])]
rejected = 0
for a, b in invalid_vectors:
    try:
        rag.cosine(a, b)
    except ValueError:
        rejected += 1
check("cosine rejects undefined or invalid inputs", rejected == len(invalid_vectors))
toy_document = [{'id': 'test', 'title': 'Test', 'sentences': [{'id': str(i), 'text': f'Sentence {i}.'} for i in range(5)]}]
check("chunk boundaries and overlap preserve the actual source sentences",
      [c['sentence_ids'] for c in rag.chunk_documents(toy_document, 3, 0)] == [['0', '1', '2'], ['3', '4']]
      and [c['sentence_ids'] for c in rag.chunk_documents(toy_document, 3, 1)] == [['0', '1', '2'], ['2', '3', '4']]
      and rag.chunk_documents([], 2, 1) == [])
rejected = 0
for size, overlap in [(1, 0), (2, 2), (3.5, 1), (True, 0)]:
    try:
        rag.chunk_documents(toy_document, size, overlap)
    except ValueError:
        rejected += 1
check("invalid chunk settings are rejected", rejected == 4)
toy_index = [{'id': str(i), 'source': 'Test', 'sentence_ids': [str(i)], 'text': f'Passage {i}', 'embedding': v}
             for i, v in enumerate(([1, 0], [1, 0], [0, 1], [-1, 0]))]
ranked, selected = rag.rank_chunks(toy_index, [1, 0], top_k=4, minimum_similarity=0)
check("ranking keeps index order on ties, includes cutoff equality and excludes lower scores",
      [r['chunk']['id'] for r in ranked] == ['0', '1', '2', '3']
      and [r['chunk']['id'] for r in selected] == ['0', '1', '2'] and ranked[-1]['reason'] == 'below-cutoff')
check("top-k, fewer-than-k and empty index selection work",
      len(rag.rank_chunks(toy_index, [1, 0], 1)[1]) == 1
      and len(rag.rank_chunks(toy_index[:1], [1, 0], 4)[1]) == 1
      and rag.rank_chunks([], [1, 0])[1] == [])
rejected = 0
for k, cutoff in [(0, None), (5, None), (1.5, None), (2, math.nan), (2, -1.1), (2, 1.1)]:
    try:
        rag.rank_chunks(toy_index, [1, 0], k, cutoff)
    except ValueError:
        rejected += 1
check("invalid retrieval settings are rejected", rejected == 6)
prompt = rag.build_prompt('Which passage?', selected)
check("prompt contains exactly selected source text and the question",
      all(r['chunk']['text'] in prompt and r['chunk']['source'] in prompt for r in selected)
      and 'Passage 3' not in prompt and prompt.endswith('Question: Which passage?')
      and '(No passages passed retrieval.)' in rag.build_prompt('Unknown?', []))
direct = rag.run(rag.QUESTIONS[0])
partial = rag.run(rag.QUESTIONS[1], top_k=1)
complete = rag.run(rag.QUESTIONS[1], top_k=3)
unknown = rag.run(rag.QUESTIONS[2])
check("simulation distinguishes supported, partial and absent evidence",
      direct['answer']['status'] == complete['answer']['status'] == 'supported'
      and partial['answer']['status'] == 'partial' and len(partial['answer']['claims']) == 1
      and unknown['answer'] == {'status': 'insufficient', 'claims': []})
selected_by_id = {r['chunk']['id']: r['chunk'] for r in complete['selected']}
check("every simulated claim cites selected chunks containing its required evidence",
      all(set(claim['evidence_ids']) <= {s for citation in claim['citations'] for s in selected_by_id[citation]['sentence_ids']}
          for claim in complete['answer']['claims']))
empty = rag.run(rag.QUESTIONS[1], minimum_similarity=1)
check("a high cutoff produces empty context and no supported claims",
      empty['selected'] == [] and empty['answer']['status'] == 'insufficient'
      and '(No passages passed retrieval.)' in empty['prompt'])

if failures:
    print(f"\n{len(failures)} check(s) failed:")
    for f in failures:
        print("  ", f)
    sys.exit(1)
print("\nAll guide solutions check out.")
