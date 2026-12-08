"""The templates. Each program computes every number it shows.

Programs run in the browser's sandbox (see program_check.py): `import viz`,
the allowed standard modules, no private attributes. `P` holds the params.
Every template is run with its defaults and with other params in
tests/test_viz_templates.py, and must pass the app's layout check.
"""

from typing import List

from pydantic import BaseModel, Field, field_validator, model_validator

from app.viz_templates import Template

Word = Field(min_length=1, max_length=8, pattern=r"^[A-Za-z0-9]+$")


# ---------------------------------------------------------------------------
# ML: one transformer block
# ---------------------------------------------------------------------------


class TransformerParams(BaseModel):
    """The learner's sentence, as 2-4 tokens."""

    tokens: List[str] = Field(default=["the", "cat", "sat"], min_length=2, max_length=4)

    @field_validator("tokens")
    @classmethod
    def _words(cls, v: List[str]) -> List[str]:
        if any(not (1 <= len(w) <= 8 and w.isalnum()) for w in v):
            raise ValueError("tokens are short words")
        return v


TRANSFORMER = Template(
    id="transformer-block",
    about="How one transformer block (as in GPT or BERT) processes a sentence: tokens as vectors, "
    "self-attention weights, residual add & norm, the feed-forward layer. Also for 'how do LLMs work' "
    "and 'what is self-attention' at the level of one block.",
    params=TransformerParams,
    param_notes={"tokens": "2-4 short words from the learner's example sentence"},
    title=lambda p: f"One transformer block on {' '.join(repr(t) for t in p.tokens)}",
    summary=lambda p: (
        f"The tokens {', '.join(p.tokens)} flow through one block: each looks at every other through "
        "attention, keeps its original through a residual connection, then goes through a small "
        "feed-forward network. The vectors are toy 2-number embeddings so the arithmetic stays visible."
    ),
    code=[
        "def transformer_block(x):",
        "    q, k, v = x @ Wq, x @ Wk, x @ Wv",
        "    weights = softmax(q @ k.T / sqrt(d))",
        "    x = layer_norm(x + weights @ v)",
        "    x = layer_norm(x + feed_forward(x))",
        "    return x",
    ],
    body='''
import math
toks = P["tokens"]
n = len(toks)


def embed(word):
    # A toy 2-number embedding, made from the letters so each word differs.
    a = sum(ord(c) for c in word)
    return [round(((a * 37) % 17) / 8 - 1, 2), round(((a * 53) % 13) / 6 - 1, 2)]


X = [embed(w) for w in toks]
tokens = viz.array("tokens", toks, label="tokens (each becomes a vector)")
block = viz.diagram("block", label="one transformer block")
block.box("x", "Input vectors", note=f"{n} tokens x 2 numbers")
block.box("attn", "Self-attention", note="every token looks at every token")
block.box("add1", "Add & Norm", note="x + attention(x)")
block.box("ffn", "Feed-forward", note="the same small MLP per token")
block.box("add2", "Add & Norm", note="x + ffn(x)")
block.box("out", "Output vectors", note=f"{n} tokens x 2 numbers")
for a, b in [("x", "attn"), ("attn", "add1"), ("add1", "ffn"), ("ffn", "add2"), ("add2", "out")]:
    block.arrow(a, b)
block.arrow("x", "add1", "residual")
block.arrow("add1", "add2", "residual")
grid = viz.grid("attention", [[None] * n for _ in range(n)],
                label="attention: row = token looking, column = token looked at")

vecs = {toks[i] + (f" ({i})" if toks.count(toks[i]) > 1 else ""): X[i] for i in range(n)}
viz.step("Tokens become vectors", "Each token is looked up in an embedding table and becomes a list of numbers "
         "(here just 2, so the arithmetic is visible; real models use thousands).", line=1,
         hl=[(block, "x", "current")] + [(tokens, i, "current") for i in range(n)], vars=vecs)

scale = math.sqrt(2)
scores = [[round((X[i][0] * X[j][0] + X[i][1] * X[j][1]) / scale, 2) for j in range(n)] for i in range(n)]
for i in range(n):
    for j in range(n):
        grid[i][j] = scores[i][j]
viz.step("Score every pair", "Each token's query is compared with every token's key by a dot product "
         "(scaled by sqrt(2)). A high score means 'this token is relevant to me'. Here the query, key and "
         "value of a token are its vector itself, to keep it small.", line=3,
         hl=[(block, "attn", "current"), (block, ("x", "attn"), "current")])

weights = []
for i in range(n):
    exps = [math.exp(s) for s in scores[i]]
    total = sum(exps)
    weights.append([round(e / total, 2) for e in exps])
    for j in range(n):
        grid[i][j] = weights[i][j]
viz.step("Softmax each row", "Softmax turns each row of scores into weights between 0 and 1 that add up to 1: "
         "how much attention that token pays to each token.", line=3,
         hl=[(block, "attn", "current")] + [(grid, (i, j), "window") for i in range(n) for j in range(n)])

last = n - 1
mix = [round(sum(weights[last][j] * X[j][k] for j in range(n)), 2) for k in range(2)]
top = max(range(n), key=lambda j: weights[last][j])
parts = ", ".join(f"{weights[last][j]} of '{toks[j]}'" for j in range(n))
viz.step(f"'{toks[last]}' mixes in the others", f"Its new vector is a weighted mix of every token's value: {parts}. "
         f"That gives {mix}: '{toks[last]}' now carries context, most of all from '{toks[top]}'.", line=4,
         hl=[(grid, (last, j), "current") for j in range(n)]
         + [(grid, (last, top), "found"), (tokens, last, "current")],
         vars={"mixed": mix})

added = [round(X[last][k] + mix[k], 2) for k in range(2)]
viz.step("Add the input back, then normalise", f"The residual connection adds the original vector back: "
         f"{X[last]} + {mix} = {added}. Nothing the token knew is lost, and the gradient has a short path "
         "back in training. Layer norm then rescales the numbers to a steady range.", line=4,
         hl=[(block, "add1", "current"), (block, ("x", "add1"), "current")], vars={"x + attention": added})

viz.step("Feed-forward, per token", "Each token's vector now goes through the same small two-layer network on its "
         "own. Attention moved information between tokens; this step transforms each token's information.", line=5,
         hl=[(block, "ffn", "current"), (block, ("add1", "ffn"), "current")])

viz.step("Add & norm again: the block's output", f"Another residual add and layer norm. Out come {n} vectors, the same "
         "shape that went in, so blocks stack: a large model repeats this dozens of times, each block refining "
         "every token's vector with more context.", line=6,
         hl=[(block, "add2", "current"), (block, ("add1", "add2"), "current"), (block, "out", "found")])
''',
)


