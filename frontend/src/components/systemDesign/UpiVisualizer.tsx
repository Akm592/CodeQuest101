// Case study: Design UPI. The first System Design page about one real system.
// Its size, who does what, one payment message by message, five failures to
// handle yourself, how stuck money is found, the retry storm, settlement, what
// is known about the design, and how to tell it in an interview.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { upiGuide, upiGuideStepFor } from "../../lib/guides/systemDesignGuides";
import { type ActionId, average, BANKS, buildUpiWalk, countIndian, PAID, PEAK, type Scenario, SCENARIOS, settle } from "../../lib/sysdesign/upi";
import { C } from "../ml/colors";
import { SectionTitle } from "../ml/mathBlocks";
import { type Resource, Resources } from "../ml/Resources";
import { ConceptFigures, Stat } from "../ml/shared";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import { upiFigures } from "./figures/upiFigures";
import BreakIt from "./upi/BreakIt";
import { DataTable, Note } from "./upi/parts";
import PaymentFlow from "./upi/PaymentFlow";
import RetryStorm from "./upi/RetryStorm";
import ScaleOfUpi from "./upi/ScaleOfUpi";

const JUMPS: [string, string][] = [
  ["#upi-size-title", "How big it is"],
  ["#upi-who-title", "Who does what"],
  ["#upi-setup-title", "Phone and PIN"],
  ["#upi-flow-title", "One payment"],
  ["#upi-break-title", "Break it yourself"],
  ["#upi-fix-title", "Stuck money"],
  ["#upi-storm-title", "Retry storm"],
  ["#upi-settle-title", "Settlement"],
  ["#upi-scale-title", "At scale"],
  ["#upi-interview-title", "In the interview"],
  ["#upi-res-title", "Resources"],
  ["#upi-guide", "Summary and code"],
];

const ROLES: [string, string, string][] = [
  ["Payer app", "The screen Asha uses, connected through a partner bank (the PSP). Confirms that it is Asha's phone.", "Never sees the PIN"],
  ["UPI switch", "Run by NPCI. Routes messages, orders the debit and the credit, records the result.", "Never holds the money"],
  ["Payee app", "Its partner bank knows which account ravi@bank points to.", "Asha never sees Ravi's account number"],
  ["Asha's bank", "Checks the PIN and takes the money out. UPI calls it the remitter bank.", "The only one that can approve the debit"],
  ["Ravi's bank", "Puts the money in. UPI calls it the beneficiary bank.", "Is paid by Asha's bank later"],
  ["RBI", "India's central bank. Holds the banks' settlement accounts.", "Where money between banks really moves"],
];

const PIN_PATH: [string, string, string][] = [
  ["Typed into NPCI's own keypad", "It's a component inside the app. The app can't read it.", C.teal],
  ["Encrypted on the phone", "The payment's details are mixed in, which helps stop reuse.", C.teal],
  ["Re-encrypted at NPCI", "Opened, then locked again for Asha's bank.", C.amber],
  ["Checked by Asha's bank", "The only place it is compared.", C.green],
];

const KNOWN = [
  "Several data centres all serve traffic at once.",
  "Every message gets a quick “got it”; the real answer comes as a separate message.",
  "The switch can turn away payments for a bank that is struggling.",
  "Events stream through Kafka to fraud checks and reports.",
  "UPI LITE keeps small payments off the bank's core system: the money sits in one account at the bank, with the balance mirrored on the phone.",
  "Payment data must be stored only in India.",
];

const PROPOSED = [
  "Switch servers that hold no state, so any of them can take any message.",
  "Payment records split across databases by payment ID.",
  "Each payment stays in one data centre from start to finish.",
  "A separate pool of connections per bank, so a slow one can't use them all.",
  "Balances strictly correct; history and notifications may lag.",
];

const PLAN: [string, string][] = [
  ["0–5", "Ask which system is meant: the switch, a partner bank or an app. Agree on the goal: never lose or create money."],
  ["5–10", "Estimate: about 824 million payments a day, 24,000 a second at peak."],
  ["10–20", "The five parties and the ten messages."],
  ["20–32", "Failures: timeouts, reversal, waiting, repeated IDs, reconciliation. Spend the most time here."],
  ["32–40", "Scaling: several live sites, one pool per bank, limits on status checks."],
  ["40–45", "Settlement, the PIN and UPI LITE."],
];

