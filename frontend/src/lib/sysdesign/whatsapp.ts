// The WhatsApp case study's model: one "Hi" from Asha to Ravi, message by
// message, with the ticks Asha sees and the copies the server holds; four
// failures and what each choice does to the message; group fan-out with and
// without sender keys; the reconnect storm; and the published figures.
// Everything the page claims is computed or checked here.

import type { BaseStep } from "../algorithms/types";

// ---------------------------------------------------------------------------
// One message, twelve hops

/** The five boxes, left to right. Ravi uses WhatsApp on a phone and a laptop. */
export const LANES = ["Asha's phone", "Asha's chat server", "Ravi's chat server", "Ravi's phone", "Ravi's laptop"] as const;
export type Lane = 0 | 1 | 2 | 3 | 4;

/** What Asha sees next to the message: a clock, one grey tick, two grey, two blue. */
export type Ticks = "clock" | "one" | "two" | "blue";

/** The stages in the guide under the page. */
export type ChatPhase = "keys" | "send" | "route" | "deliver" | "receipt" | "wait" | "retry";

export interface ChatHop {
  from: Lane;
  to: Lane;
  /** Short words on the arrow. */
  label: string;
  title: string;
  why: string;
  phase: ChatPhase;
}

/** Ravi's devices: each gets its own encrypted copy. */
export const DEVICES = 2;

export const HOPS: ChatHop[] = [
  { from: 0, to: 1, label: "Ravi's keys?", phase: "keys", title: "Asha's phone asks for Ravi's keys", why: "Only the first time Asha writes to Ravi. The server keeps every device's public keys, uploaded when the app was installed." },
  { from: 1, to: 0, label: "2 devices, keys", phase: "keys", title: "The server lists Ravi's devices", why: "Ravi has a phone and a laptop, each with its own keys. Asha's phone can now lock messages for both, even if Ravi is offline." },
  { from: 0, to: 1, label: "“Hi”, for phone", phase: "send", title: "A locked copy for Ravi's phone", why: "Encrypted on Asha's phone with a key only Ravi's phone has. The server passes along bytes it can't read." },
  { from: 0, to: 1, label: "“Hi”, for laptop", phase: "send", title: "A second copy, for the laptop", why: "One copy per device, each locked separately. WhatsApp calls this client fan-out. Asha's own other devices get a copy too." },
  { from: 1, to: 0, label: "Got it", phase: "send", title: "One grey tick", why: "The server has the message. It holds both copies until each device has its own." },
  { from: 1, to: 2, label: "For Ravi", phase: "route", title: "Find the server Ravi is connected to", why: "Asha and Ravi are connected to different chat servers, so the message is passed across to Ravi's." },
  { from: 2, to: 3, label: "“Hi”", phase: "deliver", title: "Pushed to Ravi's phone", why: "Ravi's phone keeps a connection open, so the message arrives at once. The phone confirms it, and the server deletes that copy." },
  { from: 2, to: 4, label: "“Hi”", phase: "deliver", title: "And to the laptop", why: "The laptop confirms too. The server now holds nothing: delivered messages are deleted." },
  { from: 3, to: 2, label: "Delivered", phase: "receipt", title: "Ravi's phone reports delivery", why: "A receipt is a tiny message of its own, sent back the way the message came." },
  { from: 2, to: 0, label: "Delivered", phase: "receipt", title: "Two grey ticks", why: "Delivered to Ravi's phone or any of his linked devices. Not read yet." },
  { from: 3, to: 2, label: "Read", phase: "receipt", title: "Ravi opens the chat", why: "His phone sends a read receipt, unless Ravi has turned read receipts off." },
  { from: 2, to: 0, label: "Read", phase: "receipt", title: "Two blue ticks", why: "Twelve hops for one “Hi”. The words were never readable anywhere but the two ends." },
];

export interface ChatStep extends BaseStep {
  phase: ChatPhase;
  /** How many hops have been made, 1 to 12. */
  sent: number;
  ticks: Ticks;
  /** Copies of the message the servers are holding for Ravi's devices. */
  stored: number;
  /** Ravi's devices that have the message. */
  delivered: number;
}

