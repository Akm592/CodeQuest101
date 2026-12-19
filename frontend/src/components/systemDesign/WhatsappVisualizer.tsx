// Case study: Design WhatsApp. How one message gets from Asha to Ravi: its
// size, the keys set up at install, one message hop by hop, four failures to
// handle yourself, groups and photos, the reconnect storm, what is known about
// the design, and how to tell it in an interview.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { whatsappGuide, whatsappGuideStepFor } from "../../lib/guides/systemDesignGuides";
import { buildChatWalk, type Scenario, SCENARIOS } from "../../lib/sysdesign/whatsapp";
import { C } from "../ml/colors";
import { SectionTitle } from "../ml/mathBlocks";
import { type Resource, Resources } from "../ml/Resources";
import { ConceptFigures } from "../ml/shared";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import { whatsappFigures } from "./figures/whatsappFigures";
import { DataTable, Note } from "./upi/parts";
import BreakIt from "./whatsapp/BreakIt";
import Groups from "./whatsapp/Groups";
import MessageFlow from "./whatsapp/MessageFlow";
import ReconnectStorm from "./whatsapp/ReconnectStorm";
import ScaleOfWhatsapp from "./whatsapp/ScaleOfWhatsapp";

const JUMPS: [string, string][] = [
  ["#wa-size-title", "How big it is"],
  ["#wa-see-title", "What the server sees"],
  ["#wa-flow-title", "One message"],
  ["#wa-break-title", "Break it yourself"],
  ["#wa-group-title", "Groups and photos"],
  ["#wa-storm-title", "Reconnect storm"],
  ["#wa-scale-title", "At scale"],
  ["#wa-interview-title", "In the interview"],
  ["#wa-res-title", "Resources"],
  ["#wa-guide", "Summary and code"],
];

const KEYS: [string, string, string][] = [
  ["Identity key", "Made when the app is installed; it stays the same.", "Proves which device this is"],
  ["Signed pre key", "Signed by the identity key and replaced from time to time.", "Lets a sender start a chat while you're offline"],
  ["One-time pre keys", "A batch, each used once and then deleted from the server.", "Adds a one-off secret to a new chat's first message"],
];

const SEES: [string, string][] = [
  ["Who a message is for, and when", "It has to, to deliver it."],
  ["Which of your devices are online", "So it knows where to push."],
  ["Every device's public keys", "Public keys are meant to be shared; the private halves never leave the phone."],
];

const CANT: [string, string][] = [
  ["What the message says", "Each message has its own key, made on the phones and never sent to the server."],
  ["Your photos and videos", "Stored encrypted; the key travels inside the locked message."],
  ["Old messages, even with today's keys", "Keys change with every message, so stealing a phone's keys later doesn't unlock the past."],
];

const KNOWN = [
  "Chat servers written in Erlang, a language built for telephone switches, running on FreeBSD. (2014)",
  "About 1 million connections per chat server, with room left for busy moments. (2014)",
  "Most data split 32 ways by hashing, with one process in charge of each record, so nothing waits on locks. (2014)",
  "Waiting messages held in memory first: about half are read within a minute, so most never reach disk. (2014)",
  "Servers send to each other without waiting for replies, and keep separate queues, so one slow server can't stall the rest. (2014)",
  "Delivered messages are deleted; undelivered ones are kept, encrypted, for up to 30 days. (Privacy policy)",
  "A recent talk by a WhatsApp engineer describes a cluster of more than 40,000 servers. (Date not given)",
];

const PROPOSED = [
  "A registry of which chat server each device is connected to, updated on every connect, so any server can find Ravi's.",
  "Waiting messages stored per device and split across machines by user, with consistent hashing.",
  "Phones that reconnect after a random wait to any healthy server, never all to one.",
  "A push notification through Apple or Google to wake a phone that has gone to sleep.",
  "Photos and videos in object storage behind a CDN; chat servers carry only the pointers.",
];

