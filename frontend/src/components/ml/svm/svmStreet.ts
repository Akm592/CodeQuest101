// A linear street as f = w·x + b, with its edges at f = ±1.

import { streetAt, type SvmPoint } from "../../../lib/ml/svm";

export interface Street {
  w: [number, number];
  b: number;
}

/** Turn "normal at deg, half-width" into the w, b of f = w·x + b with the edges at f = ±1. */
/** For a line at `lineDeg` (0…179), the normal that faces amber, and the street it allows. */
export function streetForLine(lineDeg: number, data: readonly SvmPoint[]) {
  const a = streetAt((lineDeg + 270) % 360, data);
  const b = streetAt((lineDeg + 90) % 360, data);
  return a.half >= b.half ? a : b;
}

export function streetFromAngle(lineDeg: number, data: readonly SvmPoint[]): Street | null {
  const s = streetForLine(lineDeg, data);
  if (s.half <= 1e-9) return null;
  return { w: [s.normal[0] / s.half, s.normal[1] / s.half], b: -s.centre / s.half };
}
