class ChatServer:
    def __init__(self):
        self.devices = {}  # user -> list of device ids
        self.online = set()  # devices with an open connection
        self.waiting = {}  # device -> messages kept until it connects (encrypted)
        self.seen = set()  # message ids already accepted, so a resend isn't a second message
        self.inbox = {}  # device -> what it has received (stands in for the phone)
        self.receipts = []  # (message id, "delivered" or "read"), back to the sender

    def register(self, user, device):
        self.devices.setdefault(user, []).append(device)
        self.inbox[device] = []

    def send(self, msg_id, to, text):
        """Accept a message; the return value is the first tick."""
        if msg_id in self.seen:
            return "got it"  # a resend after a lost "got it": same answer, nothing new
        self.seen.add(msg_id)
        for device in self.devices[to]:  # one copy per device (client fan-out)
            self.waiting.setdefault(device, []).append((msg_id, text))
        self.flush(to)
        return "got it"

    def connect(self, device):
        self.online.add(device)
        for user, devices in self.devices.items():
            if device in devices:
                self.flush(user)

    def disconnect(self, device):
        self.online.discard(device)

    def flush(self, user):
        """Push what is waiting to devices that are online, then forget it."""
        for device in self.devices[user]:
            if device not in self.online:
                continue
            for msg_id, text in self.waiting.pop(device, []):
                self.inbox[device].append(text)
                if (msg_id, "delivered") not in self.receipts:
                    self.receipts.append((msg_id, "delivered"))  # any device counts

    def read(self, msg_id):
        self.receipts.append((msg_id, "read"))

    def ticks(self, msg_id):
        if (msg_id, "read") in self.receipts:
            return "blue"
        if (msg_id, "delivered") in self.receipts:
            return "two"
        return "one" if msg_id in self.seen else "clock"


server = ChatServer()
server.register("ravi", "ravi-phone")
server.register("ravi", "ravi-laptop")
server.send("m1", "ravi", "Hi")  # Ravi is offline: kept for him
print(server.ticks("m1"))  # one
server.send("m1", "ravi", "Hi")  # the "got it" was lost, so Asha's phone resends
server.connect("ravi-phone")
print(server.inbox["ravi-phone"], server.ticks("m1"))  # ['Hi'] two, not twice
print(len(server.waiting["ravi-laptop"]))  # 1: the laptop's copy waits for it
