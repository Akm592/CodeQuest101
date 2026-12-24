// "How it works" for the System Design pages.
//
// As with the ML guides, each guide's stages line up one-to-one with its step
// generator's `phase`. guides.test.ts proves every stage is reached.

import type { WalkStep } from "../sysdesign/caching";
import type { ChWalkStep } from "../sysdesign/consistentHashing";
import type { DocsHandling } from "../sysdesign/googleDocs";
import type { LbWalkStep } from "../sysdesign/loadBalancing";
import type { HandlingStep } from "../sysdesign/upi";
import type { HandlingStep as ChatHandlingStep } from "../sysdesign/whatsapp";
import type { HandlingStep as VideoHandlingStep } from "../sysdesign/youtube";
import chatDeliveryPy from "./python/chat_delivery.py?raw";
import consistentHashPy from "./python/consistent_hash.py?raw";
import docOtPy from "./python/doc_ot.py?raw";
import loadBalancerPy from "./python/load_balancer.py?raw";
import lruCachePy from "./python/lru_cache.py?raw";
import upiSagaPy from "./python/upi_saga.py?raw";
import videoPipelinePy from "./python/video_pipeline.py?raw";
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

export const loadBalancingGuide: AlgorithmGuide = {
  title: "Load Balancing",
  whenToUseHeading: "Where you'll meet it",
  idea: [
    "One server can only do so much. Run several copies of it and put a load balancer in front: clients talk to one address, and the balancer passes each request to one of the servers. Double the servers and you roughly double what the system can handle.",
    "The policy decides which server gets each request. Round robin takes turns and random picks blindly; both give every server the same share, which is only fair if every server and every request is alike.",
    "Least busy (least connections) sends each request to the server with the fewest unfinished requests, so a slow server or a long request gets less new work. Best of two picks two servers at random and takes the less busy one: almost as good, and it doesn't need an up-to-date view of every server.",
    "Servers fail, so the balancer runs health checks and stops sending to a server that stops answering. Until the check notices, requests to that server fail. Servers should keep no session state of their own, so any server can take any request.",
  ],
  whenToUse: [
    "Any service with more than one server: web and API tiers, microservices, database read replicas.",
    "The usual tools: NGINX, HAProxy and Envoy you run yourself; AWS ELB/ALB, Google Cloud Load Balancing and Cloudflare as managed services. DNS can spread users across regions first.",
    "Interview questions: “how do you scale the web tier?”, “round robin vs least connections?”, “what happens when a server dies?”, “isn't the load balancer a single point of failure?”, “what are sticky sessions?”.",
  ],
  stages: [
    { id: "start", title: "Requests arrive at the balancer", detail: "Clients only know the balancer's address. It keeps a list of healthy servers, and (for the smarter policies) how many unfinished requests each one has.", pseudo: "servers = healthy_servers()" },
    { id: "serve", title: "Pick a server; it starts at once", detail: "The policy picks: the next in turn, a random one, the least busy one, or the less busy of two random ones. A free server starts right away.", pseudo: "i = policy.pick(load); send(request, servers[i])" },
    { id: "wait", title: "The pick was busy: the request waits", detail: "A blind policy can send a request to a server that is still working on something long while another sits idle. That wait is what the smarter policies avoid.", pseudo: "queue[i].append(request)" },
    { id: "done", title: "Compare the waits", detail: "Total and longest wait sum up how well a policy spread the work. Tail latency (p99) is where the policies differ most.", pseudo: "total_wait, longest_wait" },
  ],
  legend: [
    { tone: "current", label: "Working" },
    { tone: "compare", label: "Waiting" },
    { tone: "found", label: "Just sent here" },
  ],
  complexity: {
    time: "O(1) per request (round robin, random, best of two); O(log n) or O(n) for least busy",
    space: "O(n) for n servers",
    why: "Least busy needs every server's current load: a heap gives O(log n), a scan O(n). Best of two looks at only two servers, which is why big systems (Envoy's “least request”, for one) use it.",
  },
  pitfalls: [
    "Round robin and random keep sending a slow or overloaded server its full share, so its queue and everyone's p99 grow.",
    "A crashed server that answers instantly with errors looks idle, so least-busy policies send it even more traffic until the health check removes it.",
    "Health checks take time to notice a failure; requests sent in that window fail. Clients should retry on another server, with a limit.",
    "The load balancer itself can fail: run two (active-passive or active-active) behind one address.",
    "Sticky sessions (always the same server per user) make load uneven and lose sessions when a server dies. Keep session data in a shared store like Redis instead.",
  ],
  tryThis: [
    "Run the live traffic with Round robin, then turn on “One slow server” and switch to Least busy.",
    "Turn on the crash and compare Round robin with Least busy before the health check notices.",
    "Raise the traffic above what the servers can handle together: no policy saves you, only more servers.",
    "In the curves, turn on the slow server: round robin and random fall over at half load.",
  ],
  python: loadBalancerPy,
};

