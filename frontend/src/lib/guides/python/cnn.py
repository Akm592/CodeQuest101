import math
import random


def out_size(n, k, stride=1, pad=0):
    """Output side length of a k x k convolution over an n x n input."""
    return (n + 2 * pad - k) // stride + 1


def conv2d(x, w, stride=1, pad=0, bias=0.0):
    """2-D convolution as deep-learning libraries compute it (cross-correlation:
    the kernel is not flipped). x and w are lists of rows."""
    n, k = len(x), len(w)
    m = out_size(n, k, stride, pad)
    at = lambda r, c: x[r][c] if 0 <= r < n and 0 <= c < len(x[0]) else 0.0
    return [[bias + sum(w[a][b] * at(i * stride + a - pad, j * stride + b - pad) for a in range(k) for b in range(k))
             for j in range(m)] for i in range(m)]


def relu(g):
    return [[max(0.0, v) for v in row] for row in g]


def max_pool(g, size=2):
    """Keep the largest value of each size x size block."""
    return [[max(g[i + a][j + b] for a in range(size) for b in range(size))
             for j in range(0, len(g[0]) - size + 1, size)] for i in range(0, len(g) - size + 1, size)]


def softmax(z):
    m = max(z)
    e = [math.exp(v - m) for v in z]
    return [v / sum(e) for v in e]


class TinyCNN:
    """conv (F kernels, 3x3, no padding) -> ReLU -> 2x2 max pool -> dense -> softmax."""

    def __init__(self, size, filters=6, classes=10, seed=0):
        rnd = random.Random(seed)
        self.size, self.F, self.classes = size, filters, classes
        self.pooled = (size - 2) // 2
        n = filters * self.pooled ** 2
        self.k = [[[rnd.gauss(0, math.sqrt(2 / 9)) for _ in range(3)] for _ in range(3)] for _ in range(filters)]
        self.kb = [0.0] * filters
        self.W = [[rnd.gauss(0, math.sqrt(1 / n)) for _ in range(n)] for _ in range(classes)]
        self.b = [0.0] * classes

    def forward(self, x):
        pre = [conv2d(x, k, bias=kb) for k, kb in zip(self.k, self.kb)]
        maps = [relu(p) for p in pre]
        feats = [v for m in maps for row in max_pool(m) for v in row]
        probs = softmax([sum(w * f for w, f in zip(row, feats)) + b for row, b in zip(self.W, self.b)])
        return pre, maps, feats, probs

    def gradients(self, x, label):
        """Cross-entropy loss and its gradient for every weight, by backpropagation."""
        pre, maps, feats, p = self.forward(x)
        dz = [pc - (1.0 if c == label else 0.0) for c, pc in enumerate(p)]
        dW = [[d * f for f in feats] for d in dz]
        dfeat = [sum(dz[c] * self.W[c][i] for c in range(self.classes)) for i in range(len(feats))]
        dk = [[[0.0] * 3 for _ in range(3)] for _ in range(self.F)]
        dkb = [0.0] * self.F
        P = self.pooled
        for f in range(self.F):
            for i in range(P):
                for j in range(P):
                    g = dfeat[f * P * P + i * P + j]
                    # Max pooling sends the gradient only to the winning cell; ReLU only if it was positive.
                    r, c = max(((2 * i + a, 2 * j + b) for a in range(2) for b in range(2)), key=lambda rc: maps[f][rc[0]][rc[1]])
                    if g == 0 or pre[f][r][c] <= 0:
                        continue
                    dkb[f] += g
                    for a in range(3):
                        for b in range(3):
                            dk[f][a][b] += g * x[r + a][c + b]  # every window used the same kernel: gradients add up
        return -math.log(max(p[label], 1e-12)), dk, dkb, dW, dz

    def train(self, data, epochs=10, lr=0.05, seed=0):
        """Plain stochastic gradient descent, one example at a time."""
        rnd = random.Random(seed)
        data = list(data)
        for _ in range(epochs):
            rnd.shuffle(data)
            for x, y in data:
                _, dk, dkb, dW, db = self.gradients(x, y)
                for f in range(self.F):
                    self.kb[f] -= lr * dkb[f]
                    for a in range(3):
                        for b in range(3):
                            self.k[f][a][b] -= lr * dk[f][a][b]
                for c in range(self.classes):
                    self.b[c] -= lr * db[c]
                    self.W[c] = [w - lr * g for w, g in zip(self.W[c], dW[c])]
        return self

    def predict(self, x):
        p = self.forward(x)[3]
        return p.index(max(p))


if __name__ == "__main__":
    sobel = [[1, 0, -1], [2, 0, -2], [1, 0, -1]]  # vertical edges
    x = [[0, 1, 1, 0], [0, 1, 1, 0], [0, 1, 1, 1], [0, 0, 1, 1]]
    fmap = conv2d(x, sobel)
    print(fmap)                              # [[-4.0, 3.0], [-4.0, 0.0]]
    print(max_pool(relu(fmap)))              # [[3.0]]
    print(out_size(16, 3), out_size(16, 3, 1, 1), out_size(16, 3, 2, 1))  # 14 16 8
    # A kernel's gradient is the input convolved with the output's gradient.
    print(conv2d([[1, 2, 0], [0, 1, 3], [2, 1, 1]], [[0.5, -1], [0, 2]]))  # [[0.5, 7.0], [1.0, -0.5]]

    # Learn to tell a vertical bar from a horizontal one, wherever it is.
    def bar(vertical, at):
        return [[1.0 if (c if vertical else r) == at else 0.0 for c in range(8)] for r in range(8)]
    data = [(bar(v, at), int(v)) for v in (True, False) for at in range(1, 7)]
    net = TinyCNN(8, filters=2, classes=2, seed=1).train(data, epochs=30, lr=0.1)
    print([net.predict(bar(v, 3)) for v in (True, False)])  # [1, 0]