# ---------------------------------------------------------------------------
# Algorithms: backtracking
# ---------------------------------------------------------------------------


class SubsetParams(BaseModel):
    """The numbers to choose from and the sum to reach."""

    nums: List[int] = Field(default=[2, 3, 5, 6], min_length=3, max_length=4)
    target: int = Field(default=8, ge=1, le=60)

    @field_validator("nums")
    @classmethod
    def _small(cls, v: List[int]) -> List[int]:
        if len(set(v)) != len(v) or any(not 1 <= x <= 20 for x in v):
            raise ValueError("3-4 distinct numbers from 1 to 20")
        return v

    @model_validator(mode="after")
    def _reachable(self) -> "SubsetParams":
        sums = {0}
        for x in self.nums:
            sums |= {s + x for s in sums}
        if self.target not in sums or self.target in self.nums:
            raise ValueError("the target should be a sum of two or more of the numbers")
        return self


BACKTRACKING = Template(
    id="backtracking",
    concrete=True,
    about="How backtracking explores choices as a tree: choose, recurse, undo, and prune a branch that "
    "can't work. Shown on subset sum (pick numbers that add up to a target). For backtracking in general, "
    "combinations/subsets, or pruning.",
    params=SubsetParams,
    param_notes={"nums": "3-4 distinct numbers, 1-20", "target": "a sum two or more of them reach"},
    title=lambda p: f"Backtracking: subsets of {sorted(p.nums)} that sum to {p.target}",
    summary=lambda p: (
        f"Each node is a choice: add the next number or not. A branch whose sum passes {p.target} is cut "
        "(pruned) without exploring it, and after each branch the choice is undone so the next can be tried."
    ),
    code=[
        "def backtrack(start, path, total):",
        "    if total == target:",
        "        record(path); return",
        "    for i in range(start, len(nums)):",
        "        if total + nums[i] > target: break   # prune",
        "        path.append(nums[i])",
        "        backtrack(i + 1, path, total + nums[i])",
        "        path.pop()                           # undo the choice",
    ],
    body='''
nums = sorted(P["nums"])
target = P["target"]
tree = viz.tree("choices", label=f"choices: each node adds one number (target {target})")
path = []
found = []
count = [0]
tree.add("n0", "start", value=0)
viz.step("Start with nothing chosen", f"Numbers {nums} (sorted, so a too-big sum lets us stop early), target "
         f"{target}. Every path from the root is a set of choices.", line=1,
         hl=[(tree, "n0", "current")], vars={"path": [], "sum": 0})


def go(start, node, total):
    for i in range(start, len(nums)):
        x = nums[i]
        count[0] += 1
        nid = f"n{count[0]}"
        if total + x > target:
            tree.add(nid, f"+{x}", parent=node, value="cut")
            later = " - and every later number is bigger, so stop this loop" if i < len(nums) - 1 else ""
            viz.step(f"+{x} is too big: prune", f"{total} + {x} = {total + x} > {target}, so nothing below this "
                     f"can work{later}.", line=5, hl=[(tree, nid, "swap")], vars={"path": list(path), "sum": total})
            break
        path.append(x)
        tree.add(nid, f"+{x}", parent=node, value=total + x)
        if total + x == target:
            found.append(list(path))
            viz.step(f"{path} sums to {target}", f"{' + '.join(map(str, path))} = {target}: a solution. Record it.",
                     line=3, hl=[(tree, nid, "found")], vars={"path": list(path), "sum": total + x})
        else:
            viz.step(f"Choose {x}", f"Path {path}, sum {total + x}. Now try adding each later number.", line=6,
                     hl=[(tree, nid, "current")], vars={"path": list(path), "sum": total + x})
            go(i + 1, nid, total + x)
        path.pop()
        viz.step(f"Undo {x}", f"Back to {path or 'nothing'} (sum {total}) to try the next choice instead of {x}.",
                 line=8, hl=[(tree, nid, "visited"), (tree, node, "current")], vars={"path": list(path), "sum": total})


go(0, "n0", 0)
shown = " and ".join(str(f) for f in found)
viz.step("Every choice explored", f"Solutions: {shown}. The cut branches were never explored: pruning is what makes "
         "backtracking faster than trying every subset.", line=1,
         hl=[(tree, "n0", "visited")], vars={"solutions": len(found)})
''',
)


