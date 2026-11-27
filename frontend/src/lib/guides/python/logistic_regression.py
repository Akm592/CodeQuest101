import math


def sigmoid(z):
    """Squash any score into (0, 1). Written two ways so huge |z| can't overflow."""
    if z >= 0:
        return 1 / (1 + math.exp(-z))
    e = math.exp(z)
    return e / (1 + e)


def predict_proba(w, b, x):
    """Probability of class 1: sigmoid of the weighted sum."""
    return sigmoid(sum(wi * xi for wi, xi in zip(w, x)) + b)


def log_loss(w, b, X, y):
    """Mean of -[y log p + (1 - y) log(1 - p)], clipped so p = 0 or 1 stays finite."""
    eps = 1e-12
    total = 0.0
    for x, t in zip(X, y):
        p = min(max(predict_proba(w, b, x), eps), 1 - eps)
        total -= t * math.log(p) + (1 - t) * math.log(1 - p)
    return total / len(X)


def fit(X, y, lr=0.1, epochs=1000):
    """Batch gradient descent. The gradient is just mean((p - y) * x)."""
    w, b = [0.0] * len(X[0]), 0.0
    for _ in range(epochs):
        gw, gb = [0.0] * len(w), 0.0
        for x, t in zip(X, y):
            err = predict_proba(w, b, x) - t
            for j, xj in enumerate(x):
                gw[j] += err * xj / len(X)
            gb += err / len(X)
        w = [wj - lr * g for wj, g in zip(w, gw)]
        b -= lr * gb
    return w, b


if __name__ == "__main__":
    # Hours studied -> passed (1) or failed (0).
    hours = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5.5, 3.5, 4.5, 5, 6, 6.5, 7, 8, 9]
    passed = [0] * 8 + [1] * 8
    X = [[h] for h in hours]
    w, b = fit(X, passed, lr=0.5, epochs=5000)
    print(f"w = {w[0]:.2f}, b = {b:.2f}")                    # w = 1.24, b = -5.29
    print(f"50% at {-b / w[0]:.2f} hours")                     # 50% at 4.26 hours
    print(f"6 hours: {predict_proba(w, b, [6]):.0%} chance")   # 6 hours: 90% chance
    print(f"each extra hour multiplies the odds by {math.exp(w[0]):.2f}")  # 3.47
