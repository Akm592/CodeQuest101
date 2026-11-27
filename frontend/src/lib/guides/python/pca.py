import math


def mean(X):
    return [sum(col) / len(X) for col in zip(*X)]


def covariance(X):
    """Sample covariance matrix (divides by n - 1, like np.cov)."""
    mu = mean(X)
    Z = [[v - m for v, m in zip(row, mu)] for row in X]
    d = len(mu)
    return [[sum(z[i] * z[j] for z in Z) / (len(X) - 1) for j in range(d)] for i in range(d)]


def mat_vec(M, v):
    return [sum(a * b for a, b in zip(row, v)) for row in M]


def power_iteration(C, iters=1000, tol=1e-12):
    """Largest eigenvalue and its unit eigenvector: keep multiplying by C."""
    v = [1 + 0.1 * i for i in range(len(C))]  # any start not at right angles to the answer
    for _ in range(iters):
        w = mat_vec(C, v)
        size = math.sqrt(sum(t * t for t in w)) or 1
        w = [t / size for t in w]
        done = max(abs(a - b) for a, b in zip(v, w)) < tol
        v = w
        if done:
            break
    big = max(range(len(v)), key=lambda i: abs(v[i]))
    if v[big] < 0:  # fix the sign so the answer is repeatable
        v = [-t for t in v]
    return sum(a * b for a, b in zip(v, mat_vec(C, v))), v


def pca(X, k, standardize=False):
    """Top-k principal components, found one at a time with deflation.

    Returns (mean, scale, components, variances, explained_ratio).
    """
    C = covariance(X)
    d = len(C)
    scale = [math.sqrt(C[i][i]) or 1 for i in range(d)] if standardize else [1.0] * d
    C = [[C[i][j] / (scale[i] * scale[j]) for j in range(d)] for i in range(d)]
    total = sum(C[i][i] for i in range(d))
    components, values = [], []
    for _ in range(k):
        lam, v = power_iteration(C)
        components.append(v)
        values.append(lam)
        # Deflate: remove this direction, so the next search finds the next one.
        C = [[C[i][j] - lam * v[i] * v[j] for j in range(d)] for i in range(d)]
    return mean(X), scale, components, values, [lam / total for lam in values]


def project(x, mu, scale, components):
    z = [(v - m) / s for v, m, s in zip(x, mu, scale)]
    return [sum(a * b for a, b in zip(z, pc)) for pc in components]


def reconstruct(scores, mu, scale, components):
    return [m + s * sum(c * pc[j] for c, pc in zip(scores, components)) for j, (m, s) in enumerate(zip(mu, scale))]


if __name__ == "__main__":
    X = [[2, 2], [3, 5], [5, 4], [6, 7]]
    mu, scale, pcs, var, ratio = pca(X, k=1)
    print([round(t, 4) for t in pcs[0]], round(var[0], 4), round(ratio[0], 3))  # [0.6464, 0.763] 6.8747 0.897
    z = project(X[0], mu, scale, pcs)
    print([round(t, 2) for t in reconstruct(z, mu, scale, pcs)])                # [1.93, 2.06]: (2, 2) from one number
