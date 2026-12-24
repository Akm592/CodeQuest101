# A change is a walk over the text: +n keeps n letters, -n deletes them,
# and a string is typed in.


def apply(text, change):
    out, at = [], 0
    for part in change:
        if isinstance(part, str):
            out.append(part)
        elif part > 0:
            out.append(text[at : at + part])
            at += part
        else:
            at -= part
    return "".join(out) + text[at:]


def transform(first, second):
    """Two changes to the same text, rewritten so each can follow the other.
    At the same spot, first's letters go first."""
    a, b = list(first), list(second)
    out_a, out_b = [], []
    while a or b:
        if a and isinstance(a[0], str):
            out_b.append(len(a[0]))
            out_a.append(a.pop(0))
        elif b and isinstance(b[0], str):
            out_a.append(len(b[0]))
            out_b.append(b.pop(0))
        else:
            n = min(abs(a[0]), abs(b[0]))
            if a[0] > 0 and b[0] > 0:
                out_a.append(n)
                out_b.append(n)
            elif b[0] > 0:
                out_a.append(-n)  # only first deletes these letters
            elif a[0] > 0:
                out_b.append(-n)  # only second does
            for side in (a, b):
                side[0] += -n if side[0] > 0 else n
                if side[0] == 0:
                    side.pop(0)
    return out_a, out_b


class Server:
    """Puts changes in one order and saves them."""

    def __init__(self):
        self.text = ""
        self.changes = []  # the document is this list
        self.ids = {}  # change ID -> its place in the list

    def receive(self, change_id, seen, change):
        """`seen` is how many changes the sender had heard about."""
        if change_id in self.ids:  # a resend after a lost reply
            return self.ids[change_id]
        for saved in self.changes[seen:]:
            _, change = transform(saved, change)
        self.changes.append(change)  # save first, then reply
        self.text = apply(self.text, change)
        self.ids[change_id] = len(self.changes) - 1
        return self.ids[change_id]


class Browser:
    def __init__(self, name):
        self.name = name
        self.text = ""
        self.seen = 0
        self.sent = None  # one unanswered change at most: (id, seen, change)
        self.moved = None  # the same change, moved past what arrived since
        self.waiting = []
        self.count = 0

    def edit(self, change):
        self.text = apply(self.text, change)  # shown at once
        self.waiting.append(change)

    def next_to_send(self):
        if self.sent is None and self.waiting:
            self.count += 1
            self.sent = (f"{self.name}-{self.count}", self.seen, self.waiting.pop(0))
            self.moved = self.sent[2]
        return self.sent  # exactly the same again until it is answered

    def hear(self, server):
        """Take in the next change the server has saved."""
        change = server.changes[self.seen]
        mine = self.sent and server.ids.get(self.sent[0]) == self.seen
        self.seen += 1
        if mine:
            self.sent = None
            return
        if self.sent:
            change, self.moved = transform(change, self.moved)
        for i, own in enumerate(self.waiting):
            change, self.waiting[i] = transform(change, own)
        self.text = apply(self.text, change)


server, meera, arjun = Server(), Browser("meera"), Browser("arjun")
meera.edit(["Hello"])
first = meera.next_to_send()
meera.edit([5, " world"])
arjun.edit(["!"])
server.receive(*first)
meera.hear(server)
arjun.hear(server)
second, third = meera.next_to_send(), arjun.next_to_send()
server.receive(*second)
server.receive(*third)
server.receive(*third)  # the reply got lost, so Arjun's browser sent it again
for browser in (meera, arjun):
    while browser.seen < len(server.changes):
        browser.hear(server)
print(server.text, meera.text == arjun.text == server.text)  # Hello world! True
