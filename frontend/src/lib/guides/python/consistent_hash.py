import bisect


def hash32(s):
    """FNV-1a, then MurmurHash3's finaliser: a well-spread 32-bit number."""
    h = 0x811C9DC5
    for ch in s:
        h = ((h ^ ord(ch)) * 0x01000193) & 0xFFFFFFFF
    h ^= h >> 16
    h = (h * 0x85EBCA6B) & 0xFFFFFFFF
    h ^= h >> 13
    h = (h * 0xC2B2AE35) & 0xFFFFFFFF
    h ^= h >> 16
    return h


class HashRing:
    """Each server sits at `vnodes` spots on a ring of 2^32 positions."""

    def __init__(self, vnodes=100):
        self.vnodes = vnodes
        self.ring = []  # sorted (position, server)

    def add(self, server):
        for v in range(self.vnodes):
            bisect.insort(self.ring, (hash32(f"{server}#{v}"), server))

    def remove(self, server):
        self.ring = [t for t in self.ring if t[1] != server]

    def get(self, key):
        """First server clockwise from the key's position. O(log n)."""
        i = bisect.bisect_left(self.ring, (hash32(key), ""))
        return self.ring[i % len(self.ring)][1]  # past the top: wrap to the start

    def get_n(self, key, n):
        """The first n different servers clockwise: where n copies go."""
        out = []
        i = bisect.bisect_left(self.ring, (hash32(key), ""))
        for k in range(len(self.ring)):
            server = self.ring[(i + k) % len(self.ring)][1]
            if server not in out:
                out.append(server)
                if len(out) == n:
                    break
        return out


keys = ["alice", "carol", "dev", "erin", "mallory", "neha",
        "oscar", "priya", "rahul", "rohan", "trent", "walter"]
ring = HashRing(vnodes=1)
for s in "ABCD":
    ring.add(s)
before = {k: ring.get(k) for k in keys}
ring.add("E")
moved = [k for k in keys if ring.get(k) != before[k]]
print(moved)                       # ['erin', 'trent', 'walter']: all now on E
print(ring.get_n("alice", 3))      # where 3 copies of alice's data go
