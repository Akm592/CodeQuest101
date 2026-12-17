// The UPI case study's model: one ₹500 payment message by message, five ways it
// can break and what each decision does to the money, the status-check storm,
// net settlement between banks, and the published volume figures.
// Everything the page claims about money is computed or checked here.

import type { BaseStep } from "../algorithms/types";

// ---------------------------------------------------------------------------
// One payment, ten messages

export const AMOUNT = 500;
export const START = { asha: 2000, ravi: 300 };
/** All the money in this small world. Any other total means a bug in the rules. */
export const TOTAL = START.asha + START.ravi;

/** The five boxes, left to right: the payer's side, the switch, the payee's side. */
export const LANES = ["Asha's bank", "Payer app", "UPI switch", "Payee app", "Ravi's bank"] as const;
export type Lane = 0 | 1 | 2 | 3 | 4;

/** The stages in the guide under the page. */
export type UpiPhase = "lookup" | "debit" | "credit" | "tell" | "reverse" | "wait";

export interface UpiMessage {
  from: Lane;
  to: Lane;
  /** Short words on the arrow. */
  label: string;
  /** The message's real name in UPI. */
  name: string;
  title: string;
  why: string;
  phase: UpiPhase;
}

export const MESSAGES: UpiMessage[] = [
  { from: 1, to: 2, label: "Pay Ravi ₹500", name: "ReqPay", phase: "lookup", title: "Asha's app asks to pay", why: "Asha has entered the PIN, so the request carries it, encrypted, with the amount and one ID for the whole payment." },
  { from: 2, to: 3, label: "Who is this?", name: "ReqAuthDetails", phase: "lookup", title: "Who is ravi@bank?", why: "A UPI ID hides the account number. The part after @ tells the switch which partner bank to ask." },
  { from: 3, to: 2, label: "Account found", name: "RespAuthDetails", phase: "lookup", title: "Ravi's side answers", why: "The switch now knows Ravi's account and bank. No money has moved yet." },
  { from: 2, to: 0, label: "Debit ₹500, with PIN", name: "ReqPay (DEBIT)", phase: "debit", title: "Debit first", why: "Money taken too early can be given back. Money given too early may be gone." },
  { from: 0, to: 2, label: "Debited", name: "RespPay", phase: "debit", title: "Asha's bank checks the PIN and debits", why: "₹500 has left Asha's account and Ravi doesn't have it yet. If anything breaks now, someone must fix it." },
  { from: 2, to: 4, label: "Credit ₹500", name: "ReqPay (CREDIT)", phase: "credit", title: "Now credit Ravi", why: "The bank has 15 seconds to answer. This is the riskiest moment in the whole flow." },
  { from: 4, to: 2, label: "Credited", name: "RespPay", phase: "credit", title: "Ravi has the money", why: "Both halves are done, and nothing is in between any more." },
  { from: 2, to: 1, label: "Success", name: "RespPay", phase: "tell", title: "Asha's app shows the tick", why: "Only now, when both banks have said yes." },
  { from: 2, to: 3, label: "Ravi was paid", name: "ReqTxnConfirmation", phase: "tell", title: "Tell Ravi's app", why: "This lets the shop's phone or speaker announce the payment." },
  { from: 3, to: 2, label: "Noted", name: "RespTxnConfirmation", phase: "tell", title: "Finished", why: "Ten messages for one payment. The banks settle up with each other later." },
];

export interface UpiStep extends BaseStep {
  phase: UpiPhase;
  /** How many messages have been sent, 1 to 10. */
  sent: number;
  asha: number;
  ravi: number;
  /** Taken from Asha, not yet given to Ravi. */
  between: number;
}

export function buildUpiWalk(): UpiStep[] {
  let { asha, ravi } = START;
  let between = 0;
  return MESSAGES.map((m, i) => {
    if (m.label === "Debited") {
      asha -= AMOUNT;
      between += AMOUNT;
    }
    if (m.label === "Credited") {
      between -= AMOUNT;
      ravi += AMOUNT;
    }
    return { phase: m.phase, sent: i + 1, asha, ravi, between, explanation: `${m.title}. ${m.why}`, ...(i === MESSAGES.length - 1 && { done: true }) };
  });
}

// ---------------------------------------------------------------------------
// Break it yourself

export type ActionId = "fail" | "reverse" | "wait";

export const ACTIONS: { id: ActionId; name: string; detail: string }[] = [
  { id: "fail", name: "Mark it failed", detail: "Tell Asha it didn't work" },
  { id: "reverse", name: "Give the money back", detail: "Send a reversal to Asha's bank" },
  { id: "wait", name: "Wait and find out", detail: "Mark it pending, ask again later" },
];

/** good: right and complete. meh: no money lost or made, but someone is worse off. bad: money created or gone. */
export type Verdict = "good" | "meh" | "bad";

export interface World {
  /** What had really happened at the bank, which the switch can't see. */
  name: string;
  asha: number;
  ravi: number;
  verdict: Verdict;
  text: string;
}

