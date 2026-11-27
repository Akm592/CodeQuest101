import math
from collections import Counter


def euclidean(a, b):
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


def manhattan(a, b):
    return sum(abs(x - y) for x, y in zip(a, b))


def knn_predict(X, y, query, k=5, dist=euclidean, weighted=False):
    """Label `query` by a vote of its k nearest training points.

    Ties go to the tied class whose member is nearest, so the answer is always defined.
    """
    ranked = sorted(range(len(X)), key=lambda i: (dist(X[i], query), i))[:k]
    votes = Counter()
    for i in ranked:
        votes[y[i]] += 1 / max(dist(X[i], query), 1e-9) if weighted else 1
    top = max(votes.values())
    tied = {c for c, v in votes.items() if abs(v - top) < 1e-12}
    return next(y[i] for i in ranked if y[i] in tied)


def standardize(X):
    """(value - mean) / std per column, so every feature counts on the same scale."""
    cols = list(zip(*X))
    means = [sum(c) / len(c) for c in cols]
    stds = [math.sqrt(sum((v - m) ** 2 for v in c) / len(c)) or 1 for c, m in zip(cols, means)]
    return [[(v - m) / s for v, m, s in zip(row, means, stds)] for row in X], means, stds


if __name__ == "__main__":
    X = [[3.5, 4.5], [6, 5], [4, 7], [2, 6], [7, 8]]
    y = ["teal", "amber", "amber", "teal", "amber"]
    print(knn_predict(X, y, [4, 5], k=3))                 # amber (2 votes to 1)
    print(knn_predict(X, y, [4, 5], k=3, weighted=True))  # teal  (the closest point outweighs two)

    # Age matters, income doesn't, but income's units are 1,000x bigger.
    people = [[25, 90_000], [62, 41_000], [30, 40_000], [58, 88_000], [66, 60_000], [22, 61_000]]
    bought = [0, 1, 0, 1, 1, 0]
    new = [60, 89_000]
    print(knn_predict(people, bought, new, k=3))  # 0: its "neighbours" just have similar incomes
    Z, means, stds = standardize(people)
    z_new = [(v - m) / s for v, m, s in zip(new, means, stds)]
    print(knn_predict(Z, bought, z_new, k=3))     # 1: now age counts too