# ---------------------------------------------------------------------------
# Algorithms: recursion with memoization
# ---------------------------------------------------------------------------


class FibParams(BaseModel):
    """Which Fibonacci number to compute."""

    n: int = Field(default=5, ge=3, le=7)


FIB = Template(
    id="recursion-memo",
    concrete=True,
    about="How recursion unfolds as a tree of calls, and how memoization (caching results) cuts the repeated "
    "calls, on Fibonacci. For recursion, the call stack as a tree, memoization, or top-down dynamic programming.",
    params=FibParams,
    param_notes={"n": "which Fibonacci number, 3-7"},
    title=lambda p: f"Recursion with a memo: fib({p.n})",
    summary=lambda p: (
        f"fib({p.n}) calls fib(n-1) and fib(n-2). The tree shows every call; the memo remembers each result, "
        "so a value is computed once and every later call for it returns at once."
    ),
    code=[
        "def fib(n):",
        "    if n in memo: return memo[n]",
        "    if n < 2: return n",
        "    result = fib(n - 1) + fib(n - 2)",
        "    memo[n] = result",
        "    return result",
    ],
    body='''
N = P["n"]
memo = viz.hashmap("memo", {}, label="memo (n -> fib(n))")
calls = viz.tree("calls", label="calls (badge = result)")
count = [0]


def fib(k, parent):
    count[0] += 1
    nid = f"c{count[0]}"
    calls.add(nid, f"f({k})", parent=parent)
    if k in memo:
        calls.set_value(nid, memo[k])
        viz.step(f"f({k}) is already in the memo", f"f({k}) = {memo[k]} was computed before, so this call returns "
                 "at once: no new calls below it. This is what the memo saves.", line=2,
                 hl=[(calls, nid, "found"), (memo, k, "found")])
        return memo[k]
    if k < 2:
        calls.set_value(nid, k)
        viz.step(f"Base case f({k}) = {k}", f"f({k}) is {k} by definition: the recursion stops here.", line=3,
                 hl=[(calls, nid, "current")])
        return k
    viz.step(f"Call f({k})", f"f({k}) needs f({k - 1}) and f({k - 2}): it calls them, left first.", line=4,
             hl=[(calls, nid, "current")])
    r = fib(k - 1, nid) + fib(k - 2, nid)
    memo[k] = r
    calls.set_value(nid, r)
    viz.step(f"f({k}) = {r}", f"f({k - 1}) + f({k - 2}) = {r}. Store it in the memo before returning.", line=5,
             hl=[(calls, nid, "found"), (memo, k, "current")])
    return r


def plain(k):
    return 1 if k < 2 else 1 + plain(k - 1) + plain(k - 2)


answer = fib(N, None)
viz.step(f"fib({N}) = {answer}", f"{count[0]} calls with the memo. Without it, the same tree would have "
         f"{plain(N)} calls: about 1.6 times more for each step up in n, while the memo adds just two.",
         line=6, hl=[(calls, "c1", "found")],
         vars={"calls with memo": count[0], "calls without": plain(N)})
''',
)