const PLAN: [string, string][] = [
  ["0–5", "Agree on the scope: one-to-one and group chat, ticks, offline delivery, photos. Leave calls and statuses out unless asked."],
  ["5–10", "Estimate: 100 billion messages a day is about 1.2 million a second on average. Size for the peak, and for sending out, which is about twice what comes in."],
  ["10–20", "Open connections to chat servers, and one message's path with its ticks."],
  ["20–30", "Delivery: store before the first tick, resend with the same ID, keep a queue per offline device, delete after delivery. Spend the most time here."],
  ["30–38", "Groups and media: sender keys, server fan-out, photos in a blob store."],
  ["38–45", "Scaling and failure: split by user, find a user's server, reconnect with random waits, several devices per person."],
];

const RESOURCES: Resource[] = [
  {
    title: "WhatsApp Encryption Overview",
    source: "WhatsApp (version 10, October 2026)",
    url: "https://www.whatsapp.com/security/WhatsApp-Security-Whitepaper.pdf",
    kind: "paper",
    note: "The keys made at install, client fan-out, sender keys for groups, how photos are encrypted, and the encrypted connection to the server.",
  },
  {
    title: "WhatsApp Privacy Policy",
    source: "WhatsApp",
    url: "https://www.whatsapp.com/legal/privacy-policy",
    kind: "docs",
    note: "Where the 30 days come from: undelivered messages are kept encrypted for up to 30 days, delivered ones are deleted.",
  },
  {
    title: "How to check read receipts",
    source: "WhatsApp Help Center",
    url: "https://faq.whatsapp.com/665923838265756/?locale=en_US",
    kind: "docs",
    note: "What the clock, one tick, two ticks and blue ticks mean, including the rules for groups.",
  },
  {
    title: "How WhatsApp enables multi-device capability",
    source: "Meta Engineering (July 2021)",
    url: "https://engineering.fb.com/2021/07/14/security/whatsapp-multi-device/",
    kind: "docs",
    note: "Why the phone stopped being the only source of truth, and how each device got its own keys.",
  },
  {
    title: "1 million is so 2011",
    source: "WhatsApp blog (January 2012)",
    url: "https://blog.whatsapp.com/1-million-is-so-2011",
    kind: "docs",
    note: "Over 2 million connections on one server, with the machine's settings.",
  },
  {
    title: "How WhatsApp grew to nearly 500 million users, 11,000 cores and 70 million messages a second",
    source: "High Scalability (March 2014)",
    url: "https://highscalability.com/how-whatsapp-grew-to-nearly-500-million-users-11000-cores-an/",
    kind: "docs",
    note: "A detailed write-up of Rick Reed's 2014 talk: the 2014 numbers on this page, the techniques, and the February 2014 outage.",
  },
  {
    title: "Scaling to millions of simultaneous connections",
    source: "Rick Reed, Erlang Factory (2012)",
    url: "https://www.erlang-factory.com/upload/presentations/558/efsf2012-whatsapp-scaling.pdf",
    kind: "paper",
    note: "The slides behind the 2-million-connection server: what was tuned in FreeBSD and Erlang, and why.",
  },
  {
    title: "RPC in WhatsApp",
    source: "Code BEAM America",
    url: "https://codebeamamerica.com/talks/rpc-in-whatsapp/",
    kind: "video",
    note: "A WhatsApp engineer on running a cluster of more than 40,000 Erlang servers.",
  },
  {
    title: "WhatsApp is now delivering roughly 100 billion messages a day",
    source: "TechCrunch (October 2020)",
    url: "https://techcrunch.com/2020/10/29/whatsapp-is-now-delivering-roughly-100-billion-messages-a-day/",
    kind: "docs",
    note: "The last daily message count Meta gave.",
  },
];

