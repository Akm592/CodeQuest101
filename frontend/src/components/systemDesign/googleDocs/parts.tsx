// One person's screen and the server, shared by the guided example and the
// type-it-yourself editor of the Google Docs case study.

import * as React from "react";

import { type Browser, describeChange, type Match, NAME, type Session, type Who } from "../../../lib/sysdesign/googleDocs";
import { cn } from "../../../lib/utils";
import { C } from "../../ml/colors";
import { Surface } from "../../ui/surface";

const Fact: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex gap-3">
    <dt className="w-32 shrink-0 text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words font-semibold text-foreground">{value}</dd>
  </div>
);

export const Screen: React.FC<{ who: Who; browser: Browser; action?: React.ReactNode; children: React.ReactNode }> = ({ who, browser: b, action, children }) => (
  <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-4">
    <div className="flex min-h-11 items-center justify-between gap-2">
      <h3 className="font-semibold text-foreground">{NAME[who]}'s screen</h3>
      {action}
    </div>
    {children}
    <dl className="space-y-1 text-[13px]">
      <Fact label="Last change seen" value={b.seen ? `Change ${b.seen}` : "None yet"} />
      <Fact label="Sent, no reply yet" value={b.sent ? describeChange(b.sent) : "Nothing"} />
      <Fact label="Waiting to send" value={b.waiting.length > 2 ? `${b.waiting.length} changes` : b.waiting.map(describeChange).join("; ") || "Nothing"} />
    </dl>
    <p className="min-h-10 text-[13px] leading-relaxed text-foreground/80">{b.online ? b.note : `${NAME[who]} is offline, and can still type.`}</p>
  </Surface>
);

/** The text on a screen nobody types in. */
export const Page: React.FC<{ text: string }> = ({ text }) => (
  <p className="min-h-[4.75rem] whitespace-pre-wrap break-words rounded-xl border border-ink/20 bg-well/20 px-3 py-2.5 text-lg font-medium text-foreground">{text || <span className="text-muted-foreground">(empty)</span>}</p>
);

export const ServerCard: React.FC<{ session: Session; className?: string }> = ({ session, className }) => (
  <Surface variant="card" radius="2xl" className={cn("min-w-0 space-y-3 p-4", className)} style={{ borderColor: C.teal }}>
    <h3 className="flex min-h-11 items-center font-semibold text-foreground">The server</h3>
    <Page text={session.text} />
    <div className="space-y-1.5">
      <p className="text-[13px] text-muted-foreground">Its list of changes, in order</p>
      {session.list.length ? (
        <ol className="max-h-64 space-y-1.5 overflow-y-auto" tabIndex={0} aria-label="The server's list of changes">
          {session.list.map((x, i) => (
            <li key={i} className="break-words rounded-lg border border-ink/[0.06] bg-well/20 px-3 py-1.5 text-[13px] text-foreground">
              <span className="font-semibold">{i + 1}.</span> {NAME[x.who]}: {describeChange(x.change)}
              {x.movedFrom !== null && (
                <span className="block" style={{ color: C.amber }}>
                  Moved here from {x.movedFrom}
                </span>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-[13px] text-foreground">Nothing yet</p>
      )}
    </div>
  </Surface>
);

const MATCH_TEXT: Record<Match, string> = {
  travelling: "Changes are still on their way.",
  same: "All three copies are the same.",
  different: "The copies don't match, and nothing more is coming to fix them.",
};

export const MatchLine: React.FC<{ match: Match }> = ({ match }) => {
  const color = match === "same" ? C.green : match === "different" ? C.redText : C.muted;
  return (
    <p role="status" className="rounded-xl border-[1.5px] px-4 py-2.5 text-sm font-semibold" style={{ borderColor: color, color }}>
      {MATCH_TEXT[match]}
    </p>
  );
};
