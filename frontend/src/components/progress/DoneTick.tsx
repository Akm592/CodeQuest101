// Small marks on the topic lists for a signed-in learner: a tick on a finished
// topic, and how many of a section are finished. Guests see neither.

import { Check } from "lucide-react";
import * as React from "react";

import { useDoneTopics } from "../../lib/progress/study";
import { TOPIC_SECTIONS } from "../../lib/progress/topics";
import { cn } from "../../lib/utils";
import type { CategoryKey } from "../homepage/catalog";

/** `short` shows the tick alone, with "Done" for screen readers. */
export const DoneTick: React.FC<{ topicKey: string; className?: string; short?: boolean }> = ({ topicKey, className, short }) => {
  if (!useDoneTopics().has(topicKey)) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary", className)}>
      <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
      <span className={short ? "sr-only" : undefined}>Done</span>
    </span>
  );
};

export const DoneCount: React.FC<{ section: CategoryKey }> = ({ section }) => {
  const done = useDoneTopics();
  const topics = TOPIC_SECTIONS.find((s) => s.key === section)?.topics ?? [];
  const n = topics.filter((t) => done.has(t.key)).length;
  return n ? <span className="text-sm font-medium text-primary">{n} done</span> : null;
};
