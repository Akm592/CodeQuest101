import math
from collections import deque


def dist(p, q):
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(p, q)))


def dbscan(X, eps, min_pts):
    """DBSCAN. Returns a label per point: 0, 1, ... for clusters, -1 for noise.

    A point is core when at least min_pts points (itself included) lie within
    eps. Clusters grow outward from core points; a non-core point within eps
    of a core point joins as a border point.
    """
    n = len(X)
    near = [[j for j in range(n) if dist(X[i], X[j]) <= eps] for i in range(n)]
    labels = [None] * n  # None = not visited yet
    cluster = -1
    for i in range(n):
        if labels[i] is not None:
            continue
        if len(near[i]) < min_pts:
            labels[i] = -1  # noise for now; a cluster may claim it later
            continue
        cluster += 1
        labels[i] = cluster
        queue = deque(near[i])
        while queue:
            j = queue.popleft()
            if labels[j] == -1:
                labels[j] = cluster  # noise becomes a border point
            if labels[j] is not None:
                continue
            labels[j] = cluster
            if len(near[j]) >= min_pts:  # j is core: keep growing through it
                queue.extend(near[j])
    return labels


def k_distances(X, k):
    """Each point's distance to its k-th nearest point (itself first), sorted.
    Look for the elbow: a good eps sits just below where the curve shoots up."""
    return sorted(sorted(dist(p, q) for q in X)[k - 1] for p in X)


def agglomerative(X, linkage="single"):
    """Bottom-up clustering. Returns the merges as (a, b, height, size), where
    ids 0..n-1 are the points and merge i creates cluster n + i (SciPy's format).

    linkage: "single" (closest pair), "complete" (farthest pair),
    "average" (mean over all pairs) or "ward" (growth in squared error).
    """
    n = len(X)
    members = {i: [i] for i in range(n)}
    centre = {i: list(X[i]) for i in range(n)}

    def between(a, b):
        A, B = members[a], members[b]
        if linkage == "ward":
            na, nb = len(A), len(B)
            return math.sqrt(2 * na * nb / (na + nb)) * dist(centre[a], centre[b])
        ds = [dist(X[i], X[j]) for i in A for j in B]
        if linkage == "single":
            return min(ds)
        if linkage == "complete":
            return max(ds)
        return sum(ds) / len(ds)

    merges = []
    while len(members) > 1:
        ids = sorted(members)
        h, a, b = min((between(a, b), a, b) for x, a in enumerate(ids) for b in ids[x + 1:])
        new = n + len(merges)
        na, nb = len(members[a]), len(members[b])
        centre[new] = [(p * na + q * nb) / (na + nb) for p, q in zip(centre[a], centre[b])]
        members[new] = members.pop(a) + members.pop(b)
        merges.append((a, b, h, na + nb))
    return merges


def cut(merges, n, k):
    """Labels for k clusters: undo the last k - 1 merges."""
    parent = list(range(2 * n))

    def find(i):
        while parent[i] != i:
            i = parent[i]
        return i

    for m, (a, b, _, _) in enumerate(merges[: n - k]):
        parent[find(a)] = parent[find(b)] = n + m
    roots = {}
    return [roots.setdefault(find(i), len(roots)) for i in range(n)]


if __name__ == "__main__":
    X = [[1, 1], [1.5, 1], [1, 1.6], [4, 4], [4.5, 4], [7, 1]]
    print(dbscan(X, eps=0.8, min_pts=3))  # [0, 0, 0, -1, -1, -1]: D, E and F are noise

    merges = agglomerative(X, "single")
    print([round(h, 2) for _, _, h, _ in merges])  # [0.5, 0.5, 0.6, 3.84, 3.91]
    print(cut(merges, len(X), 3))  # [0, 0, 0, 1, 1, 2]
    print(round(agglomerative(X, "ward")[2][2], 4))  # 0.7506: C joining {A, B}

    # Two moons: DBSCAN follows the curves, which K-Means can't.
    moon = [[math.cos(t * math.pi / 20), math.sin(t * math.pi / 20)] for t in range(21)]
    X = moon + [[1 - x, 0.5 - y] for x, y in moon]
    labels = dbscan(X, eps=0.3, min_pts=3)
    print(labels[:21] == [0] * 21, labels[21:] == [1] * 21)  # True True
