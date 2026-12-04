import type { PointerEvent } from "react";

/** Feeds the pointer position to a `.spotlight` element as CSS variables. */
export function trackPointer(event: PointerEvent<HTMLElement>) {
  const el = event.currentTarget;
  const box = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${event.clientX - box.left}px`);
  el.style.setProperty("--my", `${event.clientY - box.top}px`);
}
