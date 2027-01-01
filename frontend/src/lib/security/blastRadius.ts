// How far each incident spread, measured three ways. Figures are the ones
// reported by 1 January 2027; the article lists the sources.

export type Measure = "money" | "time" | "banks";

export interface Reading {
  /** Number used for the bar. null: nobody has published one. */
  value: number | null;
  text: string;
}

export interface Incident {
  id: string;
  name: string;
  when: string;
  readings: Record<Measure, Reading>;
}

const unknown: Reading = { value: null, text: "Not reported" };

export const MEASURES: { id: Measure; label: string; question: string; lesson: string }[] = [
  {
    id: "money",
    label: "Money moved out",
    question: "How much money was sent out?",
    lesson: "Bank of Maharashtra is far ahead. These are amounts sent out, before anything was frozen or returned.",
  },
  {
    id: "time",
    label: "Time switched off",
    question: "How long were services off?",
    lesson: "Bank of India has the longest pause we found, with no restart announced. It covers transfers and new payees only. For the biggest theft, we found no reported shutdown.",
  },
  {
    id: "banks",
    label: "Banks cut off",
    question: "How many banks' customers lost a service?",
    lesson: "A system that many banks share spreads the damage furthest: about 300 banks in 2024, and about 30 in Rajasthan this December.",
  },
];

export const INCIDENTS: Incident[] = [
  {
    id: "maharashtra",
    name: "Bank of Maharashtra",
    when: "14–17 Dec 2026",
    readings: { money: { value: 92.54, text: "₹92.54 crore" }, time: unknown, banks: unknown },
  },
  {
    id: "boi",
    name: "Bank of India",
    when: "22–24 Dec 2026",
    readings: {
      money: { value: 5.22, text: "₹5.22 crore" },
      time: { value: 8, text: "8 days, no restart announced" },
      banks: { value: 1, text: "1" },
    },
  },
  {
    id: "indian",
    name: "Indian Bank",
    when: "restored 23 Dec 2026",
    readings: { money: { value: 0, text: "No loss reported" }, time: { value: 3.5, text: "3 to 4 days (website only)" }, banks: { value: 1, text: "1" } },
  },
  {
    id: "kotak",
    name: "Kotak Mahindra Bank",
    when: "13–14 Dec 2026",
    readings: { money: { value: 0, text: "No loss reported" }, time: { value: 0.8, text: "About 19 hours" }, banks: { value: 1, text: "1" } },
  },
  {
    id: "rajasthan",
    name: "Rajasthan co-operative banks",
    when: "late Dec 2026",
    readings: { money: unknown, time: { value: 2, text: "At least 2 days" }, banks: { value: 29, text: "29 or 30 (reports differ)" } },
  },
  {
    id: "cedge",
    name: "C-Edge (bank supplier)",
    when: "31 Jul 2024",
    readings: { money: unknown, time: { value: 1, text: "Back the next day" }, banks: { value: 300, text: "About 300" } },
  },
];

/** Biggest first; incidents with no published number go last. */
export const ranked = (m: Measure) => [...INCIDENTS].sort((a, b) => (b.readings[m].value ?? -1) - (a.readings[m].value ?? -1));

/** Bar length from 0 to 1. A small but real amount still gets a visible bar. */
export function share(m: Measure, value: number | null): number {
  if (!value) return 0;
  const max = Math.max(...INCIDENTS.map((i) => i.readings[m].value ?? 0));
  return Math.max(0.015, value / max);
}