export const loadBalancingGuideStepFor = (s: LbWalkStep) => s.phase;

export const consistentHashingGuide: AlgorithmGuide = {
  title: "Consistent Hashing",
  whenToUseHeading: "Where you'll meet it",
  idea: [
    "When data is split across servers (shards of a database, nodes of a cache), every client needs the same answer to “which server holds this key?” without asking anyone. The obvious rule is hash(key) mod N. It spreads keys evenly, until N changes: going from 4 to 5 servers changes the answer for about 4 keys in 5, so nearly all the data has to move, or a cache misses on nearly everything at once.",
    "Consistent hashing puts servers and keys on the same circle of hash values. A key belongs to the first server clockwise from it. When a server joins, it takes only the keys between it and the server before it; when one leaves, only its keys move to the next server. On average just 1/N of the keys move.",
    "With one spot per server the arcs are uneven: one server can own several times its share. Virtual nodes fix that: each server is placed at many spots (100 or more), so its share is the sum of many small arcs and evens out. A bigger machine can get more virtual nodes.",
    "Replication comes for free: store copies on the next few different servers clockwise. What it can't fix is a single hot key: all its requests still go to the one server that owns it.",
  ],
  whenToUse: [
    "Partitioned stores: Cassandra and DynamoDB-style databases (Amazon's Dynamo paper), Riak, distributed caches with memcached clients (ketama).",
    "Load balancers that keep a user on the same server for cache locality: Envoy and NGINX ring hash, Maglev. Redis Cluster uses a fixed 16,384 hash slots instead, the same idea with a lookup table.",
    "Interview questions: “design a distributed cache”, “design a key-value store”, “how do you shard this table?”, “what happens when you add a cache node?”, “how do you handle a hot key?”.",
  ],
  stages: [
    { id: "start", title: "Keys find their server clockwise", detail: "Hash every server name and every key onto the same ring of 2^32 positions. A key belongs to the first server at or after its position, wrapping round past the top.", pseudo: "owner(key) = first token clockwise from hash(key)" },
    { id: "place", title: "A new server joins", detail: "Hash its name to find its spot. Only the arc between it and the previous server changes hands, so only keys in that arc can move.", pseudo: "insort(ring, (hash(name), name))" },
    { id: "stay", title: "Key's first server unchanged: it stays", detail: "Most keys are nowhere near the new spot, so their first server clockwise is the same as before. No data moves.", pseudo: "if owner_after(key) == owner_before(key): stay" },
    { id: "move", title: "Key now reaches the new server first: it moves", detail: "Keys that sat between the previous server and the new one now meet the new server first. They move, and only to the new server.", pseudo: "else: copy key → new server" },
    { id: "done", title: "Count what moved", detail: "Compare with hash mod N on the same keys: the ring moves about 1/N of them, mod N most of them.", pseudo: "moved ≈ K / N" },
  ],
  legend: [
    { tone: "found", label: "Moved to the new server" },
    { tone: "current", label: "Being checked" },
    { tone: "visited", label: "Checked, stayed" },
  ],
  complexity: {
    time: "O(log(N·V)) per lookup; O(V log(N·V)) to add a server",
    space: "O(N·V) ring entries for N servers with V virtual nodes each",
    why: "The ring is a sorted array of positions, so a lookup is one binary search. Each server adds V entries. Even 1,000 servers × 200 virtual nodes is only 200,000 entries.",
  },
  pitfalls: [
    "One spot per server gives very uneven arcs: the biggest is about H_N ≈ ln N + 0.58 times the fair share. Use 100+ virtual nodes.",
    "A hot key stays hot: every request for it goes to one server whatever the ring looks like. Cache it in front, or split it (key#1, key#2…) and read from all parts.",
    "Moving keys isn't free. A new cache node starts empty (its keys miss until refilled); a new database node must copy its range before it takes traffic.",
    "Every client must see the same server list. If two clients disagree, they write the same key to different servers. Membership comes from gossip or a coordination service like ZooKeeper or etcd.",
    "When placing copies on the next servers clockwise, skip virtual nodes of a server you already picked, or two copies land on one machine.",
  ],
  tryThis: [
    "On the ring, add a server and count the keys that move, then compare with the hash mod N number.",
    "Set virtual nodes to 1, then 10: watch the arcs and the share bars even out.",
    "Click a key with 3 copies to see its replica list, then remove one of those servers.",
    "At scale, turn on popular keys: virtual nodes even out keys, but the server holding the hottest key stays busiest.",
  ],
  python: consistentHashPy,
};

