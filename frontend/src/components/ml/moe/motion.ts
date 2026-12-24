import { type Transition, useReducedMotion } from "framer-motion";

/** Movement for the drawings on this page. Jumps straight to the end when the device asks for less motion. */
export function useMove(): (seconds: number, delay?: number) => Transition {
  const still = useReducedMotion();
  return (seconds, delay = 0) => (still ? { duration: 0 } : { duration: seconds, delay, ease: [0.4, 0, 0.2, 1] });
}