# ---------------------------------------------------------------------------
# ML: gradient descent
# ---------------------------------------------------------------------------


class GradientParams(BaseModel):
    """Where descent starts, and how big its steps are."""

    start: float = Field(default=-1.0, ge=-2, le=8)
    lr: float = Field(default=0.25, gt=0, le=1.2)

    @model_validator(mode="after")
    def _not_at_minimum(self) -> "GradientParams":
        if abs(self.start - 3) < 1:
            raise ValueError("start away from the minimum at 3")
        return self


GRADIENT = Template(
    id="gradient-descent",
    concrete=True,
    about="How gradient descent walks downhill on a loss: the slope says which way, the learning rate how far; "
    "too large a rate overshoots. On f(x) = (x - 3)^2. For gradient descent, learning rates, or how training "
    "minimises a loss.",
    params=GradientParams,
    param_notes={"start": "starting x, -2 to 8", "lr": "learning rate, 0 to 1.2 (above 1 diverges)"},
    title=lambda p: f"Gradient descent on (x - 3)^2 from x = {p.start:g}, learning rate {p.lr:g}",
    summary=lambda p: (
        "Each step measures the slope at x and moves against it, by learning rate x slope. The loss curve "
        "shows where x is; the second chart shows the loss falling (or not) step by step."
    ),
    code=[
        "x = start",
        "for step in range(steps):",
        "    slope = 2 * (x - 3)        # derivative of (x - 3)^2",
        "    x = x - lr * slope",
        "return x",
    ],
    body='''
x = float(P["start"])
lr = float(P["lr"])
grid = [i / 2 for i in range(-4, 17)]  # -2 to 8 in steps of 0.5
curve = viz.chart("curve", x=[f"{g:g}" for g in grid], label="loss f(x) = (x - 3)^2")
curve.line("f(x)", [(g - 3) ** 2 for g in grid])
steps = 6
wild = 0
history = viz.chart("history", x=list(range(steps + 1)), label="loss after each step")


def at(v):
    i = round((v + 2) * 2)
    return i if 0 <= i < len(grid) else None


def where(v, role, tag):
    i = at(v)
    return [(curve, ("f(x)", i), role, tag)] if i is not None else []


loss = (x - 3) ** 2
history.point("loss", round(loss, 3))
viz.step("Start somewhere", f"x = {x:g}, loss = {loss:g}. The minimum is at x = 3, but the algorithm doesn't know "
         "that: it can only measure the slope where it stands.", line=1, hl=where(x, "current", f"x = {x:g}"),
         pointers={"x": (curve, at(x))}, vars={"x": round(x, 3), "loss": round(loss, 3), "lr": lr})
for k in range(1, steps + 1):
    slope = 2 * (x - 3)
    old = x
    x = x - lr * slope
    direction = "right" if x > old else "left"
    loss = (x - 3) ** 2
    history.point("loss", round(loss, 3))
    if abs(x - 3) > 5:
        # Off the plotted curve: show the jumps growing a few times, then stop.
        wild += 1
        viz.step(f"Step {k}: overshoot, growing",
                 f"The slope was {slope:.3g}; moving {lr:g} x {slope:.3g} jumps past the minimum to x = {x:.3g}, "
                 "further from 3 than before. With a learning rate this large every jump is bigger than the last: "
                 "training diverges.", line=4, hl=[(history, ("loss", k), "swap", f"{loss:.3g}")],
                 vars={"x": round(x, 3), "slope": round(slope, 3), "loss": round(loss, 3)})
        if wild == 3:
            break
        continue
    # Crossing the minimum: x was on one side of 3 and is now on the other.
    note = " It jumped past 3: the rate is large enough to overshoot." if (old - 3) * (x - 3) < 0 else ""
    viz.step(f"Step {k}: slope {slope:.3g}, move {direction}", f"The slope at the old x was {slope:.3g}, so x moves "
             f"against it by {lr:g} x {slope:.3g}, to x = {x:.3g}. Loss {loss:.3g}.{note}", line=4,
             hl=where(x, "current", f"x = {x:.3g}") + [(history, ("loss", k), "current")],
             pointers={"x": (curve, at(x))}, vars={"x": round(x, 3), "slope": round(slope, 3), "loss": round(loss, 3)})
else:
    if wild:
        end = ("Diverging", "Every jump overshoots further than the last, so the loss grows instead of "
               "falling. The cure is a smaller learning rate.", "swap")
    elif abs(x - 3) < 0.5:
        end = ("Close to the minimum", "Near the bottom the slope is small, so the steps shrink by themselves: "
               "gradient descent slows as it arrives.", "found")
    elif abs(1 - 2 * lr) >= 0.99:
        end = ("Bouncing, not settling", "Each step jumps to the other side, just as far from 3: with this learning "
               "rate the loss never falls. A smaller rate would settle.", "swap")
    elif lr > 0.5:
        end = ("Zig-zagging in", "Each step overshoots to the other side of 3, but by less each time, so it closes "
               "in slowly. A rate near 0.5 would land almost straight on the minimum here.", "current")
    else:
        end = ("Still on the way", "The learning rate is small, so each step is short: it is heading to 3 but needs "
               "many more steps. A larger rate would get there sooner (too large overshoots).", "current")
    viz.step(end[0], f"After {steps} steps x = {x:.3g}, loss {loss:.3g}. {end[1]}", line=5,
             hl=where(x, end[2], f"x = {x:.3g}") + [(history, "loss", end[2])], pointers={"x": (curve, at(x))},
             vars={"x": round(x, 3), "loss": round(loss, 3)})
''',
)