export const consistentHashingGuideStepFor = (s: ChWalkStep) => s.phase;

export const upiGuide: AlgorithmGuide = {
  title: "a payment across two banks",
  whenToUseHeading: "Where you'll meet it",
  idea: [
    "Two banks can't share one database transaction. So a payment becomes a chain of small steps, each with a way to undo it: debit one bank, credit the other, and if the second step is refused, reverse the first. This pattern is called a saga.",
    "The hard case is silence. When a bank doesn't answer in time, the step may or may not have happened. Treating that as a failure can lose money or create it, so the payment is marked pending until the bank's records show the truth.",
    "Retries are only safe because every message carries the payment's ID. A bank that sees the same ID twice does the work once. This is called idempotency.",
  ],
  whenToUse: [
    "Payments and wallets: UPI, card refunds, moving money between two ledgers.",
    "Orders that touch several services: reserve stock, charge the card, book a courier, and undo the earlier steps if a later one fails.",
    "Interview questions: “design UPI”, “design a payment system”, “design a digital wallet”, “how do you avoid charging someone twice?”.",
  ],
  stages: [
    { id: "lookup", title: "Find out who is being paid", detail: "The switch asks the payee's partner bank which account the UPI ID points to. No money moves yet.", pseudo: "account = payee_psp.resolve('ravi@bank')" },
    { id: "debit", title: "Debit the payer", detail: "The payer's bank checks the PIN and takes the money. It goes first because money taken too early can be given back.", pseudo: "payer.apply(txn, 'debit', -500)" },
    { id: "credit", title: "Credit the payee", detail: "The payee's bank has 15 seconds to answer yes or no.", pseudo: "payee.apply(txn, 'credit', +500)" },
    { id: "reverse", title: "Refused, or the debit went quiet: undo the debit", detail: "Safe when the credit definitely didn't happen. The reversal carries the payment's ID, so a bank that never debited ignores it.", pseudo: "payer.reverse(txn)" },
    { id: "wait", title: "The credit went quiet: wait and find out", detail: "Nobody knows yet whether the payee has the money. Keep it pending, ask again, and compare records the next day.", pseudo: "status[txn] = 'PENDING'; later: reconcile(txn)" },
    { id: "tell", title: "Tell both apps", detail: "Show success or failure only once the state is known.", pseudo: "save(txn, 'SUCCESS' or 'FAILED')" },
  ],
  legend: [
    { tone: "pointer", label: "In Asha's account" },
    { tone: "compare", label: "Taken, not yet given" },
    { tone: "found", label: "In Ravi's account" },
  ],
  complexity: {
    time: "10 messages per payment, 4 of them to or from the two banks",
    space: "One status record per payment at the switch, one log entry per action at each bank",
    why: "The work per payment is constant. What limits the system is the slowest bank, and how many payments are open at once: payments a second × seconds each stays open.",
  },
  pitfalls: [
    "Treating a timeout as a failure. The bank may have done the work and only the answer was lost.",
    "Two-phase commit across banks. Every bank would hold locks while it waits for the slowest one.",
    "Retrying without an ID. The second message becomes a second payment.",
    "Reversing a debit and then letting a late debit through. The bank must remember that the payment was cancelled.",
    "Asking for the status too often. When a bank is struggling, extra checks keep it down.",
  ],
  tryThis: [
    "Step through the payment and stop after message 5. Where is the ₹500?",
    "In Break it yourself, give the money back when the credit got no reply.",
    "Find the only failure where marking the payment as failed is right.",
    "Switch the retry storm to 3 checks and compare the totals.",
  ],
  python: upiSagaPy,
};

