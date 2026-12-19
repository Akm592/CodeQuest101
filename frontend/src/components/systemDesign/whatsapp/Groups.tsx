// Groups and photos: how many copies leave Asha's phone for one message,
// one per device or one with a sender key, and why a photo is uploaded once.

import * as React from "react";

import { fanOut, GROUP_MAX, photoUpload } from "../../../lib/sysdesign/whatsapp";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented, Stat } from "../../ml/shared";
import { Surface } from "../../ui/surface";
import { Note } from "../upi/parts";

const SIZES = [2, 10, 100, 256, GROUP_MAX];
const DEVICE_OPTIONS = [1, 2, 3, 5];
const PHOTO_MB = 2;
const n = (x: number) => x.toLocaleString("en-US");

const Groups: React.FC = () => {
  const [members, setMembers] = React.useState(100);
  const [devices, setDevices] = React.useState(2);
  const [senderKey, setSenderKey] = React.useState(true);
  const f = fanOut(members, devices, senderKey);
  const plain = fanOut(members, devices, false);
  return (
    <section aria-labelledby="wa-group-title" className="space-y-4">
      <SectionTitle id="wa-group-title" kicker="One to many" title="Groups and photos">
        <p>A group can have up to {n(GROUP_MAX)} members, each with several devices. Locking one copy per device works for a chat with Ravi, but not for a big group.</p>
      </SectionTitle>
      <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Segmented label="Members, Asha included" value={members} onChange={setMembers} options={SIZES.map((s) => ({ value: s, label: n(s) }))} />
          <Segmented label="Devices each" value={devices} onChange={setDevices} options={DEVICE_OPTIONS.map((d) => ({ value: d, label: String(d) }))} />
          <Segmented
            label="How Asha's phone encrypts"
            value={senderKey ? "key" : "each"}
            onChange={(v) => setSenderKey(v === "key")}
            options={[
              { value: "each", label: "A copy per device" },
              { value: "key", label: "Sender key" },
            ]}
          />
        </div>
        <dl className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3" aria-live="polite">
          <Stat label="Uploads from Asha's phone, per message" value={n(f.fromPhone)} />
          <Stat label="Pushes from the server, per message" value={n(f.fromServer)} />
          <Stat label="One-time setup: keys handed out" value={senderKey ? n(f.setup) : "none"} />
        </dl>
        <p className="text-sm leading-relaxed text-foreground">
          {senderKey
            ? `The first time Asha writes in the group, her phone hands every device a sender key, using the one-to-one locks. After that each message is encrypted once and uploaded once, and the server copies it to all ${n(f.fromServer)} devices.`
            : `Asha's phone encrypts and uploads ${n(plain.fromPhone)} separate copies of every message. On a weak mobile connection, that is the difference between instant and stuck.`}
        </p>
        <p className="text-sm text-muted-foreground">
          The count includes Asha's own other devices. When anyone leaves the group, everyone throws away their sender key and starts over, so a member who left can't read what comes next.
        </p>
      </Surface>
      <div className="grid gap-3 md:grid-cols-2">
        <Note title="A photo is uploaded once">
          Asha's phone encrypts the photo with a fresh key and uploads it to file storage, away from the chat servers. The message carries only the key, a fingerprint of the file and where to
          find it. A {PHOTO_MB} MB photo to this group: {photoUpload(members, devices, PHOTO_MB, true)} MB uploaded, not {n(photoUpload(members, devices, PHOTO_MB, false))} MB.
        </Note>
        <Note title="Forwarding is cheaper still">
          WhatsApp keeps forwarded media on its servers for a while, encrypted, so the next forward doesn't need a fresh upload. Chat servers stay small and fast because they only pass short
          messages.
        </Note>
      </div>
    </section>
  );
};

export default Groups;