export function buildChatWalk(): ChatStep[] {
  let ticks: Ticks = "clock";
  let stored = 0;
  let delivered = 0;
  return HOPS.map((h, i) => {
    if (h.phase === "send" && h.label.startsWith("“Hi”")) stored += 1;
    if (h.label === "Got it") ticks = "one";
    if (h.phase === "deliver") {
      stored -= 1;
      delivered += 1;
    }
    if (h.to === 0 && h.label === "Delivered") ticks = "two";
    if (h.to === 0 && h.label === "Read") ticks = "blue";
    return { phase: h.phase, sent: i + 1, ticks, stored, delivered, explanation: `${h.title}. ${h.why}`, ...(i === HOPS.length - 1 && { done: true }) };
  });
}

export const TICK_TEXT: Record<Ticks, string> = {
  clock: "Not sent yet",
  one: "Sent: the server has it",
  two: "Delivered to a device",
  blue: "Read",
};

// ---------------------------------------------------------------------------
// Break it yourself

/** good: Ravi gets it exactly once and Asha's ticks tell the truth. meh: nothing lost, but someone is worse off. bad: lost, doubled, or a tick that lies. */
export type Verdict = "good" | "meh" | "bad";

export interface World {
  /** What had really happened, which the side choosing can't see. */
  name: string;
  /** How many times Ravi sees “Hi”. */
  copies: number;
  /** Whether Asha's ticks end up matching what really happened. */
  honest: boolean;
  verdict: Verdict;
  text: string;
}

export interface Choice {
  id: string;
  name: string;
  detail: string;
}

export interface HandlingStep extends BaseStep {
  phase: ChatPhase;
}

export interface Scenario {
  id: string;
  name: string;
  /** Who decides: the phone or the server. */
  you: string;
  what: string;
  know: string;
  choices: Choice[];
  right: string;
  worlds: Record<string, World[]>;
  /** Whether WhatsApp has published this behaviour, or it is the standard design for any chat system. */
  source: "published" | "standard";
  handling: HandlingStep[];
}

const w = (name: string, copies: number, honest: boolean, verdict: Verdict, text: string): World => ({ name, copies, honest, verdict, text });

