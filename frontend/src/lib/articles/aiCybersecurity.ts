import type { Article } from "./types";

// Every factual claim here was checked against a source listed at the end.

export const aiCybersecurity: Article = {
  slug: "ai-in-cybersecurity-attack-and-defence",
  title: "AI in cybersecurity: the same weapon on both sides",
  description:
    "Attackers use AI agents that act every 1.4 seconds. Defenders use AI to block floods and find bugs first. See who is ahead, and why fixing is now the hard part.",
  published: "2026-12-25",
  readMinutes: 7,
  tags: ["Cybersecurity", "AI"],
  related: [
    { label: "AI agents and tool calling", to: "/visualize/aiAgents" },
    { label: "Load balancing", to: "/visualize/loadBalancing" },
    { label: "System design playground", to: "/visualize/playground" },
  ],
  blocks: [
    {
      type: "md",
      text: `On 18 November 2025, a large part of the web stopped working. Sites behind Cloudflare, the company that shields much of the internet from attack, showed error pages for hours. Its own engineers first suspected a huge attack.

There was no attacker. A routine database change had doubled the size of a file that feeds Cloudflare's bot-detection AI. The file went over a fixed limit, and the software that handles traffic crashed. **The shield had tripped over itself.**

That day says a lot about security now. The internet leans on a few big defenders, those defenders lean on automation, and so do the people attacking them. This article looks at both sides, and at which one is ahead.

## The floods: too fast for people

The most common attack on internet infrastructure is a **DDoS** (distributed denial of service). Thousands or millions of hijacked devices send junk traffic at once, so real visitors can't get through.

- **The record:** 31.4 terabits per second, in late 2025. It lasted **35 seconds**.
- **The volume:** Cloudflare blocked 18.2 million network-level attacks between July and September 2026. That is about 8,200 an hour.
- **The surprise:** the giants are shrinking. Attacks above 1 terabit per second fell from 805 to 251 in one quarter, possibly because police broke up four large botnets. What grew was swarms of small, short attacks.

Look at the timing. Some 96% of those attacks ended within ten minutes. By the time an engineer opens the alert, it is often over. So the defence has to be automatic, and it is: Cloudflare's systems spot and block these floods with no human involved.

One caution. It is tempting to blame all this on AI, but Cloudflare's report doesn't. It points to hijacked gadgets and cheap attack-for-hire services. AI is changing a different kind of attack.

## The break-ins: AI at the keyboard

A flood blocks the door. An **intrusion** gets inside. That used to need a skilled person typing commands, reading the results and deciding what to try next.

An **AI agent** can now run that loop: a language model that uses tools, reads the output and picks its next step. Researchers at Palo Alto Networks' Unit 42 tracked more than ten such campaigns between July and September 2026. Their main finding was that **the tricks were not new. The speed was.**

The typical gap between commands fell from about 24 seconds with a person in control to about 1.4 seconds with an AI agent. See what that does to your chances of reacting in time:`,
    },
    { type: "embed", id: "speedGap" },
    {
      type: "md",
      text: `Google's threat researchers reported two more firsts in 2026:

- **In May,** they said with high confidence that criminals had used an AI model to help find and exploit a **zero-day**, a flaw the software's makers didn't know about. Google may have caught it before it was used widely.
- **In November,** they described a server that compared old and patched versions of software, wrote attacks for the difference and launched them, with **no human in the loop**.

India is a target too. On 4 November 2026, the national agency CERT-In warned banks and fintech firms about an AI-assisted group it calls Crafty Falcon. The group abuses companies' own payment systems to move money out, and it likes weekends and holidays, when fewer people are watching.

## What AI attackers get wrong

They are fast, but they aren't magic. The same reports list plenty of weaknesses:

- **They make things up.** Language models invent targets that don't exist and write attacks that don't work.
- **They are noisy.** Speed leaves a trail, which gives defenders something to detect.
- **They leave fingerprints.** Unit 42 found the AI's own reasoning left behind as comments in attack scripts.
- **People still steer.** In most cases Google saw, a human chose the target and the tools.

## The defence: find the hole first

Defenders have one advantage that attackers don't: they can read their own code, all of it, before anyone else does.

In 2026, Cloudflare pointed a security-focused AI model, Anthropic's Claude Mythos Preview, at more than fifty of its own code repositories. The model was good at joining several minor bugs into one serious attack, then proving that it worked. That is exactly what an attacker would want, which is why access to the model was restricted.

It had limits too. It raised false alarms, so Cloudflare added separate steps to check each finding. Some fixes it wrote for itself broke other code.

Google does something similar. Its Big Sleep agent hunts for flaws, and it once helped find one that attackers were about to use, so Google could cut them off first.

## The new bottleneck is fixing

So who is ahead? Finding bugs is no longer the slow part. **Fixing them is.**

Anthropic's own figures show the gap. By 2 October 2026 it had reported 6,157 flaws to the volunteers and teams behind open-source projects. As far as it knew, **516 had been fixed, about 8%**. Some maintainers asked it to slow down, because they couldn't write fixes fast enough.

Meanwhile a published fix is also a clue. Compare the old code with the new, and you can see what was broken. AI makes that comparison quick, so the time between "a fix is out" and "someone is attacking those who haven't installed it" keeps shrinking.

"Patch faster" is only half an answer. Cloudflare argues that a rushed, untested fix can cause worse trouble than the bug. It would rather build systems where **one broken part can't bring down the rest**. After November 2025, it has good reason to say so.

## What this means if you build things

You don't need an AI security team. The basics matter more now, because an automated attacker can look for every gap, everywhere, all the time.

1. **Update quickly, but not blindly.** Let security fixes for your servers install themselves, and keep a quick way to roll back. For npm or PyPI packages, use a lockfile and wait a few days before taking a new version. Poisoned releases are often caught within hours or days.
2. **Hide or lock your test servers.** Put them behind a VPN or a login. A forgotten staging site is an easy way in.
3. **Use passkeys or security keys** for admin accounts, code hosting and cloud consoles. Codes from a text or an app are far better than nothing, but a fake login page can trick you into handing them over.
4. **Keep secrets out of your code.** Leaked keys need no hacking at all. GitHub scans public repositories for them free of charge. Private ones may need a paid plan or a tool such as gitleaks. Replace any key that leaks.
5. **Limit the damage.** Give each service, and each AI agent, only the access it needs. Prefer keys that expire quickly, and cap what a payment system can send.
6. **Let machines make the first move, and keep logs.** Slow down or challenge suspicious traffic before you block it, so you don't lock out real users. Save login, cloud and payment logs, or there will be nothing for a person to review.
7. **Keep a backup that an attacker can't reach,** and practise restoring it. Rolling back your code won't bring back a wiped database.
8. **Check your own safety tools.** Set limits, test bad input, and decide what happens when they fail.

If you only have an hour, start with passkeys, secret scanning and one tested backup.

## In short

- Most floods are over before a person can react, so defence has to be automatic.
- AI hasn't given attackers many new tricks. It has made the old ones **about 17 times faster** in one measured comparison.
- The same AI finds holes for both sides. Defenders can look first, but only if they fix what they find.
- Automated defence can fail as well. The big Cloudflare outage of November 2025 had no attacker at all.

## Sources

- Cloudflare, [DDoS threat report, Q3 2026](https://blog.cloudflare.com/ddos-threat-report-2026-q3/) and [Q4 2025](https://blog.cloudflare.com/ddos-threat-report-2025-q4/): attack counts, sizes and the 31.4 Tbps record
- Cloudflare, [Outage on November 18, 2025](https://blog.cloudflare.com/18-november-2025-outage/): the cause, and why an attack was suspected
- Cloudflare, [Project Glasswing: what Mythos showed us](https://blog.cloudflare.com/cyber-frontier-models): testing AI on its own code
- Palo Alto Networks Unit 42, [Trends and tactics of agentic AI attacks](https://unit42.paloaltonetworks.com/autonomous-ai-agent-threat-campaigns/) (November 2026)
- Google Threat Intelligence, [AI and vulnerability exploitation](https://cloud.google.com/blog/topics/threat-intelligence/ai-vulnerability-exploitation-initial-access) (May 2026) and [Agentic threat activity](https://cloud.google.com/blog/topics/threat-intelligence/agentic-threat-activity-crosses-a-significant-threshold) (November 2026)
- Inc42, [CERT-In's warning to Indian financial firms](https://inc42.com/buzz/cert-in-flags-ai-driven-cyberattacks-on-indian-bfsi) (November 2026)
- Software Improvement Group, [Mythos and Project Glasswing explained](https://www.softwareimprovementgroup.com/blog/mythos-project-glasswing-security/) (October 2026): reported and fixed flaws, from Anthropic's figures
- CISA, [Phishing-resistant MFA success story](https://cisa.gov/resources-tools/resources/phishing-resistant-multi-factor-authentication-mfa-success-story-usdas-fast-identity-online-fido) and [StopRansomware guide](https://www.cisa.gov/stopransomware/ransomware-guide): why codes can be phished, and why backups should be offline and tested
- GitHub, [Secret scanning scope](https://docs.github.com/en/enterprise-cloud@latest/code-security/reference/secret-security/secret-scanning-scope): free on public repositories
- ArmorCode, [Defending against npm supply chain attacks](https://www.armorcode.com/blog/defending-against-npm-supply-chain-attacks-a-practical-guide): lockfiles and waiting before new versions`,
    },
  ],
};