export const upiGuideStepFor = (s: HandlingStep) => s.phase;

export const whatsappGuide: AlgorithmGuide = {
  title: "delivering a chat message",
  whenToUseHeading: "Where you'll meet it",
  idea: [
    "Every phone keeps one connection open to a chat server, so a message can be pushed the moment it arrives. The sender's phone locks the message for each of the recipient's devices, and the server only passes along bytes it can't read.",
    "The server is a waiting room, not an archive. It keeps a copy until each device has its own, then deletes it. A copy for a device that is offline waits, for up to 30 days on WhatsApp.",
    "Networks drop replies, so a phone resends anything it isn't sure about, with the same message ID. The server recognises the ID and doesn't deliver it twice. Each tick is a promise, so it is sent only once it is true.",
  ],
  whenToUse: [
    "Chat apps: one-to-one and group messages, read receipts, typing indicators, presence.",
    "Anything pushed to a phone in real time: notifications, live scores, delivery tracking, multiplayer games.",
    "Interview questions: “design WhatsApp”, “design a chat system”, “design Messenger or Slack”, “how do read receipts work?”.",
  ],
  stages: [
    { id: "keys", title: "Get the recipient's devices and keys", detail: "Once per contact. The server returns each device's public keys, so the sender can encrypt even if the recipient is offline.", pseudo: "devices = server.keys_for('ravi')" },
    { id: "send", title: "Upload a locked copy per device", detail: "The server stores them and answers “got it”: one grey tick.", pseudo: "for d in devices: server.send(msg_id, encrypt(d, 'Hi'))" },
    { id: "route", title: "Pass it to the recipient's server", detail: "Find which chat server holds the recipient's connection and hand the message over.", pseudo: "server_of['ravi'].forward(msg)" },
    { id: "deliver", title: "Push to each device, then delete", detail: "Each device confirms, and the server deletes that device's copy.", pseudo: "device.push(msg); waiting[device].remove(msg)" },
    { id: "receipt", title: "Send the ticks back", detail: "Delivered to any device: two grey ticks. Read: two blue ones.", pseudo: "sender.receipt(msg_id, 'delivered' | 'read')" },
    { id: "wait", title: "Offline: keep it, encrypted", detail: "Deliver when the device connects. Delete after 30 days if it never does.", pseudo: "waiting[device].append(msg)" },
    { id: "retry", title: "No “got it”: resend with the same ID", detail: "The server ignores an ID it has already accepted, so retrying is safe.", pseudo: "if msg_id in seen: return 'got it'" },
  ],
  legend: [
    { tone: "compare", label: "Waiting on the server" },
    { tone: "found", label: "On Ravi's devices" },
    { tone: "pointer", label: "Asha's ticks" },
  ],
  complexity: {
    time: "12 hops for one message to two devices; a group message costs 1 upload, then one push per member device",
    space: "One open connection per online device; stored messages only while they wait",
    why: "The work per message is small and constant. What limits the system is how many connections a server can hold, how fast it can push, and how much has to wait for offline devices.",
  },
  pitfalls: [
    "Sending the first tick before the message is stored safely. A crash then loses a message the sender was told was sent.",
    "Resending without an ID. The second copy is a second message.",
    "Keeping messages after delivery. It costs storage and is a privacy risk; WhatsApp deletes them.",
    "Encrypting a group message once per member device. A group of 1,024 would mean over a thousand uploads per message; sender keys need one.",
    "Retrying on a fixed timer after an outage. Every phone comes back at once and keeps the servers down.",
  ],
  tryThis: [
    "Step through the message and stop after hop 6. How many copies is the server holding?",
    "In Break it yourself, make Ravi's server crash and tick Asha as soon as the message is in memory.",
    "In Groups, set 1,024 members and compare uploads from Asha's phone with and without a sender key.",
    "In the reconnect storm, switch to random waits and compare how long it takes to get everyone back.",
  ],
  python: chatDeliveryPy,
};

