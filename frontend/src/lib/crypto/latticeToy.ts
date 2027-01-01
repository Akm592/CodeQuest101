// A toy "learning with errors" lock, the idea underneath ML-KEM: linear equations
// with a little noise added. Two secret numbers and arithmetic mod 97, so it is
// small enough to read and far too small to protect anything.

export const Q = 97;
export const SECRET: readonly [number, number] = [23, 58];

/** The random-looking public numbers in each equation: a·x + b·y. */
const COEFFS: readonly (readonly [number, number])[] = [
  [12, 71],
  [45, 8],
  [83, 36],
  [29, 64],
  [7, 90],
  [51, 19],
];
/** Direction of each row's noise; the noise level scales it. */
const NOISE = [1, -1, 1, -1, 1, -1];
/** Rows the sender adds together to hide a bit. */
export const PICKED = [0, 2, 3, 4];

const mod = (n: number) => ((n % Q) + Q) % Q;
const inverse = (n: number) => {
  for (let i = 1; i < Q; i++) if (mod(n * i) === 1) return i;
  throw new Error(`${n} has no inverse mod ${Q}`);
};

export interface Row {
  a: number;
  b: number;
  result: number;
}

/** The public key: equations about the secret, each off by up to `level`. */
export const publicRows = (level: number): Row[] =>
  COEFFS.map(([a, b], i) => ({ a, b, result: mod(a * SECRET[0] + b * SECRET[1] + NOISE[i] * level) }));

/** School algebra: solve the first two equations for x and y. */
export function solveFirstTwo(rows: Row[]): [number, number] {
  const [p, r] = rows;
  const inv = inverse(mod(p.a * r.b - p.b * r.a));
  return [mod(inv * (p.result * r.b - p.b * r.result)), mod(inv * (p.a * r.result - p.result * r.a))];
}

export const rowsMatching = (rows: Row[], [x, y]: readonly [number, number]) => rows.filter((r) => mod(r.a * x + r.b * y) === r.result).length;

/** Add the picked rows, plus half of Q if the bit is 1. */
export function lockBit(bit: 0 | 1, rows: Row[]): Row {
  const sum = PICKED.reduce((s, i) => ({ a: s.a + rows[i].a, b: s.b + rows[i].b, result: s.result + rows[i].result }), { a: 0, b: 0, result: 0 });
  return { a: mod(sum.a), b: mod(sum.b), result: mod(sum.result + bit * Math.floor(Q / 2)) };
}

/** Take the secret part away. What is left is near 0 for a 0 and near Q/2 for a 1. */
export function unlockBit(c: Row, [x, y]: readonly [number, number]): { left: number; bit: 0 | 1 } {
  const left = mod(c.result - c.a * x - c.b * y);
  return { left, bit: left > Q / 4 && left < (3 * Q) / 4 ? 1 : 0 };
}
