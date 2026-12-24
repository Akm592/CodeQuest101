// Opening a long document: playing every change from the start, or from the
// last full copy.

import * as React from "react";

import { COPY_EVERY, EDIT_COUNTS, opening } from "../../../lib/sysdesign/googleDocs";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented, Stat } from "../../ml/shared";
import { Surface } from "../../ui/surface";

const n = (x: number) => x.toLocaleString("en-US");

const LongDocument: React.FC = () => {
  const [edits, setEdits] = React.useState(50_000);
  const [every, setEvery] = React.useState(0);
  const { play, copies } = opening(edits, every);
  return (
    <section aria-labelledby="gd-open-title" className="space-y-4">
      <SectionTitle id="gd-open-title" kicker="Opening a long document" title="Replaying every key press">
        <p>To show a document, its changes are played from the start. A long document has a very long list. If a full copy is saved now and then, only the changes after it are played.</p>
      </SectionTitle>
      <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <Segmented label="Changes made so far" value={edits} onChange={setEdits} options={EDIT_COUNTS.map((x) => ({ value: x, label: n(x) }))} />
          <Segmented label="Save a full copy" value={every} onChange={setEvery} options={COPY_EVERY.map((x) => ({ value: x, label: x ? `Every ${n(x)} changes` : "Never" }))} />
        </div>
        <dl className="grid gap-3 sm:grid-cols-2" aria-live="polite">
          <Stat label="Most changes to play when it opens" value={n(play)} />
          <Stat label="Full copies stored" value={n(copies)} />
        </dl>
        <p className="text-sm leading-relaxed text-foreground">
          You gain a quick opening. You give up storage, and there is one more thing that must match the list. Full copies are the usual design: Google hasn't said how it does this.
        </p>
      </Surface>
    </section>
  );
};

export default LongDocument;