export const whatsappGuideStepFor = (s: ChatHandlingStep) => s.phase;

export const youtubeGuide: AlgorithmGuide = {
  title: "uploading and streaming video",
  whenToUseHeading: "Where you'll meet it",
  idea: [
    "An upload is a session the server remembers. When the connection drops, the phone asks how much arrived and sends only the rest. The original is stored safely before the slow work starts, so every later step can be redone from it.",
    "Encoding is cut into small jobs: every few-second piece, in every size and format, on many machines at once. A job a machine took but never finished goes back in the queue. The video is published only when every job is done.",
    "Watching is reading the same chunks millions of times, so they are cached close to viewers, inside their internet providers. The player picks a quality for every chunk from how fast the last ones arrived and how much video is waiting.",
  ],
  whenToUse: [
    "Video and audio: YouTube, Netflix, Spotify, course platforms, live streams.",
    "Any big upload that must survive a bad connection: photos, backups, file sharing.",
    "Interview questions: “design YouTube”, “design Netflix”, “design a video upload service”, “how does adaptive streaming work?”.",
  ],
  stages: [
    { id: "upload", title: "Open an upload session and send the file", detail: "The server answers with a link for this one upload and counts the bytes it has.", pseudo: "link = start_upload(size); put(link, video)" },
    { id: "resume", title: "Dropped? Ask how much arrived, send the rest", detail: "“308 Resume Incomplete” with the byte range the server has; the phone sends from there.", pseudo: "have = status(link); put(link, video[have:])" },
    { id: "store", title: "Store the original first", detail: "Copied to several machines before anyone is told it's safe.", pseudo: "storage.save(video_id, original)" },
    { id: "check", title: "Check it for copyright", detail: "Its fingerprint is compared with rights holders' reference files, alongside the encoding.", pseudo: "content_id.match(fingerprint(original))" },
    { id: "transcode", title: "Encode every piece, in every version", detail: "Small jobs on many machines; a job that times out is handed to another machine.", pseudo: "for piece, version in jobs: queue.put(piece, version)" },
    { id: "publish", title: "Publish when every job is done", detail: "Never with a piece missing.", pseudo: "if queue.all_done(): video.status = 'live'" },
    { id: "cache", title: "Serve from a cache near the viewer", detail: "A miss is fetched once from the main network, then kept for the next viewer.", pseudo: "chunk = edge.get(key) or edge.fill(key)" },
    { id: "stream", title: "Pick a quality for every chunk", detail: "From the speed the last chunks arrived at and how much video is waiting.", pseudo: "q = best_under(0.8 * speed if buffer >= 8 else 0.5 * speed)" },
    { id: "count", title: "Count views that look real", detail: "Doubtful ones are held back and checked; fakes are thrown away.", pseudo: "if looks_real(play): views += 1 else review.put(play)" },
  ],
  legend: [
    { tone: "compare", label: "Uploading or processing" },
    { tone: "found", label: "Live, cached, playing" },
    { tone: "pointer", label: "What Priya and Kabir see" },
  ],
  complexity: {
    time: "Encoding work grows with length × versions; VP9 takes 5× the computing of H.264",
    space: "The original plus every version; the most-watched videos also sit in caches near viewers",
    why: "Uploads are written once, encoded once and then read millions of times. The costs that matter are encoding every version, and sending the same bytes to viewers again and again, which caching near them cuts.",
  },
  pitfalls: [
    "Restarting a big upload from zero after every drop. On a phone network it may never finish.",
    "Telling the uploader it's safe before the original is stored. A crash then loses the video.",
    "Encoding a whole video on one machine. It's slow, and one crash throws away all the work.",
    "Publishing before every version is ready. Some viewers get a broken video.",
    "Always sending the best quality. On a weak connection the video stops to load every few seconds.",
    "Counting every play at once. Bots can fake popularity.",
  ],
  tryThis: [
    "Step through the video and stop after hop 5. Where is the video, and what does Priya see?",
    "In Break it yourself, drop the upload at 80% and keep what arrived.",
    "In the streaming player, drive into a tunnel at 1080p, then switch to adaptive.",
    "In the cache section, find the smallest cache that serves 70% of plays.",
  ],
  python: videoPipelinePy,
};

