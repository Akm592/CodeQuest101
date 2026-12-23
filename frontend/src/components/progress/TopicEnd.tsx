// The end of every topic page: "Mark as done" for a signed-in learner, a
// request to log in for a guest, and links to the topics on either side.

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import * as React from "react";
import { Link, useLocation } from "react-router-dom";

import { ADVANCED_CHAPTERS } from "../../lib/advancedRag/curriculum";
import { AGENT_CHAPTERS } from "../../lib/aiAgents/curriculum";
import { useAccountId } from "../../lib/progress/account";
import { setDone, useDoneTopics } from "../../lib/progress/study";
import { topicPlace } from "../../lib/progress/topics";
import { cn } from "../../lib/utils";
import { Surface } from "../ui/surface";
import { AccountLinks } from "./SavePrompt";

/** A course counts as one topic, so only its overview and last chapter end with this. */
const LAST_CHAPTER: Record<string, string | undefined> = {
  advancedRag: ADVANCED_CHAPTERS[ADVANCED_CHAPTERS.length - 1]?.slug,
  aiAgents: AGENT_CHAPTERS[AGENT_CHAPTERS.length - 1]?.slug,
};

const TopicEnd: React.FC<{ topicKey: string }> = ({ topicKey }) => {
  const account = useAccountId();
  const doneTopics = useDoneTopics();
  const chapter = useLocation().pathname.split("/")[3];
  const place = topicPlace(topicKey);
  if (!place || (chapter && chapter !== LAST_CHAPTER[topicKey])) return null;

  const { topic, section, prev, next } = place;
  const done = doneTopics.has(topic.key);
  const count = section.topics.filter((t) => doneTopics.has(t.key)).length;
  const link = "inline-flex min-h-11 items-center gap-2 text-sm";
  return (
    <section aria-label="Your progress" className="mx-auto mt-12 max-w-3xl space-y-3">
      {account !== undefined && (
        <Surface variant="card" radius="2xl" className={cn("flex flex-wrap items-center justify-between gap-4 border p-5", done ? "border-primary/60" : "border-ink/[0.1]")}>
          <div className="min-w-0 flex-[1_1_16rem] space-y-1">
            <h2 className="text-lg font-semibold leading-snug text-foreground">{done ? `${topic.title} is done` : `Finished with ${topic.title}?`}</h2>
            <p className="text-sm text-muted-foreground">
              {account ? `${section.title}: ${count} of ${section.topics.length} done` : "Log in to mark it as done and see what you have left."}
            </p>
          </div>
          {account ? (
            <button
              type="button"
              aria-pressed={done}
              onClick={() => setDone(topic.key, !done)}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full border border-primary px-5 text-sm font-semibold transition-colors",
                done ? "text-primary hover:bg-primary/10" : "bg-primary text-primary-foreground hover:bg-primary/90",
              )}
            >
              <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
              {done ? "Done" : "Mark as done"}
            </button>
          ) : (
            <AccountLinks />
          )}
        </Surface>
      )}
      <nav aria-label={`${section.title} topics`} className="flex flex-wrap justify-between gap-x-6">
        {prev ? (
          <Link to={`/visualize/${prev.key}`} className={cn(link, "text-muted-foreground hover:text-foreground")}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Previous: {prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link to={`/visualize/${next.key}`} className={cn(link, "ml-auto font-semibold text-primary hover:underline")}>
            Next: {next.title} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </nav>
    </section>
  );
};

export default TopicEnd;
