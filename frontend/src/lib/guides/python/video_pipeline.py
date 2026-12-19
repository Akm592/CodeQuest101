class UploadSession:
    """One resumable upload: the server remembers how many bytes it has."""

    def __init__(self, size):
        self.size = size
        self.data = bytearray()

    def status(self):
        """What the phone asks after a dropped connection."""
        if len(self.data) == self.size:
            return 201, None  # Created: the whole file is here
        return 308, len(self.data)  # Resume Incomplete: bytes 0 .. have-1 arrived

    def put(self, start, chunk):
        if start != len(self.data):
            return self.status()  # out of step: tell the phone where to carry on
        self.data += chunk[: self.size - start]
        return self.status()


def upload(session, video, drops):
    """Send the video, losing the connection at each byte offset in `drops`."""
    while True:
        code, have = session.status()
        if code == 201:
            return bytes(session.data)
        end = next((d for d in drops if d > have), len(video))
        drops = [d for d in drops if d > end]
        session.put(have, video[have:end])  # only the bytes the server is missing


class EncodeQueue:
    """Every (piece, version) is a job. A job a machine took but never finished goes back."""

    def __init__(self, pieces, versions, timeout):
        self.todo = [(p, v) for p in range(pieces) for v in versions]
        self.taken = {}  # job -> time it must be done by
        self.done = set()
        self.timeout = timeout

    def take(self, now):
        for job, deadline in list(self.taken.items()):
            if deadline < now:  # its machine died or stalled: hand it to another
                del self.taken[job]
                self.todo.append(job)
        if not self.todo:
            return None
        job = self.todo.pop(0)
        self.taken[job] = now + self.timeout
        return job

    def finish(self, job):
        if job in self.taken:  # a late finish after a retry is harmless
            del self.taken[job]
        self.done.add(job)

    def live(self, pieces, versions):
        """Publish only when every piece of every version exists."""
        return len(self.done) == pieces * len(versions)


video = bytes(range(256)) * 8  # 2,048 bytes stands in for 2 GB
session = UploadSession(len(video))
print(upload(session, video, drops=[1638]) == video)  # True: dropped at 80%, resumed

q = EncodeQueue(pieces=3, versions=["360p", "1080p"], timeout=5)
crashed = q.take(now=0)  # this machine dies holding its job
t = 1
while not q.live(3, ["360p", "1080p"]):  # healthy machines take jobs until all are done
    job = q.take(now=t)
    if job:
        q.finish(job)
    t += 1
print(crashed in q.done, q.live(3, ["360p", "1080p"]))  # True True: redone elsewhere
