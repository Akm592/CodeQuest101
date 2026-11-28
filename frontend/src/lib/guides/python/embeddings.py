import math


def cosine(a, b):
    """Cosine similarity: dot product divided by both lengths. 1 = same direction."""
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))


def nearest(query, table, k=3, exclude=()):
    """The k words whose vectors point most nearly the same way as `query`."""
    scored = [(cosine(query, v), w) for w, v in table.items() if w not in exclude]
    scored.sort(key=lambda t: (-t[0], t[1]))
    return [(w, round(s, 3)) for s, w in scored[:k]]


def analogy(a, b, c, table):
    """a - b + c, then the nearest word that isn't one of the three inputs."""
    target = [x - y + z for x, y, z in zip(table[a], table[b], table[c])]
    return nearest(target, table, k=1, exclude=(a, b, c))[0]


if __name__ == "__main__":
    # Hand-made dimensions: royal, male, female, grown-up, animal, food.
    table = {
        "king": [1, 1, 0, 1, 0, 0], "queen": [1, 0, 1, 1, 0, 0],
        "man": [0, 1, 0, 1, 0, 0], "woman": [0, 0, 1, 1, 0, 0],
        "dog": [0, 0.1, 0.1, 0.8, 1, 0], "apple": [0, 0, 0, 0, 0, 1],
    }
    print(nearest(table["king"], table, exclude=("king",)))  # [('man', 0.816), ('queen', 0.667), ...]
    print(analogy("king", "man", "woman", table))             # ('queen', 1.0)

    # With a real model (needs: pip install sentence-transformers):
    # from sentence_transformers import SentenceTransformer
    # model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
    # a, b = model.encode(["Can I send it back?", "Returns are accepted within 30 days."])
    # print(cosine(a, b))