export const SCENARIOS: Scenario[] = [
  {
    id: "offline",
    name: "Ravi is offline",
    you: "the chat server",
    what: "Ravi's phone is switched off for six hours. You have Asha's message.",
    know: "Nobody can take it from you until Ravi connects again.",
    choices: [
      { id: "drop", name: "Drop it", detail: "Ravi isn't there" },
      { id: "keep", name: "Keep it until he's back", detail: "Encrypted, for a while" },
      { id: "push", name: "Keep sending it", detail: "Every second, until it lands" },
    ],
    right: "keep",
    worlds: {
      drop: [w("Ravi comes back after six hours", 0, false, "bad", "Lost, though Asha saw one tick")],
      keep: [w("Ravi comes back after six hours", 1, true, "good", "Delivered when he connects; Asha's second tick appears then")],
      push: [w("Ravi comes back after six hours", 1, true, "meh", "Delivered, after 21,600 tries at a phone that was off")],
    },
    source: "published",
    handling: [
      { phase: "send", explanation: "Asha gets one tick: the server has the message." },
      { phase: "wait", explanation: "It waits on the server, still encrypted, for up to 30 days. After that it is deleted." },
      { phase: "deliver", explanation: "When Ravi's phone connects again, everything that waited is sent, and the copy is deleted." },
      { phase: "receipt", explanation: "The delivery receipt reaches Asha, and her second tick appears.", done: true },
    ],
  },
  {
    id: "lost-ack",
    name: "No “got it”",
    you: "Asha's phone",
    what: "Asha's phone sent “Hi”, then the network dropped before the server's “got it” came back. A clock shows.",
    know: "The server may or may not have the message.",
    choices: [
      { id: "fail", name: "Show it failed", detail: "Let Asha try again" },
      { id: "new", name: "Send it again", detail: "As a new message" },
      { id: "same", name: "Send it again, same ID", detail: "The ID it had the first time" },
    ],
    right: "same",
    worlds: {
      fail: [w("If the server got it", 1, false, "meh", "Ravi has it, but Asha is told it failed and types it again"), w("If it didn't", 0, true, "meh", "Nothing lost, but Asha has to notice and resend it herself")],
      new: [w("If the server got it", 2, true, "bad", "Ravi sees “Hi” twice"), w("If it didn't", 1, true, "good", "Delivered once")],
      same: [w("If the server got it", 1, true, "good", "The server recognises the ID and drops the copy"), w("If it didn't", 1, true, "good", "Delivered once")],
    },
    source: "standard",
    handling: [
      { phase: "retry", explanation: "The phone keeps the message and shows a clock." },
      { phase: "retry", explanation: "When the connection is back, it sends the message again with the same ID." },
      { phase: "send", explanation: "A copy the server already has is recognised by its ID and not delivered twice. The tick appears.", done: true },
    ],
  },
  {
    id: "crash",
    name: "Server crashes",
    you: "the chat server",
    what: "Ravi's chat server has the message, then crashes before Ravi gets it.",
    know: "Ravi's phone will reconnect to another server. When did you tell Asha you had it?",
    choices: [
      { id: "memory", name: "Tick once it's in memory", detail: "Fastest" },
      { id: "disk", name: "Tick once it's stored safely", detail: "Written where a crash can't wipe it" },
      { id: "delivered", name: "Tick only when Ravi has it", detail: "Safest-sounding" },
    ],
    right: "disk",
    worlds: {
      memory: [w("The server crashes", 0, false, "bad", "Lost, and Asha's tick said it was safe")],
      disk: [w("The server crashes", 1, true, "good", "Ravi's new server finds it in storage and delivers it")],
      delivered: [w("The server crashes", 1, false, "meh", "Nothing lost, but one tick now means delivered, so Asha sees a clock whenever Ravi is offline")],
    },
    source: "standard",
    handling: [
      { phase: "send", explanation: "The first tick is sent only once the message is stored somewhere that survives a crash." },
      { phase: "route", explanation: "Ravi's phone reconnects to another chat server." },
      { phase: "deliver", explanation: "That server reads what is waiting for Ravi and delivers it.", done: true },
    ],
  },
  {
    id: "laptop-off",
    name: "Laptop shut",
    you: "the chat server",
    what: "Ravi's phone is online, but his laptop has been shut for two days.",
    know: "The phone has its copy. The laptop's copy is waiting with you.",
    choices: [
      { id: "any", name: "Two ticks when any device has it", detail: "The phone counts" },
      { id: "all", name: "Two ticks when every device has it", detail: "Wait for the laptop" },
      { id: "relay", name: "One copy; the phone passes it on", detail: "The laptop mirrors the phone" },
    ],
    right: "any",
    worlds: {
      any: [w("Ravi reads it on his phone", 1, true, "good", "Two ticks at once; the laptop gets its own copy when it wakes")],
      all: [w("Ravi reads it on his phone", 1, false, "meh", "Ravi has read it, but Asha sees one tick for two days")],
      relay: [w("Ravi reads it on his phone", 1, true, "meh", "Works, but the laptop only updates while the phone is online: the design WhatsApp replaced in 2021")],
    },
    source: "published",
    handling: [
      { phase: "deliver", explanation: "Each device has its own keys and gets its own copy, so the phone's copy arrives at once." },
      { phase: "receipt", explanation: "Two ticks mean delivered to Ravi's phone or any linked device, so Asha sees them now." },
      { phase: "wait", explanation: "The laptop's copy waits on the server and is delivered when the laptop connects.", done: true },
    ],
  },
];

// ---------------------------------------------------------------------------
// Groups: one copy per device, or a sender key

export const GROUP_MAX = 1024;

export interface FanOut {
  /** Copies Asha's phone uploads for one message. */
  fromPhone: number;
  /** Copies the server sends out. */
  fromServer: number;
  /** One-time cost: sender keys handed to every device, once per sender (and again after anyone leaves). */
  setup: number;
}

/** Messages for one text to a group of `members` (Asha included), each with `devices` devices. */
export function fanOut(members: number, devices: number, senderKey: boolean): FanOut {
  const others = (members - 1) * devices + (devices - 1); // everyone else's devices, plus Asha's own others
  return senderKey ? { fromPhone: 1, fromServer: others, setup: others } : { fromPhone: others, fromServer: others, setup: 0 };
}

/** Megabytes Asha's phone uploads to send one photo of `mb` to the group. */
export function photoUpload(members: number, devices: number, mb: number, blobStore: boolean): number {
  return blobStore ? mb : mb * fanOut(members, devices, false).fromPhone;
}

// ---------------------------------------------------------------------------
// The reconnect storm

/**
 * A model, not WhatsApp's numbers: 20 million phones lose their connection at
 * once and all try to log back in. The servers can finish CAPACITY logins a
 * second; past that, extra attempts still cost work, so fewer finish.
 */
