import math


def softmax(xs):
    top = max(xs)
    e = [math.exp(x - top) for x in xs]
    return [v / sum(e) for v in e]


def route(scores, k=2):
    """Pick the k best experts: a list of (expert, share), best first."""
    best = sorted(range(len(scores)), key=lambda i: (-scores[i], i))[:k]
    return list(zip(best, softmax([scores[i] for i in best])))


def moe_layer(x, router, experts, k=2):
    """Send one word's vector x through a mixture of experts.

    router has one row of weights per expert. Each expert is a function
    from a vector to a vector. Only the k chosen experts are ever called.
    """
    scores = [sum(w * v for w, v in zip(row, x)) for row in router]
    out = [0.0] * len(x)
    for expert, share in route(scores, k):
        for j, v in enumerate(experts[expert](x)):
            out[j] += share * v
    return out


def balance_loss(all_scores):
    """Switch Transformer's push to share the work, before its weight alpha.

    1.0 when the work is spread evenly; larger when a few experts get it all.
    """
    n, words = len(all_scores[0]), len(all_scores)
    probs = [softmax(s) for s in all_scores]
    sent = [0.0] * n   # share of the words each expert gets
    mean = [0.0] * n   # its average router probability
    for p in probs:
        sent[p.index(max(p))] += 1 / words
        for i in range(n):
            mean[i] += p[i] / words
    return n * sum(f * p for f, p in zip(sent, mean))


def send_to_experts(choices, n_experts, factor=1.0):
    """Give each word a place with its expert. Returns (places, skipped words)."""
    capacity = math.ceil(len(choices) / n_experts * factor)
    places, skipped = [[] for _ in range(n_experts)], []
    for word, expert in enumerate(choices):
        if len(places[expert]) < capacity:
            places[expert].append(word)
        else:
            skipped.append(word)   # carries on unchanged
    return places, skipped


bank = [1.8, -0.4, 0.3, 2.6, -0.9, 0.1, 0.7, -1.2]
print([(e + 1, round(s, 2)) for e, s in route(bank)])       # [(4, 0.69), (1, 0.31)]

experts = [lambda x, m=m: [m * v for v in x] for m in (1, 2, 3, 4)]
router = [[1, 0], [0, 1], [-1, 0], [0, -1]]
print([round(v, 3) for v in moe_layer([2, 1], router, experts)])     # [2.538, 1.269]

print(round(balance_loss([[5, 0], [0, 5]]), 3))   # 1.0, shared evenly
print(round(balance_loss([[5, 0], [5, 0]]), 3))   # 1.987, one expert gets it all

print(send_to_experts([0, 0, 0, 1], n_experts=2))   # ([[0, 1], [3]], [2])