# ---------------------------------------------------------------------------
# Systems: TCP handshake
# ---------------------------------------------------------------------------


class HandshakeParams(BaseModel):
    """Each side's starting sequence number."""

    client_seq: int = Field(default=100, ge=0, le=99999)
    server_seq: int = Field(default=300, ge=0, le=99999)


TCP = Template(
    id="tcp-handshake",
    about="How TCP opens a connection with the three-way handshake (SYN, SYN-ACK, ACK) and why the sequence "
    "numbers are exchanged. For TCP connections, the handshake, or SYN/ACK.",
    params=HandshakeParams,
    param_notes={"client_seq": "the client's starting sequence number", "server_seq": "the server's"},
    title=lambda p: "The TCP three-way handshake",
    summary=lambda p: (
        f"The client starts at sequence number {p.client_seq}, the server at {p.server_seq}. Three messages "
        "let each side learn the other's number and confirm it, so bytes can be ordered and resent reliably."
    ),
    code=[
        "server: listen()",
        "client -> server: SYN(seq = x)",
        "server -> client: SYN-ACK(seq = y, ack = x + 1)",
        "client -> server: ACK(ack = y + 1)",
        "both: ESTABLISHED, data flows",
    ],
    body='''
x = P["client_seq"]
y = P["server_seq"]
tcp = viz.sequence("tcp", label="client and server (state under each name)")
tcp.actor("client", "Client", "CLOSED")
tcp.actor("server", "Server", "LISTEN")
viz.step("The server listens", "The server is waiting for connections on a port; the client has none yet.", line=1,
         hl=[(tcp, "server", "current")])
m = tcp.send("client", "server", f"SYN  seq={x}")
tcp.set_state("client", "SYN_SENT")
viz.step("SYN: 'let's talk, I start at " + str(x) + "'", f"The client picks a starting sequence number, {x}, and "
         "sends a SYN (synchronise) message carrying it.", line=2, hl=[(tcp, m, "current")], vars={"client seq": x})
m = tcp.send("server", "client", f"SYN-ACK  seq={y}, ack={x + 1}")
tcp.set_state("server", "SYN_RCVD")
viz.step("SYN-ACK: 'got it, I start at " + str(y) + "'", f"The server acknowledges with ack = {x} + 1 = {x + 1} "
         f"(the next byte it expects) and sends its own starting number, {y}.", line=3,
         hl=[(tcp, m, "current")], vars={"client seq": x, "server seq": y})
m = tcp.send("client", "server", f"ACK  ack={y + 1}")
tcp.set_state("client", "ESTABLISHED")
viz.step("ACK: 'got yours too'", f"The client acknowledges the server's number: ack = {y} + 1 = {y + 1}. The client "
         "now knows both numbers.", line=4, hl=[(tcp, m, "current"), (tcp, "client", "found")])
tcp.set_state("server", "ESTABLISHED")
m = tcp.send("client", "server", f"data  seq={x + 1}")
viz.step("Connection established", f"The server knows both numbers too. Data starts at seq {x + 1}; every byte is "
         "numbered, so the receiver can put segments in order and ask for missing ones.", line=5,
         hl=[(tcp, m, "found"), (tcp, "client", "found"), (tcp, "server", "found")])
''',
)


