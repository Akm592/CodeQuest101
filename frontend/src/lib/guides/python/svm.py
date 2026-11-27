import math


def hinge_loss(w, b, X, y, lam):
    """lam/2 * |w|^2 + mean of max(0, 1 - y * f(x)). Labels are -1 and +1."""
    hinge = sum(max(0.0, 1 - yi * (sum(a * c for a, c in zip(w, x)) + b)) for x, yi in zip(X, y)) / len(X)
    return lam / 2 * sum(a * a for a in w) + hinge


def fit_linear_svm(X, y, lam=0.01, epochs=2000, lr0=0.1):
    """Soft-margin linear SVM by sub-gradient descent on the hinge loss.

    Only points with y * f(x) < 1 (inside the street or misclassified) push
    on w and b; the rest contribute nothing. Returns (w, b).
    """
    d = len(X[0])
    mean = [sum(col) / len(X) for col in zip(*X)]
    Z = [[v - m for v, m in zip(x, mean)] for x in X]  # centring keeps the steps well behaved
    w, b = [0.0] * d, 0.0
    for t in range(1, epochs + 1):
        lr = lr0 / math.sqrt(t)
        gw, gb = [lam * a for a in w], 0.0
        for z, yi in zip(Z, y):
            if yi * (sum(a * c for a, c in zip(w, z)) + b) < 1:
                gw = [g - yi * c / len(X) for g, c in zip(gw, z)]
                gb -= yi / len(X)
        w = [a - lr * g for a, g in zip(w, gw)]
        b -= lr * gb
    return w, b - sum(a * m for a, m in zip(w, mean))


def predict(w, b, x):
    return 1 if sum(a * c for a, c in zip(w, x)) + b >= 0 else -1


def margin_width(w):
    return 2 / math.sqrt(sum(a * a for a in w))


def linear_kernel(u, v):
    return sum(a * b for a, b in zip(u, v))


def poly_kernel(u, v, degree=2, c=1.0):
    return (linear_kernel(u, v) + c) ** degree


def rbf_kernel(u, v, gamma=0.5):
    return math.exp(-gamma * sum((a - b) ** 2 for a, b in zip(u, v)))


def fit_svm_smo(X, y, C=1.0, kernel=linear_kernel, tol=1e-4, max_passes=200):
    """Exact soft-margin SVM by sequential minimal optimisation (SMO).

    Solves the dual: repeatedly pick two alphas that break the optimality
    conditions and solve for that pair exactly. Works with any kernel.
    Returns (alpha, b); f(x) = sum(alpha_i * y_i * K(x_i, x)) + b.
    """
    n = len(X)
    K = [[kernel(a, c) for c in X] for a in X]
    alpha, b = [0.0] * n, 0.0
    f = [0.0] * n  # current f(x_i)
    passes = 0
    while passes < max_passes:
        changed = 0
        for i in range(n):
            Ei = f[i] - y[i]
            if not ((y[i] * Ei < -tol and alpha[i] < C) or (y[i] * Ei > tol and alpha[i] > 0)):
                continue
            # Second point: the one with the most different error (deterministic).
            for j in sorted(range(n), key=lambda j: -abs(f[j] - y[j] - Ei)):
                if j == i:
                    continue
                Ej = f[j] - y[j]
                ai, aj = alpha[i], alpha[j]
                if y[i] != y[j]:
                    L, H = max(0, aj - ai), min(C, C + aj - ai)
                else:
                    L, H = max(0, ai + aj - C), min(C, ai + aj)
                eta = K[i][i] + K[j][j] - 2 * K[i][j]
                if H - L < 1e-12 or eta <= 1e-12:
                    continue
                aj_new = min(H, max(L, aj + y[j] * (Ei - Ej) / eta))
                if abs(aj_new - aj) < 1e-10:
                    continue
                ai_new = ai + y[i] * y[j] * (aj - aj_new)
                di, dj = y[i] * (ai_new - ai), y[j] * (aj_new - aj)
                b1 = b - Ei - di * K[i][i] - dj * K[i][j]
                b2 = b - Ej - di * K[i][j] - dj * K[j][j]
                b_new = b1 if 0 < ai_new < C else b2 if 0 < aj_new < C else (b1 + b2) / 2
                for k in range(n):
                    f[k] += di * K[i][k] + dj * K[j][k] + (b_new - b)
                alpha[i], alpha[j], b = ai_new, aj_new, b_new
                changed += 1
                break
        passes = passes + 1 if changed == 0 else 0
        if passes >= 2:
            break
    return alpha, b


def smo_decision(alpha, b, X, y, x, kernel=linear_kernel):
    return sum(a * yi * kernel(xi, x) for a, yi, xi in zip(alpha, y, X) if a > 0) + b


if __name__ == "__main__":
    X = [[1, 2], [2, 1], [3, 4], [4, 3]]
    y = [-1, -1, 1, 1]
    w, b = fit_linear_svm(X, y, lam=0.001, epochs=20000)
    print([round(v, 2) for v in w], round(b, 2), round(margin_width(w), 2))  # about [0.5, 0.5] -2.5 2.83
    print(predict(w, b, [2, 4]))                                                # 1 (amber), inside the street
    print(poly_kernel([1, 2], [2, 1]), round(rbf_kernel([1, 2], [2, 1]), 4))   # 25.0 0.3679

    alpha, b = fit_svm_smo(X, y, C=1e4)  # the exact answer: w = sum(alpha * y * x)
    print([round(a, 4) for a in alpha], round(b, 4))                            # [0.25, 0.0, 0.25, 0.0] -2.5

    # A disc inside a ring: no line works, the RBF kernel does.
    ring = [[math.cos(k) * r, math.sin(k) * r] for r in (0.5, 2.5) for k in range(8)]
    labels = [1] * 8 + [-1] * 8
    alpha, b = fit_svm_smo(ring, labels, C=10, kernel=rbf_kernel)
    print([1 if smo_decision(alpha, b, ring, labels, p, rbf_kernel) >= 0 else -1 for p in [[0, 0], [0, 3]]])  # [1, -1]
