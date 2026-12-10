import math

END = "."


def beam_search(next_probs, width=2, max_len=3, alpha=0.0):
    """Return the best sentence found, as (words, probability).

    next_probs(words) gives the model's next-word probabilities as a dict.
    width = 1 is greedy search. alpha = 0 ranks by log-probability, which
    favours short sentences; alpha = 1 ranks by log-probability per word.
    """
    def score(path):
        words, logp = path
        return logp / (len(words) ** alpha) if words else 0.0

    def finished(words):
        return bool(words) and (words[-1] == END or len(words) >= max_len)

    beam = [([], 0.0)]  # (words so far, sum of log-probabilities)
    while not all(finished(w) for w, _ in beam):
        candidates = []
        for words, logp in beam:
            if finished(words):
                candidates.append((words, logp))  # keeps competing for a place
                continue
            for word, p in next_probs(words).items():
                candidates.append((words + [word], logp + math.log(p)))
        # Highest score first; ties go to the alphabetically first sentence.
        candidates.sort(key=lambda c: (-score(c), " ".join(c[0])))
        beam = candidates[:width]

    words, logp = max(beam, key=score)
    return words, math.exp(logp)


MODEL = {
    "": {"very": 0.4, "sunny": 0.35, "cold": 0.25},
    "very": {"nice": 0.3, "warm": 0.25, "cold": 0.25, "bad": 0.2},
    "sunny": {"and": 0.8, "but": 0.1, END: 0.1},
    "cold": {END: 0.7, "and": 0.2, "but": 0.1},
    "very nice": {END: 0.55, "and": 0.25, "too": 0.2},
    "very warm": {END: 0.6, "and": 0.4},
    "very cold": {END: 0.5, "and": 0.5},
    "very bad": {END: 0.7, "too": 0.3},
    "sunny and": {"warm": 0.6, "dry": 0.3, "bright": 0.1},
    "sunny but": {"cold": 0.6, "windy": 0.4},
    "cold and": {"wet": 0.6, "grey": 0.4},
    "cold but": {"sunny": 0.5, "dry": 0.5},
}


def weather(words):
    return MODEL[" ".join(words)]


print(beam_search(weather, width=1))             # (['very', 'nice', '.'], 0.066)
print(beam_search(weather, width=2))             # (['sunny', 'and', 'warm'], 0.168)
print(beam_search(weather, width=3, alpha=1.0))  # (['sunny', 'and', 'warm'], 0.168)
