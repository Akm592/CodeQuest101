// Two real text boxes joined by the same model, with slow messages: make two
// edits cross, take someone offline, and watch the copies come back together.

import * as React from "react";

import { hear, match, MOVE_OPTIONS, moveCursor, newSession, PEOPLE, sendNext, serverTakes, type Session, typeText, type Who } from "../../../lib/sysdesign/googleDocs";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented } from "../../ml/shared";
import { Surface } from "../../ui/surface";
import { MatchLine, Screen, ServerCard } from "./parts";

const START = "We meet on Monday";
/** How long a message takes each way. */
const TRAVEL_MS = 1200;
const MAX_LENGTH = 200;
const BUTTON = "glass-pill glass-hover min-h-11 px-4 text-sm font-medium text-foreground";

/** The session and its messages in flight. Lives outside React state: timers change it, then ask for a new drawing. */
class Network {
  session: Session = newSession(START);
  private timers = new Set<number>();

  constructor(
    readonly move: boolean,
    private readonly redraw: () => void,
    private readonly beforeChange: (who: Who) => (change: ReturnType<typeof hear>) => void,
  ) {}

  close() {
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers.clear();
  }

  private later(what: () => void) {
    const t = window.setTimeout(() => {
      this.timers.delete(t);
      what();
      this.redraw();
    }, TRAVEL_MS);
    this.timers.add(t);
  }

  type(who: Who, text: string) {
    typeText(this.session, who, text);
    this.send(who);
    this.redraw();
  }

  private send(who: Who) {
    if (sendNext(this.session, who)) this.later(() => this.arrive(who));
  }

  private arrive(who: Who) {
    if (!this.session.browsers[who].online || !this.session.outbox.some((m) => m.who === who)) return;
    serverTakes(this.session, who, this.move);
    for (const p of PEOPLE) this.later(() => this.deliver(p));
  }

  private deliver(who: Who) {
    const b = this.session.browsers[who];
    if (!b.online) return;
    while (b.inbox.length) this.beforeChange(who)(hear(this.session, who, this.move));
    this.send(who);
  }

  setOnline(who: Who, online: boolean) {
    this.session.browsers[who].online = online;
    // Back online: anything unanswered goes again, and everything missed arrives.
    if (online)
      this.later(() => {
        this.arrive(who);
        this.deliver(who);
      });
    this.redraw();
  }
}

const TypeYourself: React.FC = () => {
  const [move, setMove] = React.useState(true);
  const [round, setRound] = React.useState(0);
  const [, redraw] = React.useReducer((n: number) => n + 1, 0);
  const boxes = React.useRef<Partial<Record<Who, HTMLTextAreaElement | null>>>({});
  const cursors = React.useRef<Partial<Record<Who, [number, number]>>>({});

  const network = React.useMemo(
    () =>
      new Network(move, redraw, (who) => {
        const box = boxes.current[who];
        const at = cursors.current[who] ?? (box ? ([box.selectionStart, box.selectionEnd] as [number, number]) : null);
        return (change) => {
          if (change && at) cursors.current[who] = [moveCursor(change, at[0]), moveCursor(change, at[1])];
        };
      }),
    // `round` starts a new session with the same settings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [move, round],
  );
  React.useEffect(() => () => network.close(), [network]);

  // Someone else's change replaces the box's text, which would throw the cursor to the end.
  React.useLayoutEffect(() => {
    for (const p of PEOPLE) {
      const at = cursors.current[p];
      const box = boxes.current[p];
      if (at && box && document.activeElement === box) box.setSelectionRange(at[0], at[1]);
    }
    cursors.current = {};
  });

  const { session } = network;
  const screen = (who: Who) => {
    const b = session.browsers[who];
    return (
      <Screen
        who={who}
        browser={b}
        action={
          <button type="button" className={BUTTON} onClick={() => network.setOnline(who, !b.online)}>
            {b.online ? "Go offline" : "Go online"}
          </button>
        }
      >
        <textarea
          ref={(el) => {
            boxes.current[who] = el;
          }}
          aria-label={`The document on ${who === "meera" ? "Meera" : "Arjun"}'s screen`}
          value={b.text}
          maxLength={MAX_LENGTH}
          rows={2}
          spellCheck={false}
          onChange={(e) => network.type(who, e.target.value)}
          className="block min-h-[4.75rem] w-full resize-none rounded-xl border border-ink/20 bg-well/20 px-3 py-2.5 text-lg font-medium text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        />
      </Screen>
    );
  };

  return (
    <section aria-labelledby="gd-type-title" className="space-y-4">
      <SectionTitle id="gd-type-title" kicker="Type it yourself" title="Now you're both of them">
        <p>
          Type in both boxes. Each message takes about a second, so you can make two edits cross. Then take one person offline, type on both sides, and bring them back.
        </p>
      </SectionTitle>
      <Surface variant="card" radius="2xl" className="flex flex-wrap items-end justify-between gap-3 p-4 sm:p-5">
        <Segmented label="When a change arrives late" value={move ? "yes" : "no"} options={MOVE_OPTIONS} onChange={(v) => setMove(v === "yes")} />
        <button type="button" className={BUTTON} onClick={() => setRound((n) => n + 1)}>
          Start over
        </button>
      </Surface>
      <div className="grid gap-4 lg:grid-cols-3">
        {screen("meera")}
        <ServerCard session={session} className="max-lg:order-3" />
        {screen("arjun")}
      </div>
      <MatchLine match={match(session)} />
    </section>
  );
};

export default TypeYourself;