# ---------------------------------------------------------------------------
# Systems: the CAP theorem
# ---------------------------------------------------------------------------


class NoParams(BaseModel):
    """Nothing to choose: the example is fixed."""

    pass


CAP = Template(
    id="cap-theorem",
    about="Why the CAP theorem forces a choice: when a network partition separates two replicas, a read must "
    "either be refused (consistency) or answered with possibly stale data (availability). For CAP, CP vs AP "
    "systems, or partitions in distributed databases.",
    params=NoParams,
    title=lambda p: "The CAP theorem: a partition forces a choice",
    summary=lambda p: (
        "Two replicas keep copies of x. While they can talk, a write reaches both. When a partition cuts them "
        "apart, a read from the replica that missed the write must either fail (CP) or return old data (AP)."
    ),
    code=[
        "write(x = 2) -> node 1",
        "node 1 -> node 2: replicate      # fails during a partition",
        "read(x) from node 2",
        "CP: return error                 # stay consistent",
        "AP: return the old value         # stay available",
    ],
    body='''
d = viz.diagram("cluster", label="two replicas of a database")
d.box("A", "Client A", note="writes")
d.box("n1", "Node 1", note="x = 1")
d.box("n2", "Node 2", note="x = 1")
d.box("B", "Client B", note="reads")
d.arrow("n1", "n2", "replicate")
# Laid out left to right as the data flows: A -> node 1 -> node 2 -> B.
viz.step("Two replicas, one value", "Node 1 and node 2 each hold a copy of x = 1 and copy every write to each other.",
         line=1, hl=[(d, "n1", "current"), (d, "n2", "current")])
d.arrow("A", "n1", "write x = 2")
d.set_note("n1", "x = 2")
d.set_note("n2", "x = 2")
viz.step("A write reaches both", "Client A writes x = 2 to node 1, which copies it to node 2. Both agree: the system "
         "is consistent and available.", line=2,
         hl=[(d, ("A", "n1"), "current"), (d, ("n1", "n2"), "found"), (d, "n2", "found")])
d.remove_arrow("n1", "n2")
d.remove_arrow("A", "n1")
d.arrow("n1", "n2", "link cut")
d.set_note("n1", "x = 2 (cut off)")
d.set_note("n2", "x = 2 (cut off)")
viz.step("A partition", "The network link between the nodes fails. Both are still running, but they can no longer "
         "copy writes to each other. In a real network this happens; it is not optional.", line=2,
         hl=[(d, ("n1", "n2"), "swap"), (d, "n1", "swap"), (d, "n2", "swap")])
d.arrow("A", "n1", "write x = 3")
d.set_note("n1", "x = 3")
viz.step("A write that can't be copied", "Client A writes x = 3 to node 1. Node 1 accepts it but cannot tell node 2, "
         "which still holds x = 2.", line=1,
         hl=[(d, ("A", "n1"), "current"), (d, "n1", "current"), (d, ("n1", "n2"), "swap")])
d.arrow("n2", "B", "read x?")
viz.step("Client B reads from node 2", "Client B asks node 2 for x. Node 2 has x = 2 and can't know whether that is "
         "still the latest value. It has two options, and no third.", line=3,
         hl=[(d, ("n2", "B"), "current"), (d, "n2", "compare"), (d, ("n1", "n2"), "swap")])
d.set_note("n2", "refuses: error")
viz.step("Choice 1 - consistency (CP)", "Node 2 refuses to answer until the partition heals. Nobody ever reads a "
         "stale value, but client B gets an error: the system is not available. (e.g. HBase, etcd)", line=4,
         hl=[(d, "n2", "swap"), (d, ("n1", "n2"), "swap")])
d.set_note("n2", "answers x = 2 (stale)")
viz.step("Choice 2 - availability (AP)", "Node 2 answers with x = 2. Client B gets a reply, but an old one: the "
         "system is not consistent until the nodes sync again. (e.g. Cassandra, DynamoDB)", line=5,
         hl=[(d, "n2", "compare"), (d, ("n1", "n2"), "swap")])
viz.step("The takeaway", "During a partition a system must give up consistency or availability for that read. "
         "Without a partition it can have both; CAP is about what happens when the network fails.", line=3,
         hl=[(d, "n1", "visited"), (d, "n2", "visited"), (d, ("n1", "n2"), "swap")])
''',
)