const RESOURCES: Resource[] = [
  {
    title: "UPI Consolidated Circular v1.0",
    source: "NPCI (September 2026)",
    url: "https://www.npci.org.in/uploads/UPI_Consolidated_Circular_f9c023a0ef.pdf",
    kind: "docs",
    note: "The current rules in one place: time limits, status checks, settlement, returns and disputes.",
  },
  {
    title: "UPI product statistics",
    source: "NPCI",
    url: "https://www.npci.org.in/product/upi/product-statistics",
    kind: "docs",
    note: "Payments, value and banks connected, month by month. The November 2026 figures on this page come from here.",
  },
  {
    title: "UPI completes 10 years",
    source: "Ministry of Finance, PIB (September 2026)",
    url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2302657",
    kind: "docs",
    note: "The official ten-year review: yearly volume and value, shops against people, and UPI's share of the world's real-time payments.",
  },
  {
    title: "UPI user guide for banks",
    source: "Oracle Banking Payments",
    url: "https://docs.oracle.com/en/industries/financial-services/banking-payments/14.8.3.0.0/inuug/india-unified-payment-interface-upi-user-guide.pdf",
    kind: "docs",
    note: "The message names (ReqPay, RespPay and the rest) as a bank's own software sees them.",
  },
  {
    title: "UPI runs on a 100% open-source stack",
    source: "AIM, on NPCI's KubeCon India 2026 talk",
    url: "https://analyticsindiamag.com/ai-features/upi-runs-on-a-100-open-source-stack-now-npci-is-open-sourcing-its-own-innovations",
    kind: "docs",
    note: "Where the peak of 24,000 payments and 240,000 requests a second comes from, and what NPCI has said about its data centres.",
  },
  {
    title: "Security Analysis of Unified Payments Interface",
    source: "Kumar et al., USENIX Security 2020",
    url: "https://www.usenix.org/system/files/sec20-kumar.pdf",
    kind: "paper",
    note: "How researchers got past the first version's phone check, and what UPI 2.0 changed.",
  },
  {
    title: "Deadlines for failed payments",
    source: "Reserve Bank of India",
    url: "https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13807&Mode=0",
    kind: "docs",
    note: "The rule behind T+1, T+5 and ₹100 a day.",
  },
  {
    title: "What went wrong on 12 April 2025",
    source: "Outlook Money",
    url: "https://www.outlookmoney.com/banking/upi-outage-attributed-to-surge-in-api-calls-from-banks-says-npci",
    kind: "docs",
    note: "NPCI's explanation of the outage: a flood of status checks from banks.",
  },
  {
    title: "Demystifying TStore",
    source: "PhonePe Engineering",
    url: "https://tech.phonepe.com/demystifying-tstore-the-backbone-of-billions-of-transactions-at-phonepe/",
    kind: "docs",
    note: "How one UPI app stores its payment history: Kafka as the log, then HBase. A good answer if the question is “design the app”.",
  },
];

const cr = (n: number) => `₹${n} cr`;

