import type { Article } from "./types";

// Every factual claim here was checked against a source listed at the end.

export const bankCyberattacks: Article = {
  slug: "indian-bank-cyber-attacks-december-2026",
  title: "Bank of India cyber attack: was AI behind December's banking incidents?",
  seoTitle: "Bank of India Cyber Attack: Was AI Behind It?",
  description:
    "How ₹5.22 crore left Bank of India accounts, what happened at other Indian banks in December 2026, and what the evidence really says about the role of AI.",
  published: "2027-01-01",
  readMinutes: 5,
  tags: ["Cybersecurity", "AI"],
  related: [
    { label: "How a UPI payment works", to: "/visualize/upi" },
    { label: "AI agents and tool calling", to: "/visualize/aiAgents" },
    { label: "System design playground", to: "/visualize/playground" },
  ],
  blocks: [
    {
      type: "md",
      text: `*As reported by 1 January 2027. This story is still moving.*

In December 2026, more than a dozen Indian banks reported cyber incidents. Bank of Maharashtra lost ₹92.54 crore. Bank of India customers lost ₹5.22 crore. Others switched off their apps to be safe.

Just weeks earlier, India's cyber agency had warned that criminals were using AI to steal from financial firms. **Are the two connected?**

**There is no public evidence that they are.** But the attacks hit weak spots that AI-assisted criminals are already going after.

## How ₹5.22 crore left Bank of India accounts

This is the sequence on 22 December, as the bank's police complaint and later police accounts are reported:

1. **Someone got in.** Nobody has said how. The bank later said it suspected a few customers' logins were compromised. One customer said money left while he wasn't even logged in.
2. **They tried 223 transfers.** 175 went through, from 67 customers' accounts.
3. **The security system recorded ₹1.** The amount that actually left was far larger.
4. **The payee didn't match either.** 220 of the attempts used one payee ID, yet the money reached 113 accounts at 33 banks.
5. **The alarm stayed quiet.** The system that looks for risky payments was given the ₹1 figure, so it didn't ask for more proof.
6. **Customers noticed.** Their complaints led the bank to check its records and find the mismatch.

The weak point was steps 3 to 5. An approval should be tied to one amount and one payee, like a signed cheque. If it isn't, a yes to ₹1 can become a yes to anything. Try it:`,
    },
    { type: "embed", id: "oneRupeeCheck" },
    {
      type: "md",
      text: `**Still unknown:** how the attackers got in, what customers saw on their screens, and whether everyone has been paid back. The bank paused online transfers on 24 December, and we found no announcement that they are back.

## What AI attackers are already doing

**In India.** On 4 November, CERT-In, the national cyber agency, warned about a group it calls **Crafty Falcon**. Its AI tools write attack code, adjust it to how each target responds, and can run a whole attack on their own. The group then sends money out through the victim's own payment system. CERT-In's list of victims covers lenders, fintech, payment and crypto firms. It doesn't mention banks.

**Worldwide.** Security firm Group-IB found evidence of AI-driven attacks reaching **54 financial organisations** between August and early December, against **one** in the first half of the year. "Reaching" ranges from a confirmed break-in to a stolen key, so it doesn't mean 54 thefts.

**Before December.** The Reserve Bank surveyed 26 banks and finance companies up to 26 October. About 70% had detected attempts that used AI, mostly scanning and probing. Two had lost money to deepfakes.

A person can still set the goal and pick the target. AI tools now do more of the work in between, which makes attacks faster and easier to repeat.

## Does the evidence connect AI to December?

| What was seen | What it tells us |
| --- | --- |
| **Bank of Maharashtra:** police allege the second-person approval and the one-time password were tampered with | No direct evidence of AI. CERT-In had warned about altered approvals in November, without saying AI was needed |
| **Bank of India:** ₹1 recorded in the security check | No direct evidence of AI. Crafty Falcon really sends ₹1, as a test before a bigger transfer. That's a different thing |
| **Indian Bank:** a flood of bot traffic | Ordinary automation is enough |
| **Hundreds of quick transfers** | An ordinary script is enough |

Speed alone proves nothing. In October, a Hyderabad lender reportedly lost ₹3.3 crore in 183 transfers in 87 minutes. Group-IB mentions it alongside AI-driven attacks, but its public summary only says "a program" did it.

**As of 1 January 2027, we found no public forensic evidence** linking Crafty Falcon, or any AI-assisted group, to the Bank of India or Bank of Maharashtra cases.

## How far did the damage spread?

Engineers call this the **blast radius**: when one thing breaks, how much goes down with it? The worst case changes with what you measure:`,
    },
    { type: "embed", id: "blastRadius" },
    {
      type: "md",
      text: `Shared systems spread it furthest. When Rajasthan shut down one gateway during a suspected ransomware attack, about 30 co-operative banks lost online banking together.

(ICICI Bank's New Year's Eve outage isn't part of this. The bank says it was a technical fault.)

## What banks can learn

The fixes are the same with or without AI:

- **Tie every approval** to its exact amount and payee.
- **Check changes to who can approve,** not just the payment itself.
- **Pause payouts automatically** when the pattern looks wrong. A person may be too slow.

There's more on that race in [AI in cybersecurity](/articles/ai-in-cybersecurity-attack-and-defence).

## If your money is taken

1. **Tell your bank at once,** and ask it to block further payments.
2. **Call 1930** or report at cybercrime.gov.in.
3. **Save both complaint numbers.**

For payments from 1 January 2027:

- **The bank was at fault:** you owe nothing, whenever you report it.
- **Someone else in the chain was breached,** such as a payment app: you owe nothing if you tell your bank within **5 calendar days** of the payment. After that, it depends on the bank's policy.

Older payments follow the earlier rules, which give you three working days after the bank alerts you. Report it even if you think you're too late.

No bank needs your OTP or PIN to "restore" its app.

## Sources

- December's incidents: [Marketcalls tracker](https://www.marketcalls.in/banking/december-2026-cyber-attacks-on-indian-banks.html), [DCB Bank](https://www.aninews.in/news/business/dcb-bank-detects-cyber-security-incident-says-no-financial-impact-on-customer-accounts20261231202923/), [Indian Bank](https://english.punjabkesari.com/business/indian-bank-restores-internet-banking-services-after-bot-based-cyberattacks), [Kotak](https://www.dtnext.in/news/business/suspicious-cloud-activity-causes-19-hour-kotak-outage), [ICICI](https://www.aninews.in/news/business/icici-bank-restores-digital-banking-services-after-technical-glitch-disrupts-access-on-new-years-eve20270101105440/)
- Bank of India: [Moneylife](https://www.moneylife.in/article/bank-of-india-customers-lose-522-crore-in-cyber-fraud-67-accounts-affected/82607.html), [The420](https://the420.in/rs-5-22-crore-siphoned-from-67-bank-of-india-accounts-by-bypassing-mfa-security/), [Gridinsoft on the police account](https://blog.gridinsoft.com/bank-of-india-cyber-fraud-one-rupee/), [The Tech Bag on the pause](https://www.thetechbag.com/blog/bank-of-india-online-transfers-stopped-cyber-attempt)
- Bank of Maharashtra: [PSU Connect](https://www.psuconnect.in/bank-news/bank-of-maharashtra-cyber-fraud-what-we-know-so-far/69885), [The Tech Bag](https://www.thetechbag.com/blog/bank-of-maharashtra-92-crore-theft-mahapay-1113-transfers)
- CERT-In advisories: [Crafty Falcon, 4 November](https://www.cert-in.org.in/s2cMainServlet?VLCODE=CIAD-2026-0058&pageid=PUBVLNOTES02), [altered approvals, 20 November](https://www.cert-in.org.in/s2cMainServlet?VLCODE=CIAD-2026-0062&pageid=PUBVLNOTES02)
- Group-IB: [the 54 organisations](https://www.group-ib.com/media-center/press-releases/ai-agent-financial-data-breach/), [the Hyderabad mention](https://www.group-ib.com/landing/heist-on-autopilot/)
- Hyderabad lender: [The420](https://the420.in/hyderabad-nbfc-api-cyberattack-3-crore-fraud/)
- Reserve Bank survey: [The Policy Edge](https://www.policyedge.in/p/rbi-survey-of-26-banks-and-nbfcs-finds-widespread-ai-use-and-ai-enabled-attack-attempts)
- Shared systems: [Rajasthan](https://the420.in/rajasthan-cooperative-banks-cyberattack-farmers-affected/), [C-Edge, 2024](https://www.newsonair.gov.in/npci-re-established-connectivity-with-c-edge-technologies-after-security-review-services-for-cooperative-rural-banks-restores)
- Refund rules: [Reserve Bank of India](https://rbi.org.in/scripts/notificationuser.aspx?Id=13543), [Business Standard](https://www.business-standard.com/finance/personal-finance/cyber-fraud-refund-guide-who-qualifies-under-rbi-s-2027-banking-rules-126123100345_1.html)`,
    },
  ],
};