export interface HandlingStep extends BaseStep {
  phase: UpiPhase;
}

export interface Scenario {
  id: string;
  name: string;
  what: string;
  know: string;
  right: ActionId;
  worlds: Record<ActionId, World[]>;
  /** What UPI really does, in order. */
  handling: HandlingStep[];
}

const A = START.asha;
const R = START.ravi;
const world = (name: string, asha: number, ravi: number, verdict: Verdict, text: string): World => ({ name, asha, ravi, verdict, text });
const lost = (name: string) => world(name, A - AMOUNT, R, "bad", "₹500 has vanished");

export const SCENARIOS: Scenario[] = [
  {
    id: "debit-refused",
    name: "Debit refused",
    what: "Asha's bank says no: wrong PIN, or not enough money.",
    know: "You know exactly what happened. Nothing moved.",
    right: "fail",
    worlds: {
      fail: [world("Nothing was debited", A, R, "good", "Correct: nothing moved")],
      reverse: [world("Nothing was debited", A, R, "meh", "Harmless, but there was nothing to give back")],
      wait: [world("Nothing was debited", A, R, "meh", "No harm, but Asha waits for an answer you already have")],
    },
    handling: [
      { phase: "debit", explanation: "Asha's bank answers with a clear no." },
      { phase: "tell", explanation: "There is nothing to undo, so the app shows the payment as failed.", done: true },
    ],
  },
  {
    id: "debit-timeout",
    name: "Debit: no reply",
    what: "You asked Asha's bank to debit ₹500. 15 seconds pass. Nothing.",
    know: "Asha may or may not have been debited. Ravi has not been credited.",
    right: "reverse",
    worlds: {
      fail: [lost("If the debit went through"), world("If it didn't", A, R, "good", "Correct: nothing moved")],
      reverse: [world("If the debit went through", A, R, "good", "Correct: ₹500 returned"), world("If it didn't", A, R, "good", "Correct: nothing to undo, so the bank ignores it")],
      wait: [world("If the debit went through", A - AMOUNT, R, "bad", "Asha is ₹500 down while you wait"), world("If it didn't", A, R, "meh", "No harm, but Asha is left waiting")],
    },
    handling: [
      { phase: "debit", explanation: "After 15 seconds the switch treats the payment as failed. It never asks Ravi's bank to credit." },
      { phase: "reverse", explanation: "It sends a debit reversal, in case the money did leave Asha's account." },
      { phase: "tell", explanation: "The app shows the payment as failed.", done: true },
    ],
  },
  {
    id: "credit-refused",
    name: "Credit refused",
    what: "Asha was debited. Ravi's bank says no: the account is closed.",
    know: "You know exactly where you are. Only the debit happened.",
    right: "reverse",
    worlds: {
      fail: [lost("Debited, not credited")],
      reverse: [world("Debited, not credited", A, R, "good", "Correct: ₹500 returned")],
      wait: [world("Debited, not credited", A - AMOUNT, R, "bad", "Asha is ₹500 down, and you already know the answer")],
    },
    handling: [
      { phase: "credit", explanation: "Ravi's bank answers with a clear no, so undoing the debit is safe." },
      { phase: "reverse", explanation: "The switch tells Asha's bank to reverse the debit." },
      { phase: "tell", explanation: "The app shows the payment as failed.", done: true },
    ],
  },
  {
    id: "credit-timeout",
    name: "Credit: no reply",
    what: "Asha was debited. You asked Ravi's bank to credit ₹500. 15 seconds pass. Nothing.",
    know: "Ravi may or may not have the money. You can't tell from here.",
    right: "wait",
    worlds: {
      fail: [world("If Ravi was credited", A - AMOUNT, R + AMOUNT, "meh", "It adds up, but Asha sees “failed” and may pay twice"), lost("If not")],
      reverse: [world("If Ravi was credited", A, R + AMOUNT, "bad", "₹500 created from nothing"), world("If not", A, R, "good", "Correct, but only by luck")],
      wait: [world("If Ravi was credited", A - AMOUNT, R + AMOUNT, "good", "Correct: confirmed as a success"), world("If not", A, R, "good", "Correct: ₹500 returned once that is known")],
    },
    handling: [
      { phase: "credit", explanation: "After 15 seconds the switch marks the payment “deemed”: the credit is unknown, which is not the same as failed." },
      { phase: "wait", explanation: "It follows up until the bank's records show what happened. Then the payment is confirmed, or the money goes back.", done: true },
    ],
  },
  {
    id: "reversal-timeout",
    name: "Reversal: no reply",
    what: "The credit was refused, so you told Asha's bank to give the money back. No reply.",
    know: "Asha may or may not have the ₹500 back.",
    right: "wait",
    worlds: {
      fail: [world("If the money went back", A, R, "good", "Correct, but only by luck"), lost("If it didn't")],
      reverse: [world("If the money went back", A + AMOUNT, R, "bad", "₹500 created, unless the bank spots the repeated ID"), world("If it didn't", A, R, "good", "Correct: ₹500 returned")],
      wait: [world("If the money went back", A, R, "good", "Correct: nothing more to do"), world("If it didn't", A, R, "good", "Correct: returned after the records are compared")],
    },
    handling: [
      { phase: "reverse", explanation: "The reversal has 10 seconds to be answered, and isn't." },
      { phase: "wait", explanation: "The payment stays pending until a follow-up, or the next day's comparison of records, settles it.", done: true },
    ],
  },
];

