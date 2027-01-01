import math


def softmax(xs):
    top = max(xs)
    e = [math.exp(x - top) for x in xs]
    return [v / sum(e) for v in e]


def project(x, w):
    """One word's vector times a matrix."""
    return [sum(v * row[j] for v, row in zip(x, w)) for j in range(len(w[0]))]


def attend(query, keys, values):
    """Mix the values, by how well each key matches the query."""
    scores = [sum(q * k for q, k in zip(query, key)) / math.sqrt(len(query)) for key in keys]
    share = softmax(scores)
    return [sum(s * v[j] for s, v in zip(share, values)) for j in range(len(values[0]))]


class CachedAttention:
    """One attention layer that remembers the keys and values it has made."""

    def __init__(self, wq, wk, wv):
        self.wq, self.wk, self.wv = wq, wk, wv
        self.keys, self.values = [], []

    def step(self, new_words):
        """Take the words not seen yet: the whole prompt first, then one at a time."""
        out = []
        for x in new_words:
            self.keys.append(project(x, self.wk))
            self.values.append(project(x, self.wv))
            out.append(attend(project(x, self.wq), self.keys, self.values))
        return out[-1]      # only the newest word's result is needed next


def without_cache(words, wq, wk, wv):
    """The newest word's result, making every key and value from scratch."""
    keys = [project(x, wk) for x in words]
    values = [project(x, wv) for x in words]
    return attend(project(words[-1], wq), keys, values)


def cache_bytes(tokens, layers, kv_heads, head_dim, bytes_each=2):
    """2 is for one key and one value."""
    return 2 * layers * kv_heads * head_dim * bytes_each * tokens


words = [[1, 0], [0, 1], [1, 1], [2, -1]]
wq, wk, wv = [[1, 0], [0, 1]], [[0, 1], [1, 0]], [[1, 2], [3, 4]]

layer = CachedAttention(wq, wk, wv)
layer.step(words[:3])                           # read the prompt
fast = layer.step(words[3:])                    # then only the new word
slow = without_cache(words, wq, wk, wv)
print([round(v, 3) for v in fast], fast == slow)            # [3.12, 4.423] True

# Llama 3.1 8B, 8,192 words kept
print(round(cache_bytes(8192, layers=32, kv_heads=8, head_dim=128) / 1e9, 2), "GB")   # 1.07 GB
