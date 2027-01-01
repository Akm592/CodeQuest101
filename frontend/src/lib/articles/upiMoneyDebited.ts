import type { Article } from "./types";

// Every factual claim here was checked against a source listed at the end.

export const upiMoneyDebited: Article = {
  slug: "upi-payment-failed-money-debited",
  title: "UPI payment failed but money debited? What is really happening",
  seoTitle: "UPI Payment Failed but Money Debited? Here's Why",
  description:
    "Your UPI payment is stuck and the money is gone. See where it went, why the system waits instead of refunding at once, and when the bank must pay you ₹100 a day.",
  published: "2026-12-31",
  readMinutes: 7,
  tags: ["System Design", "Payments"],
  related: [
    { label: "UPI system design", to: "/visualize/upi" },
    { label: "System design playground", to: "/visualize/playground" },
    { label: "Practice design problems", to: "/visualize/designProblems" },
  ],
  blocks: [
    {
      type: "md",
      text: `You scan a QR code, enter your PIN, and the app spins. Your bank texts to say ₹500 has gone. The shopkeeper says nothing has arrived.

**The short answer:** your bank took the money, but the UPI system hasn't had a clear answer about whether the other bank received it. It is finding out before it moves anything else. If the money can't be delivered, it has to come back: by the next day for a transfer to a person, and within five days for a payment to a shop.

Why can't it just refund you on the spot? Because that could create money out of nothing. The reason is one of the most useful ideas in system design, and you can try it for yourself below.

## Do this first

1. **Check your bank balance or statement**, not just the app's screen. The two can disagree for a while.
2. **Don't pay again straight away.** The first payment may still go through. If the shop can't wait, pay in cash or agree what happens if both arrive.
3. **Save the transaction ID** from the payment's details page.
4. **Raise a complaint inside the UPI app**, from that same payment. NPCI requires payment apps to offer this.

Never share your PIN or an OTP to "get a refund". A refund doesn't need either.

## One payment is really two

A UPI payment feels like one action. Behind it are two separate changes at two separate banks:

- **Debit:** your bank takes ₹500 out of your account.
- **Credit:** the other bank puts ₹500 into theirs.

NPCI's UPI switch sits between them and passes the messages. It never holds the money. It asks for the debit first, because money taken too early can be given back, while money given too early may already be spent.

So there is always a short gap when the money has left you and reached nobody. Normally it closes before you notice. A stuck payment is that gap staying open.

## The hard part: silence

Suppose the debit worked, and the switch asks the second bank to credit ₹500. There are three possible outcomes:

- **"Done."** Everyone is happy.
- **"No, that account is closed."** Also easy. The switch knows the credit didn't happen, so it undoes the debit.
- **Nothing at all.** The time limit passes with no reply.

The third one is the problem. Perhaps the request never arrived. Perhaps the bank credited the money and only its *reply* was lost. From the outside, both look exactly the same.

You are the switch now. Start with **Credit: no reply**, try each choice, and watch the total. It should always be ₹2,300.`,
    },
    { type: "embed", id: "upiBreakIt" },
    {
      type: "md",
      text: `## A timeout is not a failure

If you refund on silence and the credit had in fact worked, both people have the ₹500. If you call it failed and walk away, the ₹500 may be gone. Waiting is the only choice that is right in both cases.

If the other bank stays silent even after the switch has asked again, UPI marks the payment as **deemed approved**. In plain words: "we think it went through, but we still have to confirm it". The banks' records then decide. Either the credit is confirmed, or the money goes back.

The same trap appears whenever one computer calls another over a network: placing an order, booking a seat, charging a card. **No reply means "unknown", not "no".** Treating the two as the same is how customers get charged twice.

## Why asking twice is safe

To find out what happened, the system has to ask again, and asking again must never move the money again. The trick is an ID. Every payment carries one, and a bank that sees the same ID a second time recognises it as a repeat instead of a new payment.

Engineers call this **idempotency**: doing it twice has the same effect as doing it once. Here it is in a few lines of Python:

\`\`\`python
def credit_once(pay_id, account, amount):
    # Seen before? Repeat the answer.
    if pay_id in done:
        return done[pay_id]
    done[pay_id] = credit(account, amount)
    return done[pay_id]
\`\`\`

A real bank must also make sure the credit and the record of it are saved together. Otherwise a crash between the two brings the problem straight back.

## When asking too much breaks everything

If one check is good, are a thousand better? On 12 April 2025, India found out. Some banks sent a flood of status checks, including checks on payments from earlier days, without waiting for replies. NPCI said success rates fell to about 50% for nearly two hours, then sat near 80% for three more.

Today NPCI's rules let a payment app's bank send at most **three** status checks for a payment, with a wait of at least **60 seconds** before the first. Compare the two approaches:`,
    },
    { type: "embed", id: "upiRetryStorm" },
    {
      type: "md",
      text: `This is called a **retry storm**. Every client is behaving sensibly on its own, and together they keep a struggling system down. The usual cures are to wait before retrying, wait longer each time, and give up after a few tries.

## When you must get your money back

The Reserve Bank of India sets the deadlines. It reissued them on 24 December 2026 in a new set of customer protection directions, which replaced the 2019 circular that many guides still quote. The UPI deadlines are the same:

- **Paying a person:** if the money can't be credited, it must be reversed by **T + 1**, the day after the payment.
- **Paying a shop:** if the shop never got confirmation, it must be reversed within **T + 5**.
- **After that:** you are owed **₹100 for each day** of delay.

**T** is the calendar date of the payment. The compensation should arrive **without you asking**. The rules cover payments within India that failed for a reason that wasn't your doing, so sending money to the wrong person isn't covered.

If the complaint in your app goes nowhere, NPCI's order is: the app's partner bank, then your own bank, then NPCI. Once the deadline has passed without a fix, you can also complain to the RBI Ombudsman.

## If you are asked this in an interview

"Design a payment system" is a common system design question, and this is the part that separates good answers:

- Debit first, then credit. If the credit is **refused**, undo the debit.
- If the credit **times out**, mark it pending and find out. Don't guess.
- Give every payment one ID, so repeated messages are harmless.
- Limit retries, so that recovery doesn't become the next outage.
- Compare records between banks every day, to catch whatever slipped through.

The [UPI system design page](/visualize/upi) walks through all ten messages of a payment, and how banks settle with each other afterwards.

## In short

- A stuck payment is usually a debit that worked and a credit nobody has confirmed.
- The system waits because an instant refund could pay out the same money twice.
- Transfers must be reversed by the next day and shop payments within five days. After that, you are owed ₹100 a day.
- In any system: **a timeout means "unknown", not "failed".**

This article explains how the system works. It isn't legal or financial advice.

## Sources

- Reserve Bank of India, [Digital Payments – Customer Protection Directions, 2026](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13807&Mode=0) (24 December 2026): deadlines, compensation and complaints
- NPCI, [UPI Consolidated Circular](https://www.npci.org.in/uploads/UPI_Consolidated_Circular_f9c023a0ef.pdf) (September 2026): status-check limits and in-app complaints
- NPCI, [UPI operating circular 45](https://www.npci.org.in/PDF/npci/upi/circular/2018/UPI%20OC%2045%20-%20Solutions%20to%20reduce%20deemed%20approved%20transaction.pdf) (2018): how a payment becomes "deemed approved"
- NPCI, [UPI dispute redressal mechanism](https://npci.org.in/what-we-do/upi/dispute-redressal-mechanism)
- Outlook Money, [NPCI's explanation of the 12 April 2025 outage](https://www.outlookmoney.com/banking/upi-outage-attributed-to-surge-in-api-calls-from-banks-says-npci)`,
    },
  ],
};
