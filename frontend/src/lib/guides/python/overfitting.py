import math
import random


def features(x, degree):
    """1, t, t², … with t = 2x - 1, so high powers stay between -1 and 1."""
    t = 2 * x - 1
    return [t ** k for k in range(degree + 1)]


def solve(A, b):
    """Gaussian elimination with partial pivoting: returns x with A x = b."""
    n = len(b)
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(M[r][c]))
        M[c], M[p] = M[p], M[c]
        for r in range(n):
            if r != c:
                f = M[r][c] / M[c][c]
                M[r] = [a - f * m for a, m in zip(M[r], M[c])]
    return [M[i][n] / M[i][i] for i in range(n)]


def fit_ridge(xs, ys, degree, lam=0.0):
    """Minimise sum (f(x) - y)^2 + lam * sum_{k>=1} w_k^2:  (XᵀX + lam·I') w = Xᵀy."""
    X = [features(x, degree) for x in xs]
    d = degree + 1
    A = [[sum(r[i] * r[j] for r in X) + (lam if i == j and i > 0 else 0) for j in range(d)] for i in range(d)]
    b = [sum(r[i] * y for r, y in zip(X, ys)) for i in range(d)]
    return solve(A, b)


def predict(w, x):
    return sum(wk * fk for wk, fk in zip(w, features(x, len(w) - 1)))


def mse(w, xs, ys):
    return sum((predict(w, x) - y) ** 2 for x, y in zip(xs, ys)) / len(xs)


def k_fold_cv(xs, ys, degree, k=5, lam=0.0, seed=0):
    """Average validation error over k folds; every point is held out exactly once."""
    idx = list(range(len(xs)))
    random.Random(seed).shuffle(idx)
    folds = [idx[i::k] for i in range(k)]
    scores = []
    for held in folds:
        train = [i for i in idx if i not in held]
        w = fit_ridge([xs[i] for i in train], [ys[i] for i in train], degree, lam)
        scores.append(mse(w, [xs[i] for i in held], [ys[i] for i in held]))
    return sum(scores) / k


if __name__ == "__main__":
    rng = random.Random(1)
    xs = [(i + rng.random()) / 20 for i in range(20)]
    ys = [math.cos(1.5 * math.pi * x) + rng.gauss(0, 0.2) for x in xs]
    for degree in (1, 3, 12):
        print(degree, round(mse(fit_ridge(xs, ys, degree), xs, ys), 4), round(k_fold_cv(xs, ys, degree), 4))
    # Training error keeps falling with degree; cross-validated error is lowest at a low degree.
    print("best degree:", min(range(1, 13), key=lambda d: k_fold_cv(xs, ys, d)))  # 4
    print("degree 12, lam 0.01:", round(k_fold_cv(xs, ys, 12, lam=0.01), 4))
