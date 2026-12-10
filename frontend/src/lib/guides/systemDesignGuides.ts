// "How it works" for the System Design pages.
//
// As with the ML guides, each guide's stages line up one-to-one with its step
// generator's `phase`. guides.test.ts proves every stage is reached.

import type { WalkStep } from "../sysdesign/caching";
import lruCachePy from "./python/lru_cache.py?raw";
import type { AlgorithmGuide } from "./types";

export const cachingGuide: AlgorithmGuide = {
  title: "Caching",
  whenToUseHeading: "Where you'll meet it",
  idea: [
    "A cache is a small, fast store in front of a slow one. Reading from memory takes about a millisecond or less; a database query is often tens of milliseconds and costs the database work. Keep copies of what is read most, and most reads never reach the database.",
    "It works because real traffic is skewed: a few keys get most of the requests. Cache those and a cache with room for a tenth of the data can serve well over half the reads. With every key equally popular, the same cache barely helps.",
    "A cache is full almost all the time, so the eviction policy decides what to drop. LRU drops the least recently used, LFU the least frequently used, FIFO the oldest. LRU is the common default; LFU keeps steady favourites better but is slow to notice when they change.",
    "The hard part is writes. The cache now holds a copy, and a copy can go out of date. Expiry times (TTL), deleting the key on every write, or updating it on every write trade freshness against hit rate and extra work.",
  ],
  whenToUse: [
    "Read-heavy data: user profiles, product pages, feeds, session data, results of expensive queries. Redis and Memcached are the usual stores.",
    "Every layer has one: the CPU, the browser, a CDN at the edge, the app's memory, a shared Redis in front of the database.",
    "Interview questions: “design a cache”, “LRU vs LFU”, “how do you keep the cache consistent with the database?”, “what is a cache stampede?”, and the LRU Cache coding problem (LeetCode 146).",
  ],
  stages: [
    { id: "start", title: "Start empty", detail: "A new cache is cold: the first requests all miss and fill it.", pseudo: "cache = LRUCache(capacity)" },
    { id: "hit", title: "Hit: answer from the cache", detail: "The key is there. Return it and record the use (LRU moves it to the most-recent end; LFU adds one to its count).", pseudo: "value = cache.get(key)" },
    { id: "insert", title: "Miss: read the database, then store", detail: "Cache-aside: on a miss, the application reads the database itself and puts the result in the cache for next time.", pseudo: "value = db[key]; cache.put(key, value)" },
    { id: "miss", title: "Miss with a full cache", detail: "There is no room. The eviction policy picks a victim: LRU the least recently used, LFU the least used, FIFO the oldest.", pseudo: "victim = policy.choose(cache)" },
    { id: "evict", title: "Evict and store", detail: "Drop the victim and store the new key. Evicted data is still safe in the database; it will just miss next time.", pseudo: "cache.pop(victim); cache.put(key, value)" },
    { id: "done", title: "Measure the hit rate", detail: "Hits ÷ requests. It decides the average latency and how much load still reaches the database.", pseudo: "hit_rate = hits / requests" },
  ],
  legend: [
    { tone: "found", label: "Hit" },
    { tone: "compare", label: "Miss" },
    { tone: "swap", label: "Evicted" },
    { tone: "current", label: "In the cache" },
  ],
  complexity: {
    time: "O(1) per get and put",
    space: "O(capacity)",
    why: "LRU is a hash map (to find a key) plus a doubly linked list (to move it to the front and drop the tail), both O(1). LFU can also be O(1) with a list per frequency. The simulator on this page uses simpler O(n) eviction.",
  },
  pitfalls: [
    "Stale data: without invalidation, readers see old values until the TTL runs out. Even delete-on-write has a race where a slow read puts an old value back.",
    "Cache stampede: a hot key expires and thousands of requests miss at once and all hit the database. Fixes: one request refills while the others wait, or refresh before expiry.",
    "Cold start: after a restart or deploy the cache is empty and the database takes the full load until it warms up.",
    "Caching misses: requests for keys that don't exist always miss. Cache the “not found” too, or put a Bloom filter in front.",
    "A cache hides a database that is too small. If the cache goes down, the database must survive the full load, or the whole system falls over.",
  ],
  tryThis: [
    "In the traffic simulator, set the cache size to 0 at 300 requests a second, then raise it to 100: watch the database queue empty.",
    "Switch popularity to Uniform with the same cache: the hit rate collapses.",
    "Turn on “Favourites change” and compare LRU with LFU.",
    "In the writes section, compare TTL only with Delete on write, then shorten the TTL.",
  ],
  python: lruCachePy,
};

export const cachingGuideStepFor = (s: WalkStep) => s.phase;