export const youtubeGuideStepFor = (s: VideoHandlingStep) => s.phase;

export const googleDocsGuide: AlgorithmGuide = {
  title: "editing one document together",
  whenToUseHeading: "Where you'll meet it",
  idea: [
    "The document is saved as a list of changes, such as “add Hello at 1”. The text you see is that list, played from the start.",
    "Two people can type at the same moment, each on a copy that hasn't heard about the other's change. One server puts all changes in one order. A change that arrives late is moved past the ones saved before it, so it lands next to the letters its writer meant. This is operational transformation, or OT.",
    "Each browser shows your typing at once and sends one change at a time. While it waits for the reply, it moves your unsaved changes past everything that arrives. Browser and server follow the same rule, so every copy ends up the same.",
  ],
  whenToUse: [
    "Shared documents, spreadsheets and code editors.",
    "Any app where people keep working offline and join their changes later.",
    "Interview questions: “design Google Docs”, “design a collaborative editor”, “how would you merge two people's edits?”.",
  ],
  stages: [
    { id: "type", title: "Show the typing at once", detail: "The change goes on the writer's own screen, and waits to be sent.", pseudo: "text = apply(text, change); waiting.append(change)" },
    { id: "send", title: "Send one change at a time", detail: "With its own ID, and the number of the last change this browser has seen.", pseudo: "if not sent: sent = (id, seen, waiting.pop(0))" },
    { id: "order", title: "Move it past newer changes", detail: "The server moves it past every change its writer hadn't seen.", pseudo: "for saved in changes[seen:]: change = move(change, past=saved)" },
    { id: "save", title: "Save it in the list", detail: "Before anyone gets a reply, so a crash can't lose it.", pseudo: "changes.append(change)" },
    { id: "reply", title: "Reply to the writer", detail: "A change with an ID the server already has isn't saved again; the reply is repeated.", pseudo: "if id in ids: return ids[id]" },
    { id: "receive", title: "Take in other people's changes", detail: "Each browser moves the change past its own unsaved ones, and moves those past the change.", pseudo: "change, mine = transform(change, mine)" },
    { id: "load", title: "Open the document", detail: "Load the last full copy, then play the changes saved after it.", pseudo: "text = play(full_copy, changes[full_copy.number:])" },
  ],
  legend: [
    { tone: "compare", label: "Moved to a new place" },
    { tone: "current", label: "The server" },
    { tone: "found", label: "All copies the same" },
  ],
  complexity: {
    time: "One step for each change the writer hadn't seen: usually a few, many after a long time offline",
    space: "Every change ever made, plus any full copies",
    why: "A change is only moved past the ones its writer hadn't seen. The list never shrinks, so full copies are saved now and then to keep opening a document quick.",
  },
  pitfalls: [
    "Saving the whole text. The last person to save wipes out everyone else.",
    "Using a position exactly as it was sent. It points at the wrong letters as soon as someone types in front.",
    "Using clocks to decide the order. Two laptops' clocks don't agree.",
    "Sending a change again without an ID after a lost reply. The words can appear twice.",
    "Replying before saving. After a crash, a change people think is safe is gone.",
  ],
  tryThis: [
    "Step through the example, then choose “Don't move them” and find the first step where a change lands in the wrong place.",
    "In Type it yourself, take Arjun offline, type in both boxes, and bring him back.",
    "In Break it yourself, lose the reply and send the change again as a new one.",
    "Open a document with 200,000 changes, with and without full copies.",
  ],
  python: docOtPy,
};

export const googleDocsGuideStepFor = (s: DocsHandling) => s.phase;
