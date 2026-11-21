import math


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def add(a, b):
    return [[x + y for x, y in zip(r, s)] for r, s in zip(a, b)]


def softmax(xs):
    m = max(xs)
    exps = [0.0 if x == -math.inf else math.exp(x - m) for x in xs]
    total = sum(exps)
    return [e / total for e in exps]


def layer_norm(a, eps=1e-6):
    out = []
    for row in a:
        mean = sum(row) / len(row)
        var = sum((v - mean) ** 2 for v in row) / len(row)
        out.append([(v - mean) / math.sqrt(var + eps) for v in row])
    return out


def positional_encoding(n, d):
    """PE(pos, 2i) = sin(pos / 10000^(2i/d)), PE(pos, 2i+1) = cos(...)."""
    return [[(math.sin if j % 2 == 0 else math.cos)(pos / 10000 ** (2 * (j // 2) / d))
             for j in range(d)] for pos in range(n)]


def attention(x, wq, wk, wv, causal=False):
    """One head: softmax(Q K^T / sqrt(d_k) [+ mask]) V."""
    q, k, v = matmul(x, wq), matmul(x, wk), matmul(x, wv)
    d_k = len(k[0])
    rows = []
    for i, qi in enumerate(q):
        scores = [sum(a * b for a, b in zip(qi, kj)) / math.sqrt(d_k) for kj in k]
        if causal:
            scores = [s if j <= i else -math.inf for j, s in enumerate(scores)]
        rows.append(softmax(scores))
    return matmul(rows, v), rows


def encoder_layer(x, w, causal=False):
    """x: one row per token. w: dict of weights. Returns the layer's output."""
    heads = [attention(x, wq, wk, wv, causal)[0] for wq, wk, wv in zip(w["wq"], w["wk"], w["wv"])]
    concat = [sum((h[i] for h in heads), []) for i in range(len(x))]
    a = layer_norm(add(x, matmul(concat, w["wo"])))          # Add & Norm
    hidden = [[max(0.0, v + b) for v, b in zip(r, w["b1"])] for r in matmul(a, w["w1"])]  # ReLU
    ffn = [[v + b for v, b in zip(r, w["b2"])] for r in matmul(hidden, w["w2"])]
    return layer_norm(add(a, ffn))                            # Add & Norm


def embed(tokens, table, d):
    """Look up each token, scale by sqrt(d), add positional encoding."""
    pe = positional_encoding(len(tokens), d)
    return [[v * math.sqrt(d) + p for v, p in zip(table[t], pe_row)] for t, pe_row in zip(tokens, pe)]


if __name__ == "__main__":
    import random

    rng = random.Random(0)
    d, h, d_ff = 8, 2, 32
    rand = lambda r, c, s: [[rng.gauss(0, s) for _ in range(c)] for _ in range(r)]
    w = {
        "wq": [rand(d, d // h, d ** -0.5) for _ in range(h)],
        "wk": [rand(d, d // h, d ** -0.5) for _ in range(h)],
        "wv": [rand(d, d // h, d ** -0.5) for _ in range(h)],
        "wo": rand(d, d, d ** -0.5),
        "w1": rand(d, d_ff, d ** -0.5), "b1": [0.0] * d_ff,
        "w2": rand(d_ff, d, d_ff ** -0.5), "b2": [0.0] * d,
    }
    words = "the cat sat on the mat".split()
    table = {t: rand(1, d, d ** -0.5)[0] for t in set(words)}
    out = encoder_layer(embed(words, table, d), w)
    print(len(out), "x", len(out[0]))  # 6 x 8: the same shape as the input
