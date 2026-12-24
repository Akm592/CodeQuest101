// A button in the canvas's top bar with a panel under it. The panel stays
// mounted while closed, so a save that is still on its way keeps its state.

import { ChevronDown } from "lucide-react";
import * as React from "react";

import { cn } from "../../../../lib/utils";
import { toolBtn } from "./editorState";

interface Props {
  label: React.ReactNode;
  /** Names the panel for screen readers. */
  title: string;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** Which edge of the button the panel lines up with on wide screens. */
  align?: "left" | "right";
  className?: string;
  /** Classes for the button, and for the box around both. */
  buttonClass?: string;
  boxClass?: string;
  /** No arrow: the label is an icon that says enough. */
  bare?: boolean;
  children: React.ReactNode;
}

export const Popover: React.FC<Props> = ({ label, title, open, onOpen, align = "left", className, buttonClass, boxClass, bare, children }) => {
  const box = React.useRef<HTMLDivElement>(null);
  const button = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();
  const close = React.useRef(onOpen);
  close.current = onOpen;

  React.useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) close.current(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close.current(false);
      button.current?.focus();
    };
    // Capture: the canvas stops these events before they bubble up here.
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className={cn("min-w-0 sm:relative", boxClass)}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={id} onClick={() => onOpen(!open)} className={cn(toolBtn, "min-h-10 max-w-full", buttonClass)}>
        {label}
        {!bare && <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden="true" />}
      </button>
      <div
        id={id}
        role="group"
        aria-label={title}
        className={cn(
          "absolute inset-x-2 top-full z-40 mt-2 max-h-[70dvh] overflow-y-auto rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl sm:inset-x-auto sm:w-96",
          align === "right" ? "sm:right-0" : "sm:left-0",
          !open && "hidden",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
};
