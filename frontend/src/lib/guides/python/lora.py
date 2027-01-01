import random


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


class LoRALayer:
    """A frozen matrix W plus a trainable low-rank change: W + (alpha / r) * B @ A."""

    def __init__(self, w, r, alpha, seed=0):
        rng = random.Random(seed)
        rows, cols = len(w), len(w[0])
        self.w = w                                                          # frozen
        self.a = [[rng.gauss(0, 0.02) for _ in range(cols)] for _ in range(r)]
        self.b = [[0.0] * r for _ in range(rows)]                           # zeros: no change yet
        self.scale = alpha / r

    def forward(self, x):
        """Two separate paths, added at the end. W is only read."""
        x = [[v] for v in x]
        base = matmul(self.w, x)
        change = matmul(self.b, matmul(self.a, x))                          # A first, so it stays cheap
        return [b[0] + self.scale * c[0] for b, c in zip(base, change)]

    def train_step(self, x, target, lr=0.1):
        """One step of gradient descent on half the squared error. Returns the error."""
        err = [o - t for o, t in zip(self.forward(x), target)]
        squeezed = [sum(a * v for a, v in zip(row, x)) for row in self.a]   # A x
        back = [sum(self.b[i][k] * err[i] for i in range(len(err))) for k in range(len(self.a))]   # B^T err
        for i, e in enumerate(err):
            for k, s in enumerate(squeezed):
                self.b[i][k] -= lr * self.scale * e * s
        for k, g in enumerate(back):
            for j, v in enumerate(x):
                self.a[k][j] -= lr * self.scale * g * v
        return sum(e * e for e in err) / 2

    def merged(self):
        """Fold the adapter into one plain matrix, for full speed when serving."""
        change = matmul(self.b, self.a)
        return [[w + self.scale * c for w, c in zip(wr, cr)] for wr, cr in zip(self.w, change)]


def trained_numbers(rows, cols, r):
    return r * (rows + cols)


layer = LoRALayer([[0.5, 0.2, 0.1], [-0.3, 0.8, 0.4], [0.6, -0.1, 0.9]], r=1, alpha=1)
x = [1, 2, -1]
print([round(v, 2) for v in layer.forward(x)])          # [0.8, 0.9, -0.5], the same as W alone

for _ in range(200):
    layer.train_step(x, target=[2.3, 0.15, -0.2])
print([round(v, 2) for v in layer.forward(x)])          # [2.3, 0.15, -0.2]
print(layer.w[0])                                       # [0.5, 0.2, 0.1], still untouched

print(trained_numbers(4096, 4096, r=8), "of", 4096 * 4096)   # 65536 of 16777216
