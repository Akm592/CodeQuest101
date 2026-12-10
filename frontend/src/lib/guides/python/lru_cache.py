from collections import OrderedDict


class LRUCache:
    """A fixed-size cache that evicts the least recently used key.

    OrderedDict keeps keys in order of use: move_to_end on every hit, and
    popitem(last=False) removes the oldest. Both are O(1), like the hash
    map + doubly linked list you would write by hand.
    """

    def __init__(self, capacity):
        self.capacity = capacity
        self.data = OrderedDict()

    def get(self, key):
        if key not in self.data:
            return None                      # miss: caller reads the database
        self.data.move_to_end(key)           # now the most recently used
        return self.data[key]

    def put(self, key, value):
        if self.capacity <= 0:
            return
        if key in self.data:
            self.data.move_to_end(key)
        elif len(self.data) >= self.capacity:
            self.data.popitem(last=False)    # evict the least recently used
        self.data[key] = value


def read(cache, key, database):
    """Cache-aside read: try the cache, fall back to the database, then fill."""
    value = cache.get(key)
    if value is None:
        value = database[key]
        cache.put(key, value)
    return value


database = {k: f"row {k}" for k in "ABCDEFG"}
cache = LRUCache(3)
hits = 0
for key in "ABCABDAEFGAB":
    hits += cache.get(key) is not None
    read(cache, key, database)
print(hits, list(cache.data))  # 3 ['G', 'A', 'B']
