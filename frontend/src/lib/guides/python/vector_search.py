import heapq
import math
import random


def dist2(a, b):
    return sum((x - y) ** 2 for x, y in zip(a, b))


def brute_force(X, q, k):
    """Exact k nearest: measure every vector."""
    return heapq.nsmallest(k, range(len(X)), key=lambda i: (dist2(X[i], q), i))


class HNSW:
    """Hierarchical Navigable Small World graph (simple neighbour selection)."""

    def __init__(self, M=8, ef_construction=64, seed=0):
        self.M, self.ef_c = M, ef_construction
        self.mL = 1 / math.log(M)
        self.rng = random.Random(seed)
        self.X, self.levels, self.layers, self.entry = [], [], [], None

    def _search_layer(self, q, entries, ef, layer):
        seen = set(entries)
        cand = [(dist2(q, self.X[e]), e) for e in entries]   # min-heap of candidates
        heapq.heapify(cand)
        best = [(-d, e) for d, e in cand]                     # max-heap of the ef best
        heapq.heapify(best)
        while cand:
            d, c = heapq.heappop(cand)
            if d > -best[0][0] and len(best) >= ef:
                break                                         # nothing closer left to expand
            for nb in self.layers[layer][c]:
                if nb in seen:
                    continue
                seen.add(nb)
                dn = dist2(q, self.X[nb])
                if len(best) < ef or dn < -best[0][0]:
                    heapq.heappush(cand, (dn, nb))
                    heapq.heappush(best, (-dn, nb))
                    if len(best) > ef:
                        heapq.heappop(best)
        return sorted((-d, e) for d, e in best)              # nearest first

    def add(self, x):
        i = len(self.X)
        self.X.append(x)
        level = int(-math.log(1 - self.rng.random()) * self.mL)   # layer l with probability M^-l
        self.levels.append(level)
        while len(self.layers) <= level:
            self.layers.append({})
        for l in range(level + 1):
            self.layers[l][i] = []
        if self.entry is None:
            self.entry = i
            return
        top = self.levels[self.entry]
        cur = [self.entry]
        for l in range(top, level, -1):                       # greedy down to this point's level
            cur = [self._search_layer(x, cur, 1, l)[0][1]]
        for l in range(min(level, top), -1, -1):
            W = self._search_layer(x, cur, self.ef_c, l)
            cap = 2 * self.M if l == 0 else self.M
            for _, nb in W[: self.M]:                         # link to the M nearest found
                self.layers[l][i].append(nb)
                self.layers[l][nb].append(i)
                if len(self.layers[l][nb]) > cap:             # prune the neighbour's list
                    self.layers[l][nb] = sorted(self.layers[l][nb], key=lambda j: dist2(self.X[nb], self.X[j]))[:cap]
            cur = [e for _, e in W]
        if level > top:
            self.entry = i

    def search(self, q, k, ef=50):
        cur = [self.entry]
        for l in range(self.levels[self.entry], 0, -1):
            cur = [self._search_layer(q, cur, 1, l)[0][1]]
        return [e for _, e in self._search_layer(q, cur, max(ef, k), 0)[:k]]


def kmeans(X, k, iters=15, seed=0):
    rng = random.Random(seed)
    C = [list(c) for c in rng.sample(X, k)]
    for _ in range(iters):
        groups = [[] for _ in range(k)]
        for x in X:
            groups[min(range(k), key=lambda j: dist2(x, C[j]))].append(x)
        C = [[sum(col) / len(g) for col in zip(*g)] if g else C[j] for j, g in enumerate(groups)]
    return C


class IVF:
    """Inverted file index: k-means cells, search only the nprobe nearest cells."""

    def __init__(self, X, nlist, seed=0):
        self.X = X
        self.centres = kmeans(X, nlist, seed=seed)
        self.lists = [[] for _ in range(nlist)]
        for i, x in enumerate(X):
            self.lists[min(range(nlist), key=lambda j: dist2(x, self.centres[j]))].append(i)

    def search(self, q, k, nprobe=1):
        cells = sorted(range(len(self.centres)), key=lambda j: dist2(q, self.centres[j]))[:nprobe]
        ids = [i for c in cells for i in self.lists[c]]
        return heapq.nsmallest(k, ids, key=lambda i: (dist2(self.X[i], q), i))


def recall(found, exact):
    return len(set(found) & set(exact)) / len(exact)


if __name__ == "__main__":
    rng = random.Random(1)
    X = [[rng.gauss(0, 1) for _ in range(16)] for _ in range(1000)]
    queries = [[rng.gauss(0, 1) for _ in range(16)] for _ in range(20)]
    index = HNSW(M=8, ef_construction=64)
    for x in X:
        index.add(x)
    ivf = IVF(X, nlist=30)
    for ef, nprobe in [(10, 1), (50, 3), (200, 10)]:
        h = sum(recall(index.search(q, 10, ef), brute_force(X, q, 10)) for q in queries) / len(queries)
        v = sum(recall(ivf.search(q, 10, nprobe), brute_force(X, q, 10)) for q in queries) / len(queries)
        print(f"HNSW ef={ef}: recall {h:.2f}   IVF nprobe={nprobe}: recall {v:.2f}")