export const STORM = { phones: 20_000_000, capacity: 250_000, seconds: 600, retryS: 5, firstWaitS: 2, maxWaitS: 120 };
export type StormMode = "fixed" | "backoff";

/** Logins finished when `attempts` arrive in one second. Above capacity, overload wastes work. */
export function served(attempts: number): number {
  const c = STORM.capacity;
  return attempts <= c ? attempts : (c * c) / attempts;
}

/**
 * Second by second: attempts and logins finished. "fixed": everyone tries at
 * once, then every 5 seconds. "backoff": the first try is spread over 2
 * seconds, and each failure doubles the wait (up to 2 minutes), picked at
 * random within it, so retries spread out. Computed as expected values.
 */
export function stormRun(mode: StormMode) {
  const n = STORM.seconds;
  const due = new Float64Array(n + 1);
  const firstWindow = mode === "fixed" ? 1 : STORM.firstWaitS;
  for (let t = 0; t < firstWindow; t++) due[t] += STORM.phones / firstWindow;
  const attempts: number[] = [];
  const done: number[] = [];
  let connected = 0;
  // Phones due to try in each second, kept apart by how many times they have failed.
  const dueByFails: Map<number, Float64Array> = new Map([[0, due]]);
  for (let t = 0; t < n; t++) {
    let tryNow = 0;
    for (const arr of dueByFails.values()) tryNow += arr[t];
    const ok = served(tryNow);
    const share = tryNow > 0 ? ok / tryNow : 0;
    connected += ok;
    attempts.push(tryNow);
    done.push(connected);
    for (const [fails, arr] of [...dueByFails.entries()]) {
      const failed = arr[t] * (1 - share);
      if (failed <= 0) continue;
      if (mode === "fixed") {
        if (t + STORM.retryS <= n) arr[t + STORM.retryS] += failed;
        continue;
      }
      const wait = Math.min(STORM.maxWaitS, STORM.firstWaitS * 2 ** (fails + 1));
      let next = dueByFails.get(fails + 1);
      if (!next) {
        next = new Float64Array(n + 1);
        dueByFails.set(fails + 1, next);
      }
      for (let k = 1; k <= wait && t + k <= n; k++) next[t + k] += failed / wait;
    }
  }
  const total = attempts.reduce((a, b) => a + b, 0);
  const back99 = done.findIndex((d) => d >= STORM.phones * 0.99);
  return { attempts, done, total, peak: Math.max(...attempts), back99: back99 < 0 ? null : back99 };
}

// ---------------------------------------------------------------------------
// Published figures

/** Meta: monthly users (Q1 2025 earnings call) and daily users (January 2026). */
export const USERS = { monthly: 3e9, daily: 2e9 };
/** The last official daily message count: Meta, October 2020. */
export const MESSAGES_PER_DAY = 100e9;
/** DataReportal, Digital 2025: an estimate, not a WhatsApp figure. */
export const INDIA_USERS = 535.8e6;

/** From Rick Reed's 2014 talk, as reported by High Scalability (31 March 2014). */
export const IN_2014 = {
  monthlyUsers: 465e6,
  inPerDay: 19e9,
  outPerDay: 40e9,
  peakInPerS: 342_000,
  peakOutPerS: 712_000,
  peakConnections: 147e6,
  peakLoginsPerS: 230_000,
  servers: 550,
  chatServers: 150,
  cores: 11_000,
  connectionsPerServer: 1e6,
  /** About half of messages were read within this many seconds. */
  halfReadWithinS: 60,
  outageMin: 210,
};

/** WhatsApp's own blog, January 2012: open connections on one server. */
export const ONE_SERVER_2012 = 2_277_845;

const SECONDS = { second: 1, minute: 60, hour: 3600, day: 86_400 } as const;
export type Span = keyof typeof SECONDS;

/** Average messages in a span of time, from the 100-billion-a-day figure. */
export const perSpan = (span: Span) => (MESSAGES_PER_DAY * SECONDS[span]) / SECONDS.day;

/** 1,157,407 → "1.2 million"; 6.9e10 → "69 billion"; 4,200 → "4,200". */
export function short(n: number): string {
  if (n >= 1e9) return `${Number((n / 1e9).toFixed(n >= 1e10 ? 0 : 1))} billion`;
  if (n >= 1e6) return `${Number((n / 1e6).toFixed(n >= 1e7 ? 0 : 1))} million`;
  return Math.round(n).toLocaleString("en-US");
}
