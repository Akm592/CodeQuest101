from collections import Counter


def count_pairs(words):
    """words: {tuple_of_tokens: count}. Neighbouring pairs, weighted by word count."""
    pairs = Counter()
    for tokens, n in words.items():
        for a, b in zip(tokens, tokens[1:]):
            pairs[a, b] += n
    return pairs


def merge(tokens, pair):
    out, i = [], 0
    while i < len(tokens):
        if i < len(tokens) - 1 and (tokens[i], tokens[i + 1]) == pair:
            out.append(tokens[i] + tokens[i + 1])
            i += 2
        else:
            out.append(tokens[i])
            i += 1
    return tuple(out)


def train(word_counts, num_merges):
    """Learn up to num_merges merges, most frequent pair first (ties: alphabetical)."""
    words = {tuple(w): n for w, n in word_counts.items()}
    merges = []
    for _ in range(num_merges):
        pairs = count_pairs(words)
        if not pairs:
            break  # every word is one token
        best = min(pairs, key=lambda p: (-pairs[p], p))
        merges.append(best)
        words = {merge(t, best): n for t, n in words.items()}
    return merges


def encode_word(word, merges):
    """Apply the earliest-learned merge that fits, until none does."""
    rank = {pair: i for i, pair in enumerate(merges)}
    tokens = tuple(word)
    while True:
        ranked = [rank[p] for p in zip(tokens, tokens[1:]) if p in rank]
        if not ranked:
            return list(tokens)
        tokens = merge(tokens, merges[min(ranked)])


if __name__ == "__main__":
    corpus = {"low": 5, "lower": 2, "newest": 6, "widest": 3}
    merges = train(corpus, 4)
    print(merges)  # [('e', 's'), ('es', 't'), ('l', 'o'), ('lo', 'w')]
    print(encode_word("lowest", merges))  # ['low', 'est']
