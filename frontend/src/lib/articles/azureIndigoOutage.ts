import type { Article } from "./types";

// Every factual claim here was checked against a source listed at the end.
// Microsoft's times are in UTC in its review. Here they are in Indian time.

export const azureIndigoOutage: Article = {
  slug: "microsoft-azure-outage-indigo-flights-december-2026",
  title: "The Microsoft security scan that cancelled 287 IndiGo flights",
  seoTitle: "Microsoft Outage: Why IndiGo Cancelled 287 Flights",
  description: "On 13 December 2026, a Microsoft security scan broke part of its own cloud, and IndiGo's check-in went with it. What happened that night, and why it spread.",
  published: "2027-01-02",
  readMinutes: 5,
  tags: ["Cloud", "System design"],
  related: [
    { label: "How load balancing works", to: "/visualize/loadBalancing" },
    { label: "System design playground", to: "/visualize/playground" },
  ],
  blocks: [
    {
      type: "md",
      text: `*As reported by 2 January 2027.*

At 11:46 pm on 13 December 2026, IndiGo's booking and check-in systems began to fail. Passengers couldn't check in. Travel agents couldn't search for a flight. At airports, staff picked up pens and wrote boarding passes by hand.

The next day, **287 flights were cancelled and 51,264 passengers were affected**.

It wasn't the weather, and Microsoft found no sign of a hacker. The trouble had begun 56 minutes earlier, inside Microsoft's own data centres. And what set it off was a **security scan**, run by Microsoft itself.

## How can a cloud fault stop you boarding a plane?

A boarding pass looks simple. But to print one, the airline's computer has to look up your booking, your seat and your flight. For IndiGo, that question travels down a long chain:

1. **The check-in counter** asks IndiGo's booking system.
2. **The booking system** is made by another company, Navitaire.
3. **Navitaire's system** runs on Azure, the computers Microsoft rents out.
4. **Azure** keeps its data on storage servers.

On 13 December, part of step 4 broke. Everything above it was left asking questions that nobody could answer.

## The scan that went wrong

This is how Microsoft's own review explains it. Every server in Azure has a small caretaker program, called the Host Agent. It looks after the server's health. If the caretaker stops, Azure plays safe: it takes that server offline until it's proved healthy, to protect the data on it.

It's a sensible rule. But the caretaker had a hidden bug, there since it was first made.

That night, Microsoft was running a security scan on its own servers. The scan woke the bug, and caretakers began to stop. Then the safety rule did exactly what it was built to do. It took those servers offline, even though the data on them was safe.

So **one safety measure set off another**, and together they knocked out part of the service they were there to protect.

## Why did it spread so far?

Microsoft normally sends out changes slowly, a few places at a time, so that a mistake is caught early. But the scan didn't change anything on the servers. It only looked. So it wasn't treated as a change, and it skipped the slow, careful path.

The result: **57 regions** felt some impact. In each one, no more than 10% of the storage servers were affected. That was still enough.

Here's the idea behind the slow path:`,
    },
    { type: "embed", id: "stagedRollout" },
    {
      type: "md",
      text: `Going in stages isn't enough by itself. You also have to wait long enough to notice that something is wrong. On the real night, it took Microsoft almost two hours to suspect the caretaker program.

## The night, hour by hour

| Indian time | What happened |
| --- | --- |
| **10:50 pm** | Azure storage servers begin to fail |
| **11:46 pm** | IndiGo's systems begin to fail |
| **11:55 pm** | The scan ends, but some servers fail later |
| **12:30 am** | IndiGo has switched on its backup check-in |
| **12:45 am** | Microsoft suspects the caretaker program |
| **1:41 am** | A repair works on a few servers |
| **About 6 am** | IndiGo's systems are back, says the aviation ministry |
| **10:00 am** | Over 99.9% of the blocked data can be reached again |
| **5:25 pm** | Azure storage is fully back |

## IndiGo had a backup. Why wasn't it enough?

Here's the painful part. Just **four days earlier**, on 10 December, India's aviation regulator had advised every airline to have a backup ready for an IT failure.

IndiGo did have one, and it was on by 12:30 am. But moving flight data and the airline's own rules onto it reportedly took three to four hours. **A spare tyre only helps if there's already air in it.**

Flight data firm Cirium says only about 25% of IndiGo's flights left on time on 14 December, against about 76% the day before. By the 15th, officials said, it was about 91%.

**One puzzle remains.** Air India, Akasa and others kept flying, although Akasa and Air India Express are reported to use Azure too. Navitaire says some of its airlines in other parts of the world were hit. We found no public explanation of why IndiGo was the only one in India. Our guess is that luck played a part, since only some servers in each region failed.

## Did banks stop too?

Not because of this, as far as we can find. Kotak Mahindra Bank did go down that same night, for about 19 hours. But its trouble began at around 10:30 pm, about 20 minutes **before** Azure's, and the bank blamed suspicious activity in its cloud systems. Nobody has shown a link. Our article on [December's bank incidents](/articles/indian-bank-cyber-attacks-december-2026) has more.

Many people are thinking of a different night.

## Haven't we seen this before?

In July 2024, flights, banks and hospitals across the world were hit on the same day. That also gets called "the Microsoft outage", but Microsoft didn't cause it.

| | July 2024 | December 2026 |
| --- | --- | --- |
| **Whose mistake?** | CrowdStrike, a security company | Microsoft |
| **What set it off?** | An update to security software | A security scan |
| **What broke?** | About 8.5 million Windows computers | Some storage servers in 57 Azure regions |
| **Indian banks** | 10 banks and finance companies had minor trouble | None that we could link to it |
| **The fix afterwards** | Send updates out in stages | Send scans out in stages |

**Both times, the tool that caused the trouble was there to keep us safe. And both times, the lesson was to go slowly.**

If a video tells you CrowdStrike has just grounded the world's flights again, check the date. Fact-checkers found an old 2024 news report going round with at least 13 different dates added to it.

## What should change?

- **Treat a check like a change.** If it touches every server, start with a few. Microsoft says it now does this for its scans. The full repair of the bug is due around April 2027.
- **Keep the backup loaded.** One that needs hours of filling isn't ready.
- **Don't stop at "move it to India".** After the outage, the government met airlines to look at relying less on servers abroad. That may give India more control. But an Indian system can have a hidden bug too. The bigger question is whether one mistake can reach everything at once.

## If it happens to your flight

1. **Check the flight's status before you leave home.**
2. **Keep your booking number somewhere that works offline,** such as a screenshot.
3. **If it's cancelled, you can choose.** In December, IndiGo passengers were offered another flight or a full refund.

There's no sign that anyone attacked IndiGo that night. Microsoft ran a scan that changed nothing, so it wasn't treated as risky. And because it wasn't treated as risky, it didn't start small.

## Sources

- The cause and Microsoft's timeline: [Microsoft's review, incident YG6T-SK8](https://azure.status.microsoft/en-us/status/history/)
- Flights, passengers and the 10 December advice: [Ministry of Civil Aviation](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2349270)
- IndiGo's night, its backup and Navitaire's account: [Hindustan Times report, via KhanList](https://khanlist.com/story/indigo-operations-back-to-normal-after-microsoft-azure-70915ae2), [Republic World](https://www.republicworld.com/india/indigo-back-to-normal-after-microsoft-azure-outage-grounds-280-flights-what-caused-the-disruption-2026-12-16-143425)
- On-time flights, and Navitaire's move to Azure: [Skift](https://skift.com/2026/12/14/nearly-300-cancellations-show-indias-biggest-airline-is-only-as-reliable-as-its-cloud/)
- Airlines that kept flying: [Straits Times report, via KhanList](https://khanlist.com/story/indian-flyers-want-more-airline-options-as-disruptions-66e9b316), [Outlook India](https://www.outlookindia.com/national/column-indigos-azure-crisis-and-the-challenge-of-aviation-preparedness)
- Kotak: [DT Next](https://www.dtnext.in/news/business/suspicious-cloud-activity-causes-19-hour-kotak-outage)
- July 2024: [CrowdStrike's analysis](https://crowdstrike.com/wp-content/uploads/2024/08/Channel-File-291-Incident-Root-Cause-Analysis-08.06.2024.pdf), [TechCrunch](https://techcrunch.com/2024/07/20/microsoft-says-8-5m-windows-devices-were-affected-by-crowdstrike-outage/), [Reserve Bank's statement](https://www.newsonair.gov.in/global-services-from-airlines-to-healthcare-slowly-recovering-after-massive-it-outage-world-over/)
- The recycled video: [Fact Crescendo](https://english.factcrescendo.com/2026/12/31/crowdstrike-microsoft-outage-flights-cancelled-2024-video-false)
- The government's review: [Windows Forum](https://windowsforum.com/news/india-reviews-airline-it-resilience-after-azure-outage-disrupts-indigo-flights.457290/)`,
    },
  ],
};
