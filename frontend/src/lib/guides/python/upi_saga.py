class Refused(Exception):
    """The bank answered: no."""


class NoReply(Exception):
    """The time limit passed. The bank may or may not have done it."""


class Bank:
    def __init__(self, balance):
        self.balance = balance
        self.log = {}  # (payment id, action) -> amount, so repeats are spotted

    def apply(self, txn, action, amount):
        if (txn, action) in self.log:
            return  # the same message again: already done
        if action == "debit" and (txn, "reversal") in self.log:
            raise Refused  # a late debit, after it was cancelled
        if self.balance + amount < 0:
            raise Refused
        self.balance += amount
        self.log[txn, action] = amount

    def reverse(self, txn):
        """Give back whatever was debited. Safe to call twice, or for nothing."""
        self.apply(txn, "reversal", -self.log.get((txn, "debit"), 0))


def send(fault, action, *args):
    """Call a bank over a network that can fail."""
    if fault == "refused":
        raise Refused
    if fault == "lost":  # the request never arrived
        raise NoReply
    action(*args)
    if fault == "late":  # it worked, but the answer never came
        raise NoReply


class Switch:
    def __init__(self):
        self.status = {}

    def pay(self, txn, payer, payee, amount, debit=None, credit=None):
        """debit and credit: None, "refused", "lost" or "late"."""
        if txn in self.status:
            return self.status[txn]  # a repeat: same answer, no second payment
        try:
            send(debit, payer.apply, txn, "debit", -amount)
        except Refused:
            return self.save(txn, "FAILED")
        except NoReply:
            payer.reverse(txn)  # in case the money did leave
            return self.save(txn, "FAILED")
        try:
            send(credit, payee.apply, txn, "credit", amount)
        except Refused:
            payer.reverse(txn)
            return self.save(txn, "FAILED")
        except NoReply:
            return self.save(txn, "PENDING")  # don't guess
        return self.save(txn, "SUCCESS")

    def reconcile(self, txn, payer, payee):
        """Later, compare records and finish what is still pending."""
        if self.status[txn] != "PENDING":
            return self.status[txn]
        if (txn, "credit") in payee.log:
            return self.save(txn, "SUCCESS")
        payer.reverse(txn)
        return self.save(txn, "FAILED")

    def save(self, txn, status):
        self.status[txn] = status
        return status


asha, ravi, upi = Bank(2000), Bank(300), Switch()
print(upi.pay("T1", asha, ravi, 500, credit="late"))         # PENDING
print(upi.reconcile("T1", asha, ravi))                       # SUCCESS
print(upi.pay("T1", asha, ravi, 500))                        # SUCCESS, not paid twice
print(asha.balance, ravi.balance)                            # 1500 800
