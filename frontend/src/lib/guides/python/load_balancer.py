import random


class RoundRobin:
    """Servers take turns."""

    def __init__(self, n):
        self.n, self.next = n, 0

    def pick(self, load):
        i = self.next % self.n
        self.next += 1
        return i


class LeastConnections:
    """The server with the fewest unfinished requests (first one on ties)."""

    def pick(self, load):
        return load.index(min(load))


class PowerOfTwo:
    """Two different servers at random; keep the less busy one."""

    def __init__(self, seed=0):
        self.rng = random.Random(seed)

    def pick(self, load):
        a, b = self.rng.sample(range(len(load)), 2)
        return b if load[b] < load[a] else a


def simulate(durations, n, balancer):
    """Request t arrives at tick t and takes durations[t] ticks.

    Each server works on one request at a time; the rest queue up.
    Returns (total wait, longest wait) in ticks.
    """
    free_at = [0] * n            # when each server's last job ends
    ends = [[] for _ in range(n)]  # end times of every job sent to each server
    total = longest = 0
    for t, d in enumerate(durations):
        load = [sum(e > t for e in ends[i]) for i in range(n)]  # unfinished requests
        i = balancer.pick(load)
        start = max(t, free_at[i])
        free_at[i] = start + d
        ends[i].append(start + d)
        total += start - t
        longest = max(longest, start - t)
    return total, longest


durations = [6, 2, 1, 3, 1, 2, 1, 1, 2, 1]  # one slow request, then short ones
print(simulate(durations, 3, RoundRobin(3)))     # (7, 3)
print(simulate(durations, 3, LeastConnections()))  # (0, 0)
print(simulate(durations, 3, PowerOfTwo(seed=1)))
