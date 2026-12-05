// A hands-on toy RSA: choose two small primes, watch the keys appear, encrypt a word, then break it.

import { KeyRound, Lock, Unlock, Zap } from "lucide-react";
import * as React from "react";

import { decodeText, decrypt, encodeText, encrypt, factorByTrialDivision, makeKey, type RsaKey } from "../../lib/crypto/rsaToy";
import { C } from "../ml/colors";
import { Stat } from "../ml/shared";
import { Surface } from "../ui/surface";

const PRIMES = [5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97];

const PrimePicker: React.FC<{ id: string; label: string; value: number; onChange: (v: number) => void }> = ({ id, label, value, onChange }) => (
  <div className="space-y-1">
    <label htmlFor={id} className="block text-sm font-medium text-muted-foreground">
      {label}
    </label>
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="min-h-9 rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-sm text-foreground"
    >
      {PRIMES.map((p) => (
        <option key={p} value={p}>
          {p}
        </option>
      ))}
    </select>
  </div>
);

const Line: React.FC<{ icon: React.ReactNode; label: string; children: React.ReactNode }> = ({ icon, label, children }) => (
  <div className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
    <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
      {icon} {label}
    </p>
    <p className="break-words font-mono text-sm text-foreground">{children}</p>
  </div>
);

export default function RsaToy() {
  const [p, setP] = React.useState(61);
  const [q, setQ] = React.useState(53);
  const [text, setText] = React.useState("HELLO");
  const [broken, setBroken] = React.useState(false);

  const made = makeKey(p, q);
  const key: RsaKey | null = "error" in made ? null : made;
  const plain = encodeText(text).slice(0, 12);
  const cipher = key ? plain.map((m) => encrypt(m, key)) : [];
  const back = key ? decodeText(cipher.map((c) => decrypt(c, key))) : "";
  const attack = key ? factorByTrialDivision(Number(key.n)) : null;

  const change = (set: (v: number) => void) => (v: number) => {
    set(v);
    setBroken(false);
  };

  return (
    <Surface variant="card" radius="2xl" className="not-prose my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end gap-4">
        <PrimePicker id="rsa-p" label="Prime p" value={p} onChange={change(setP)} />
        <PrimePicker id="rsa-q" label="Prime q" value={q} onChange={change(setQ)} />
      </div>

      {!key ? (
        <p className="text-sm" style={{ color: C.redText }} role="alert">
          {"error" in made ? made.error : ""}
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="n = p × q (public)" value={key.n.toString()} />
            <Stat label="e (public)" value={key.e.toString()} />
            <Stat label="φ = (p−1)(q−1) (secret)" value={key.phi.toString()} tone={C.amber} />
            <Stat label="d (private)" value={key.d.toString()} tone={C.amber} />
          </dl>

          <div className="space-y-1.5">
            <label htmlFor="rsa-text" className="block text-sm font-medium text-muted-foreground">
              Message (letters A–Z, up to 12)
            </label>
            <input
              id="rsa-text"
              value={text}
              maxLength={24}
              onChange={(e) => setText(e.target.value)}
              className="min-h-9 w-full max-w-sm rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-sm uppercase text-foreground"
            />
          </div>

          <div className="grid gap-2 md:grid-cols-3">
            <Line icon={<Lock className="h-3.5 w-3.5" />} label="Letters as numbers (A=1)">
              {plain.length ? plain.join(" ") : "–"}
            </Line>
            <Line icon={<KeyRound className="h-3.5 w-3.5" />} label={`Encrypted: mᵉ mod ${key.n}`}>
              {cipher.length ? cipher.join(" ") : "–"}
            </Line>
            <Line icon={<Unlock className="h-3.5 w-3.5" />} label={`Decrypted with d: cᵈ mod ${key.n}`}>
              {back || "–"}
            </Line>
          </div>

          <div className="space-y-2 border-t border-white/[0.06] pt-3">
            <button
              type="button"
              onClick={() => setBroken(true)}
              disabled={broken}
              className="glass-pill glass-hover inline-flex min-h-9 items-center gap-1.5 px-3.5 text-sm text-foreground disabled:opacity-40"
            >
              <Zap className="h-4 w-4" /> Break it: factor n
            </button>
            {broken && attack && (
              <p className="text-sm leading-relaxed text-muted-foreground" aria-live="polite">
                Trial division found <strong className="text-foreground">{attack.p} × {attack.q}</strong> in just <strong className="text-foreground">{attack.steps}</strong> steps. With p and q known, an attacker
                computes φ = {key.phi.toString()} and then d = {key.d.toString()}: the private key. With real 1,024-bit primes this same attack would outlast the universe.
              </p>
            )}
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">A toy: tiny primes, one letter per block and no padding. Never use anything like this for real data.</p>
    </Surface>
  );
}