const UpiVisualizer: React.FC = () => {
  const steps = React.useMemo(() => buildUpiWalk(), []);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 1800 });
  const [scenario, setScenario] = React.useState<Scenario>(SCENARIOS[3]);
  const [action, setAction] = React.useState<ActionId | null>(null);
  const nets = React.useMemo(() => settle(PAID), []);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={upiFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      <ScaleOfUpi />

      <section aria-labelledby="upi-who-title" className="space-y-4">
        <SectionTitle id="upi-who-title" kicker="The cast" title="Who does what">
          <p>Five parties take part in a payment, and a sixth settles up afterwards. One bank can play several of these roles at once.</p>
        </SectionTitle>
        <DataTable caption="The parties in a UPI payment" head={["Who", "Job", "Worth knowing"]} rows={ROLES.map(([who, job, know]) => [
          who,
          <React.Fragment key="job">
            {job}
            <span className="mt-1 block text-muted-foreground sm:hidden">{know}.</span>
          </React.Fragment>,
          know,
        ])} lastFrom="sm" />
      </section>

      <section aria-labelledby="upi-setup-title" className="space-y-4">
        <SectionTitle id="upi-setup-title" kicker="Before the first payment" title="A phone and a PIN">
          <p>Two separate proofs: this is Asha's phone, and this is Asha.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-3">
          <Note title="1. Tie the phone to the number">The app sends an encrypted SMS from the SIM. The phone itself becomes the first login factor.</Note>
          <Note title="2. Find the account">The app asks the bank, through UPI, for accounts linked to that number.</Note>
          <Note title="3. Set a PIN">Verified with a debit card, an Aadhaar OTP or an Aadhaar face check. It is the second factor. Fingerprint or face can now stand in for it.</Note>
        </div>
        <Surface variant="card" radius="2xl" className="space-y-3 p-4 sm:p-5">
          <h3 className="font-semibold text-foreground">Where the PIN goes</h3>
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {PIN_PATH.map(([title, body, color], i) => (
              <li key={title} className="rounded-xl border border-ink/[0.06] bg-well/20 p-3 text-sm leading-relaxed text-foreground">
                <span className="block font-semibold" style={{ color }}>
                  {i + 1}. {title}
                </span>
                {body}
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">So the PIN is hidden from the app, but it is not end-to-end encrypted past NPCI. Many articles get this wrong.</p>
        </Surface>
      </section>

      <PaymentFlow player={player} />

      <BreakIt
        scenario={scenario}
        action={action}
        onScenario={(s) => {
          setScenario(s);
          setAction(null);
        }}
        onAction={setAction}
      />

      <section aria-labelledby="upi-fix-title" className="space-y-4">
        <SectionTitle id="upi-fix-title" kicker="Cleaning up" title="How stuck money gets found">
          <p>Waiting only works if somebody follows up. There are four safety nets.</p>
        </SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Note title="Automatic follow-up" tag="in real time">UPI asks the bank again. The bank confirms the credit, or the money goes back.</Note>
          <Note title="A return" tag="if the credit can't be made">Ravi's bank can't put the money in the account, so it sends it back.</Note>
          <Note title="Daily reconciliation" tag="from the next day">Every bank compares its records with the switch's files and fixes what's left.</Note>
          <Note title="A legal deadline" tag="RBI rule">One day for people, five for shops. From then on the bank owes the customer ₹100 a day.</Note>
        </div>
        <Surface variant="card" radius="2xl" className="p-4 text-sm leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground">What makes retrying safe:</span> every payment carries one ID. If the same message arrives twice, the second is recognised and refused (code
          U01, duplicate), so nobody is debited or credited twice.
        </Surface>
      </section>

      <RetryStorm />

      <section aria-labelledby="upi-settle-title" className="space-y-4">
        <SectionTitle id="upi-settle-title" kicker="Behind the scenes" title="The banks settle later">
          <p>Ravi's money shows up in seconds, but Ravi's bank hasn't been paid yet. NPCI adds up the payments in rounds, 10 a day, and only the difference moves.</p>
        </SectionTitle>
        <DataTable
          caption="What four banks' customers sent and received, and what each bank settles"
          head={["Bank", "Sent", "Received", "Settles at RBI"]}
          rows={nets.rows.map((r, i) => [
            BANKS[i],
            cr(r.sent),
            cr(r.received),
            <span key="net" className="font-semibold" style={{ color: r.net < 0 ? C.amber : C.green }}>
              {r.net < 0 ? "pays" : "gets"} {cr(Math.abs(r.net))}
            </span>,
          ])}
        />
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Made-up numbers, in crore. ₹{nets.gross} crore of payments settle with ₹{nets.moved} crore actually moving. The cost is a small risk: between rounds a bank could fail before it pays. So what
          each bank may owe is capped, and a shared guarantee covers a default.
        </p>
      </section>

      <section aria-labelledby="upi-scale-title" className="space-y-4">
        <SectionTitle id="upi-scale-title" kicker="At scale" title="What it takes to run this">
          <p>UPI's internal design is only partly public. This section keeps what is known apart from what we would suggest.</p>
        </SectionTitle>
        <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat label="Payments a second, all-day average" value={countIndian(average("second").payments)} />
          <Stat label="Payments a second, peak" value={PEAK.paymentsPerS.toLocaleString("en-US")} />
          <Stat label="API requests a second, peak" value={PEAK.requestsPerS.toLocaleString("en-US")} />
          <Stat label="99% handled inside the switch within" value={`${PEAK.p99Ms} ms`} />
        </dl>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Two estimates worth making out loud. The peak is about {(PEAK.paymentsPerS / average("second").payments).toFixed(1)} times the all-day average, so plan for the peak. And{" "}
          {PEAK.requestsPerS / PEAK.paymentsPerS} requests for each payment fits the ten messages above, though real traffic also includes balance and status checks.
        </p>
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

      <section aria-labelledby="upi-interview-title" className="space-y-4">
        <SectionTitle id="upi-interview-title" kicker="Say it out loud" title="“Design UPI” in 45 minutes">
          <p>
            The short version: look up the receiver, debit, then credit. If the credit is refused, undo the debit. If nobody answers, wait and find out, because guessing can create or lose money.
          </p>
        </SectionTitle>
        <DataTable caption="A 45-minute interview plan" head={["Minutes", "Cover"]} rows={PLAN} />
        <h3 className="font-semibold text-foreground">Answers that cost marks</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Note title="“Use two-phase commit”">Every bank would hold locks while it waits for the slowest one.</Note>
          <Note title="“It timed out, so it failed”">The money may already have moved. Find out first.</Note>
          <Note title="“UPI holds the money”">It passes messages and works out who owes what.</Note>
          <Note title="“The app checks the PIN”">Only the payer's bank does.</Note>
        </div>
      </section>

      <Resources id="upi-res-title" items={RESOURCES} />

      <div id="upi-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={upiGuide} activeStageId={player.current ? upiGuideStepFor(player.current) : null} />
      </div>
    </div>
  );
};

export default UpiVisualizer;