# ---------------------------------------------------------------------------
# Systems: an LRU cache
# ---------------------------------------------------------------------------


class LruParams(BaseModel):
    """The cache's size and the keys requested, in order."""

    capacity: int = Field(default=3, ge=2, le=4)
    accesses: List[str] = Field(default=["A", "B", "C", "A", "D", "B"], min_length=4, max_length=9)

    @field_validator("accesses")
    @classmethod
    def _keys(cls, v: List[str]) -> List[str]:
        if any(not (1 <= len(k) <= 3 and k.isalnum()) for k in v):
            raise ValueError("keys are 1-3 letters or digits")
        return v

    @model_validator(mode="after")
    def _evicts(self) -> "LruParams":
        if len(set(self.accesses)) <= self.capacity:
            raise ValueError("use more distinct keys than the capacity, so something is evicted")
        return self


LRU = Template(
    id="lru-cache",
    concrete=True,
    about="How an LRU (least recently used) cache decides what to evict: a hash map finds a key at once, a "
    "list keeps keys in order of use; hits move a key to the most-recent end, a miss when full evicts the least "
    "recent. For caching, eviction policies, LRU, or 'design an LRU cache' (get/put).",
    params=LruParams,
    param_notes={"capacity": "2-4 slots", "accesses": "4-9 keys requested in order"},
    title=lambda p: f"An LRU cache with {p.capacity} slots",
    summary=lambda p: (
        f"Requests {', '.join(p.accesses)} arrive in order. A hash map answers 'is it cached?' in one step; a "
        "list keeps keys from least to most recently used. A hit moves the key to the recent end; a miss when "
        "full evicts the oldest. Real implementations use a doubly linked list, so each move is O(1)."
    ),
    code=[
        "def get(key):",
        "    if key in cache:",
        "        cache.move_to_end(key)       # now the most recent",
        "        return HIT",
        "    if len(cache) == capacity:",
        "        cache.popitem(last=False)    # evict the least recent",
        "    cache[key] = load(key)           # a miss: fetch it",
    ],
    body='''
cap = P["capacity"]
order = viz.array("cache", [], label=f"usage order, least recent -> most recent ({cap} slots)")
index = viz.hashmap("map", {}, label="hash map: key -> its entry in the list")
requests = viz.array("requests", P["accesses"], label="requests, in order")
hits = 0
misses = 0
viz.step("An empty cache", f"{cap} slots. The left end will always hold the least recently used key.", line=1,
         vars={"hits": 0, "misses": 0})
for i, key in enumerate(P["accesses"]):
    if key in order:
        hits += 1
        where = order.index(key)
        viz.step(f"{key}: hit", f"The hash map finds {key} at once: it is cached, so it is served without "
                 "loading.", line=2, hl=[(index, key, "found"), (order, where, "found"), (requests, i, "current")],
                 vars={"hits": hits, "misses": misses})
        order.remove(key)
        order.append(key)
        viz.step(f"{key} becomes most recent", f"{key} moves to the right end: it was just used, so it will be "
                 "evicted last.", line=3, hl=[(order, len(order) - 1, "current"), (requests, i, "visited")],
                 vars={"hits": hits, "misses": misses})
        continue
    misses += 1
    if len(order) == cap:
        old = order[0]
        viz.step(f"{key}: miss, and the cache is full", f"{key} isn't in the hash map and all {cap} slots are "
                 f"used. {old}, at the front of the list, is the least recently used, so it is evicted.", line=5,
                 hl=[(order, 0, "swap"), (index, old, "swap"), (requests, i, "current")],
                 vars={"hits": hits, "misses": misses})
        order.pop(0)
        del index[old]
    order.append(key)
    index[key] = f"entry {key}"
    viz.step(f"{key}: load it", f"{key} is fetched from the slow store, added at the most-recent end of the list, "
             "and recorded in the hash map.", line=7,
             hl=[(order, len(order) - 1, "current"), (index, key, "current"), (requests, i, "visited")],
             vars={"hits": hits, "misses": misses})
hit_s = "hit" if hits == 1 else "hits"
miss_es = "miss" if misses == 1 else "misses"
viz.step("Done", f"{hits} {hit_s} and {misses} {miss_es} out of {len(P['accesses'])} requests. "
         "Keys used again soon stay "
         "cached; LRU bets that the recent past predicts the near future.", line=1,
         vars={"hits": hits, "misses": misses, "hit rate": f"{round(100 * hits / len(P['accesses']))}%"})
''',
)