// ---------------------------------------------------------------------------
// The status-check storm

export const STORM = { stuck: 100_000, stuckOverS: 60, downS: 300, bucketS: 10, everyS: 5, waitS: 60, maxChecks: 3 };
export type StormMode = "forever" | "limited";

/** Status checks sent in each second, while the bank stays down. */
export function stormPerSecond(mode: StormMode): number[] {
  const out = new Array<number>(STORM.downS).fill(0);
  const perSecond = STORM.stuck / STORM.stuckOverS;
  const gap = mode === "forever" ? STORM.everyS : STORM.waitS;
  const limit = mode === "forever" ? Infinity : STORM.maxChecks;
  for (let born = 0; born < STORM.stuckOverS; born++) {
    for (let n = 1; n <= limit && born + n * gap < STORM.downS; n++) out[born + n * gap] += perSecond;
  }
  return out;
}

export function storm(mode: StormMode) {
  const s = stormPerSecond(mode);
  const buckets: number[] = [];
  for (let i = 0; i < s.length; i += STORM.bucketS) buckets.push(s.slice(i, i + STORM.bucketS).reduce((a, b) => a + b, 0) / STORM.bucketS);
  return { buckets, total: s.reduce((a, b) => a + b, 0), peak: Math.max(...s) };
}

// ---------------------------------------------------------------------------
// Net settlement (made-up figures, ₹ crore)

export const BANKS = ["Bank A", "Bank B", "Bank C", "Bank D"];
/** PAID[i][j]: what bank i's customers sent to bank j's. */
export const PAID = [
  [0, 60, 33, 27],
  [57, 0, 21, 19],
  [25, 30, 0, 5],
  [15, 20, 10, 0],
];

export function settle(paid: number[][]) {
  const rows = paid.map((row, i) => {
    const sent = row.reduce((a, b) => a + b, 0);
    const received = paid.reduce((a, r) => a + r[i], 0);
    return { sent, received, net: received - sent };
  });
  return {
    rows,
    gross: rows.reduce((a, r) => a + r.sent, 0),
    /** Cash that really moves: the sum of what the net payers owe. */
    moved: rows.reduce((a, r) => a + Math.max(0, -r.net), 0),
  };
}

// ---------------------------------------------------------------------------
// Published volume figures

/** Finance ministry, 2 Sep 2026: payments in crore, value in ₹ lakh crore. Years end in March. */
export const GROWTH = [
  { year: "FY17", crore: 1.78, value: 0.07 },
  { year: "FY18", crore: 92, value: 1 },
  { year: "FY19", crore: 535, value: 9 },
  { year: "FY20", crore: 1252, value: 21 },
  { year: "FY21", crore: 2233, value: 41 },
  { year: "FY22", crore: 4597, value: 84 },
  { year: "FY23", crore: 8375, value: 139 },
  { year: "FY24", crore: 13116, value: 200 },
  { year: "FY25", crore: 18587, value: 261 },
  { year: "FY26", crore: 24162, value: 314 },
];

/** NPCI, November 2026. */
export const LATEST = { payments: 24.715e9, rupees: 31.1291656e12, days: 30, banks: 762 };
/** NPCI talk at KubeCon India 2026. */
export const PEAK = { paymentsPerS: 24_000, requestsPerS: 240_000, p99Ms: 100 };

const SECONDS = { second: 1, minute: 60, hour: 3600, day: 86_400 } as const;
export type Span = keyof typeof SECONDS;

/** Average payments and rupees in a span of time, from November 2026's totals. */
export function average(span: Span) {
  const share = SECONDS[span] / (LATEST.days * SECONDS.day);
  return { payments: LATEST.payments * share, rupees: LATEST.rupees * share };
}

const trim = (n: number, d: number) => n.toLocaleString("en-IN", { maximumFractionDigits: d });

/** 9,535 → "9,500"; 572,106 → "5.7 lakh"; 823.8 million → "82.4 crore". */
export function countIndian(n: number): string {
  if (n >= 1e7) return `${trim(n / 1e7, n >= 1e9 ? 0 : 1)} crore`;
  if (n >= 1e5) return `${trim(n / 1e5, 1)} lakh`;
  return trim(Math.round(n / 100) * 100, 0);
}

/** Rupees, up to lakh crore (₹1 lakh crore is ₹1 trillion). */
export function rupeesIndian(n: number): string {
  if (n >= 1e12) return `₹${trim(n / 1e12, 2)} lakh crore`;
  const crore = n / 1e7;
  return `₹${trim(crore, crore < 10 ? 1 : 0)} crore`;
}

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
