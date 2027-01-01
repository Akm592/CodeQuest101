// Build a certificate chain, pick a date, and see whether the major browsers accept it.

import { ArrowDown } from "lucide-react";
import * as React from "react";

import { type Chain, checkChain, KEY_TYPES } from "../../lib/crypto/certChain";
import { C } from "../ml/colors";
import { Segmented } from "../ml/shared";
import { Surface } from "../ui/surface";

const DATES = [
  { value: "2027-01-01", label: "1 Jan 2027" },
  { value: "2027-03-14", label: "14 Mar" },
  { value: "2027-03-15", label: "15 Mar" },
];
const KEYS = KEY_TYPES.map((k) => ({ value: k, label: k }));

const CERTS = [
  { id: "root", label: "Root CA", note: "Built into the browser" },
  { id: "intermediate", label: "Intermediate CA", note: "Signs certificates for websites" },
  { id: "site", label: "Your website", note: "The certificate on your server" },
] as const;

export default function CertChainCheck() {
  const [date, setDate] = React.useState("2027-03-15");
  const [chain, setChain] = React.useState<Chain>({ root: "P-384", intermediate: "P-256", site: "P-256", publicCa: true });
  const result = checkChain(chain, date);
  const color = result.accepted ? C.green : C.red;

  return (
    <Surface variant="card" radius="2xl" className="my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <p className="font-semibold text-foreground">Does the P-256 rule block this website?</p>
      <ol>
        {CERTS.map((c, i) => {
          const blocked = c.id !== "site" && result.blockedBy.includes(c.id);
          return (
            <li key={c.id}>
              {i > 0 && <ArrowDown className="mx-auto my-1 h-4 w-4 text-muted-foreground" aria-label="signs" />}
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-ink/[0.03] p-3"
                style={blocked ? { borderColor: C.red } : undefined}
              >
                <div>
                  <p className="text-sm font-semibold text-foreground">{c.label}</p>
                  <p className="text-xs text-muted-foreground">{c.note}</p>
                </div>
                <Segmented label={`${c.label} key`} value={chain[c.id]} options={KEYS} onChange={(k) => setChain({ ...chain, [c.id]: k })} />
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-4">
        <Segmented label="Date" value={date} options={DATES} onChange={setDate} />
        <Segmented
          label="Who runs the CA?"
          value={chain.publicCa ? "public" : "private"}
          options={[
            { value: "public", label: "Public CA" },
            { value: "private", label: "My company" },
          ]}
          onChange={(v) => setChain({ ...chain, publicCa: v === "public" })}
        />
      </div>
      <div className="rounded-xl border-l-4 bg-ink/[0.04] p-4" style={{ borderColor: color }} aria-live="polite">
        <p className="font-semibold text-foreground">{result.title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{result.detail}</p>
      </div>
      <p className="text-xs text-muted-foreground">This models one announced rule. It isn&apos;t a full certificate check and can&apos;t promise that a browser will accept a site. Windows drops P-256 roots earlier, on 23 February.</p>
    </Surface>
  );
}
