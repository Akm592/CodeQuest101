// Turn the noise on and watch school algebra stop working, while the real key still opens the lock.

import * as React from "react";

import { lockBit, PICKED, publicRows, Q, rowsMatching, SECRET, solveFirstTwo, unlockBit } from "../../lib/crypto/latticeToy";
import { C } from "../ml/colors";
import { Segmented } from "../ml/shared";
import { Surface } from "../ui/surface";

const LEVELS = [
  { value: 0, label: "None" },
  { value: 1, label: "±1" },
  { value: 3, label: "±3" },
];
const BITS = [
  { value: 0, label: "0" },
  { value: 1, label: "1" },
];

const Box: React.FC<{ title: string; color: string; children: React.ReactNode }> = ({ title, color, children }) => (
  <div className="min-w-0 space-y-1 rounded-xl border-l-4 bg-ink/[0.04] p-4 text-sm text-muted-foreground" style={{ borderColor: color }}>
    <p className="font-semibold text-foreground">{title}</p>
    {children}
  </div>
);

export default function LatticeToy() {
  const [level, setLevel] = React.useState(0);
  const [bit, setBit] = React.useState(1);
  const rows = publicRows(level);
  const guess = solveFirstTwo(rows);
  const matches = rowsMatching(rows, guess);
  const found = guess[0] === SECRET[0] && guess[1] === SECRET[1];
  const opened = unlockBit(lockBit(bit as 0 | 1, rows), SECRET);

  return (
    <Surface variant="card" radius="2xl" className="my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <p className="font-semibold text-foreground">Find the two secret numbers, x and y</p>
      <div className="flex flex-wrap gap-4">
        <Segmented label="Noise added to each answer" value={level} options={LEVELS} onChange={setLevel} />
        <Segmented label="Secret bit to send" value={bit} options={BITS} onChange={setBit} />
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-muted-foreground">Everyone can see these equations (mod {Q})</p>
        <ul className="grid gap-1.5 font-mono text-sm text-foreground sm:grid-cols-2">
          {rows.map((r, i) => (
            <li key={i} className="rounded-lg bg-well/20 px-3 py-1.5">
              {r.a}x + {r.b}y {level ? "≈" : "="} {r.result}
            </li>
          ))}
        </ul>
      </div>
      <div className="grid gap-3 md:grid-cols-2" aria-live="polite">
        <Box title={found ? "Attacker: cracked" : "Attacker: wrong answer"} color={found ? C.red : C.green}>
          <p>
            Solving the first two equations gives x = {guess[0]}, y = {guess[1]}. {found ? "All six equations agree, so that is the secret." : `The real secret is x = ${SECRET[0]}, y = ${SECRET[1]}. The guess fits only ${matches} of the 6 equations.`}
          </p>
        </Box>
        <Box title={`Owner: reads the bit as ${opened.bit}`} color={C.sky}>
          <p>
            The sender added up {PICKED.length} equations{bit ? `, then added ${Math.floor(Q / 2)} to mean "1"` : ` and added nothing, to mean "0"`}. The owner subtracts x and y and is left with {opened.left}, which is closer to{" "}
            {opened.bit ? `${Math.floor(Q / 2)} than to 0` : `0 than to ${Math.floor(Q / 2)}`} (counting in a circle of {Q}).
          </p>
        </Box>
      </div>
      <p className="text-xs text-muted-foreground">
        A toy: with two secret numbers below {Q}, a computer can simply try all {(Q * Q).toLocaleString("en-US")} pairs. Real ML-KEM-768 hides 768 numbers. Never use this for real data.
      </p>
    </Surface>
  );
}