# ---------------------------------------------------------------------------
# Algorithms: hashing with chaining
# ---------------------------------------------------------------------------


class HashParams(BaseModel):
    """The keys to store and how many buckets."""

    keys: List[str] = Field(default=["cat", "dog", "owl", "bee", "ant"], min_length=3, max_length=6)
    buckets: int = Field(default=4, ge=3, le=7)

    @field_validator("keys")
    @classmethod
    def _words(cls, v: List[str]) -> List[str]:
        if len(set(v)) != len(v) or any(not (1 <= len(k) <= 8 and k.isalnum()) for k in v):
            raise ValueError("distinct short words")
        return v


HASHING = Template(
    id="hash-table",
    concrete=True,
    about="How a hash table stores keys: a hash function picks a bucket, and keys that collide in a bucket "
    "share it as a chain; a lookup only searches one bucket. For hash maps, hashing, collisions, or "
    "separate chaining.",
    params=HashParams,
    param_notes={"keys": "3-6 distinct short words", "buckets": "3-7"},
    title=lambda p: f"A hash table with {p.buckets} buckets",
    summary=lambda p: (
        f"Keys {', '.join(p.keys)} go into {p.buckets} buckets. The hash here is a toy one (the sum of the "
        "letter codes, mod the bucket count) so you can check it; collisions share a bucket as a chain."
    ),
    code=[
        "def put(key):",
        "    b = hash(key) % len(buckets)",
        "    buckets[b].append(key)     # a collision just extends the chain",
        "def get(key):",
        "    b = hash(key) % len(buckets)",
        "    return key in buckets[b]    # search one short chain",
    ],
    body='''
m = P["buckets"]
table = {str(b): "-" for b in range(m)}
buckets = viz.hashmap("buckets", table, label="bucket -> chain of keys")
chains = {str(b): [] for b in range(m)}


def h(word):
    return sum(ord(c) for c in word)


viz.step("Empty buckets", f"{m} buckets, each holding a chain (a list) of keys. hash(key) here = the sum of its "
         "letter codes, a toy hash you can check by hand.", line=1, vars={"buckets": m})
for key in P["keys"]:
    b = str(h(key) % m)
    clash = len(chains[b]) > 0
    chains[b].append(key)
    table[b] = " -> ".join(chains[b])
    if clash:
        viz.step(f"{key} collides in bucket {b}", f"hash('{key}') = {h(key)}, and {h(key)} mod {m} = {b}, which "
                 f"already holds {', '.join(chains[b][:-1])}. A collision is fine: {key} joins the chain.", line=3,
                 hl=[(buckets, b, "compare")], vars={"hash": h(key), "bucket": int(b)})
    else:
        viz.step(f"{key} goes to bucket {b}", f"hash('{key}') = {h(key)}, and {h(key)} mod {m} = {b}.", line=2,
                 hl=[(buckets, b, "current")], vars={"hash": h(key), "bucket": int(b)})
probe = max(P["keys"], key=lambda k: len(chains[str(h(k) % m)]))
b = str(h(probe) % m)
viz.step(f"Look up {probe}", f"Hash it again: bucket {b}. Only that bucket's chain ({table[b]}) is searched, not "
         "the whole table, which is why a lookup is fast while chains stay short.", line=5,
         hl=[(buckets, b, "found")], vars={"hash": h(probe), "bucket": int(b)})
longest = max(len(c) for c in chains.values())
viz.step("Why the load factor matters", f"{len(P['keys'])} keys in {m} buckets: load factor "
         f"{round(len(P['keys']) / m, 2)}, longest chain {longest}. Real hash tables grow (more buckets, re-hash every "
         "key) when the load factor passes about 0.75, so chains stay short.", line=6,
         vars={"load factor": round(len(P['keys']) / m, 2)})
''',
)


ALL = [TRANSFORMER, BACKTRACKING, FIB, GRADIENT, TCP, CAP, LRU, HASHING]