const WhatsappVisualizer: React.FC = () => {
  const steps = React.useMemo(() => buildChatWalk(), []);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 1800 });
  const [scenario, setScenario] = React.useState<Scenario>(SCENARIOS[0]);
  const [pick, setPick] = React.useState<string | null>(null);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={whatsappFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      <ScaleOfWhatsapp />

      <section aria-labelledby="wa-see-title" className="space-y-4">
        <SectionTitle id="wa-see-title" kicker="Before the first message" title="What the server can and can't see">
          <p>WhatsApp's servers deliver every message, yet can't read any of them. The trick is set up when the app is installed.</p>
        </SectionTitle>
        <DataTable caption="Keys each device uploads when the app is installed" head={["Key", "What it is", "What it's for"]} rows={KEYS.map(([key, what, why]) => [
          key,
          <React.Fragment key="what">
            {what}
            <span className="mt-1 block text-muted-foreground sm:hidden">{why}.</span>
          </React.Fragment>,
          why,
        ])} lastFrom="sm" />
        <div className="grid gap-3 md:grid-cols-2">
          {(
            [
              ["The server can see", SEES, C.amber],
              ["The server can't see", CANT, C.green],
            ] as const
          ).map(([title, items, color]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-2.5 p-4 sm:p-5">
              <h3 className="font-semibold" style={{ color }}>
                {title}
              </h3>
              <ul className="space-y-2 text-sm leading-relaxed">
                {items.map(([what, why]) => (
                  <li key={what}>
                    <span className="font-semibold text-foreground">{what}.</span> <span className="text-muted-foreground">{why}</span>
                  </li>
                ))}
              </ul>
            </Surface>
          ))}
        </div>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          The connection to the chat server is encrypted too, with its own lock (the Noise protocol), so someone watching the network can't tell who you are. Only the public half of each
          phone's login key is stored on the server, so a stolen user database would hold no private login secrets.
        </p>
      </section>

      <MessageFlow player={player} />

      <BreakIt
        scenario={scenario}
        pick={pick}
        onScenario={(s) => {
          setScenario(s);
          setPick(null);
        }}
        onPick={setPick}
      />

      <Groups />

      <ReconnectStorm />

      <section aria-labelledby="wa-scale-title" className="space-y-4">
        <SectionTitle id="wa-scale-title" kicker="At scale" title="What it takes to run this">
          <p>WhatsApp's design is only partly public, and most server details are from 2014. This section keeps what is known apart from what we would suggest.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-2">
          {(
            [
              ["What is known", "Published", KNOWN, C.green],
              ["A design you could propose", "Our suggestion, not published", PROPOSED, C.amber],
            ] as const
          ).map(([title, tag, items, color]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-2.5 p-4 sm:p-5">
              <p className="inline-block rounded-full border px-2.5 py-0.5 text-xs" style={{ color, borderColor: color }}>
                {tag}
              </p>
              <h3 className="font-semibold text-foreground">{title}</h3>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground marker:text-muted-foreground">
                {items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </Surface>
          ))}
        </div>
      </section>

      <section aria-labelledby="wa-interview-title" className="space-y-4">
        <SectionTitle id="wa-interview-title" kicker="Say it out loud" title="“Design WhatsApp” in 45 minutes">
          <p>
            The short version: keep a connection open to every phone, store a message until each device has its own copy, then delete it. Resend with the same ID, and only show a tick once it is
            true.
          </p>
        </SectionTitle>
        <DataTable caption="A 45-minute interview plan" head={["Minutes", "Cover"]} rows={PLAN} />
        <h3 className="font-semibold text-foreground">Answers that cost marks</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Note title="“Store every message in a database”">WhatsApp deletes a message once it's delivered. The history lives on the phones.</Note>
          <Note title="“The phone asks for new messages every few seconds”">Billions of phones polling would swamp any servers. Keep a connection open and push.</Note>
          <Note title="“One tick means delivered”">One tick means the server has it. Delivered is two.</Note>
          <Note title="“The server decrypts and re-encrypts”">It never has the keys to.</Note>
        </div>
      </section>

      <Resources id="wa-res-title" items={RESOURCES} />

      <div id="wa-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={whatsappGuide} activeStageId={player.current ? whatsappGuideStepFor(player.current) : null} />
      </div>
    </div>
  );
};

export default WhatsappVisualizer;
