// The YouTube case study's model: one video from Priya's phone to Kabir's,
// hop by hop; four failures and what each choice does; the player choosing a
// quality chunk by chunk; how much of the traffic a small cache can serve;
// the encoding work behind every upload; and the published figures.
// Everything the page claims is computed or checked here.

import type { BaseStep } from "../algorithms/types";

// ---------------------------------------------------------------------------
// One video, upload to play

/** The six boxes, left to right. */
export const LANES = ["Priya's phone", "Upload server", "Storage", "Processing", "Edge cache", "Kabir's phone"] as const;
export type Lane = 0 | 1 | 2 | 3 | 4 | 5;

/** The stages in the guide under the page. */
export type VideoPhase = "upload" | "resume" | "store" | "check" | "transcode" | "publish" | "cache" | "stream" | "count";

/** What Priya sees under her video. */
export type Status = "draft" | "uploading" | "processing" | "live";

export interface VideoHop {
  from: Lane;
  to: Lane;
  /** Short words on the arrow. */
  label: string;
  title: string;
  why: string;
  phase: VideoPhase;
}

/** The versions made in the walk: six sizes, two formats. */
export const WALK_SIZES = ["240p", "360p", "480p", "720p", "1080p", "4K"] as const;
export const WALK_FORMATS = ["H.264", "VP9"] as const;
export const WALK_VERSIONS = WALK_SIZES.length * WALK_FORMATS.length;

export const HOPS: VideoHop[] = [
  { from: 0, to: 1, label: "New video, 2 GB", phase: "upload", title: "Priya's phone starts an upload", why: "It sends the title and the file's size first, before any of the video." },
  { from: 1, to: 0, label: "Your upload link", phase: "upload", title: "The server opens an upload session", why: "Priya's phone gets a link of its own for this one upload. If the connection drops, it asks that link how much arrived and carries on from there." },
  { from: 0, to: 1, label: "Video, in pieces", phase: "upload", title: "The file goes up", why: "On a phone network this takes minutes. The server keeps count of the bytes it has." },
  { from: 1, to: 2, label: "Save the original", phase: "store", title: "The original is stored first", why: "Copied to more than one machine before anything else happens. Every later step can be redone from it." },
  { from: 1, to: 0, label: "Got it", phase: "store", title: "Priya sees “Processing”", why: "The upload is safe. The slow work happens in the background, so her phone is free." },
  { from: 2, to: 3, label: "Fingerprint it", phase: "check", title: "The copyright check", why: "Content ID compares the video's fingerprint with reference files sent in by rights holders. It runs while the video is being encoded, not after." },
  { from: 2, to: 3, label: "Encode it", phase: "transcode", title: "Cut into pieces and encoded in parallel", why: "Each few-second piece goes to a different machine, so a long video takes minutes, not hours. YouTube encodes on its own chips, built for this one job." },
  { from: 3, to: 2, label: `${WALK_VERSIONS} versions`, phase: "transcode", title: "Every size, in every format", why: `${WALK_SIZES.length} sizes from 240p to 4K, each in ${WALK_FORMATS.join(" and ")}. Each version is a row of short chunks, plus a list that says where every chunk is.` },
  { from: 3, to: 0, label: "It's live", phase: "publish", title: "The video is published", why: "Only when every version is ready and the check has passed. Priya can share the link." },
  { from: 5, to: 4, label: "Play", phase: "cache", title: "Kabir presses play", why: "His phone is sent to a cache inside his own internet provider, a Google server that sits in the provider's building." },
  { from: 4, to: 2, label: "Not here yet", phase: "cache", title: "A cache miss", why: "Kabir is the first viewer near this cache, so it asks Google's network for the chunks." },
  { from: 2, to: 4, label: "Chunks", phase: "cache", title: "The cache keeps a copy", why: "The next viewer nearby is served from inside the provider and never crosses the wider internet." },
  { from: 4, to: 5, label: "Chunk 1, 360p", phase: "stream", title: "Start small, start fast", why: "The player doesn't know the connection yet, so it asks for a small chunk and starts playing within a moment." },
  { from: 4, to: 5, label: "Chunk 2, 1080p", phase: "stream", title: "Then step up", why: "Chunk 1 arrived quickly and the buffer is filling, so the player asks for the next chunk in 1080p. It decides again for every chunk." },
];

export interface VideoStep extends BaseStep {
  phase: VideoPhase;
  /** How many hops have been made, 1 to 14. */
  sent: number;
  status: Status;
  /** Files stored for this video: the original, then every version. */
  files: number;
  /** Whether the cache near Kabir has the video. */
  cached: boolean;
  /** What Kabir's player is showing, if anything. */
  playing: string | null;
}

export function buildVideoWalk(): VideoStep[] {
  let status: Status = "uploading";
  let files = 0;
  let cached = false;
  let playing: string | null = null;
  return HOPS.map((h, i) => {
    if (h.phase === "store" && h.to === 2) files = 1;
    if (h.label === "Got it") status = "processing";
    if (h.phase === "transcode" && h.to === 2) files = 1 + WALK_VERSIONS;
    if (h.phase === "publish") status = "live";
    if (h.phase === "cache" && h.to === 4) cached = true;
    if (h.phase === "stream") playing = h.label.split(", ")[1];
    return { phase: h.phase, sent: i + 1, status, files, cached, playing, explanation: `${h.title}. ${h.why}`, ...(i === HOPS.length - 1 && { done: true }) };
  });
}

export const STATUS_TEXT: Record<Status, string> = {
  draft: "Not uploaded yet",
  uploading: "Uploading",
  processing: "Processing",
  live: "Live",
};

// ---------------------------------------------------------------------------
// Break it yourself

/** good: the video works for everyone, with no work wasted. meh: it works, at a cost. bad: broken, lost, slow for everyone, or a number that lies. */
export type Verdict = "good" | "meh" | "bad";

export interface World {
  name: string;
  /** Whether viewers end up with the whole video and true numbers. */
  works: boolean;
  /** What the choice costs, in a few words. */
  cost: string;
  verdict: Verdict;
  text: string;
}

export interface Choice {
  id: string;
  name: string;
  detail: string;
}

export interface HandlingStep extends BaseStep {
  phase: VideoPhase;
}

export interface Scenario {
  id: string;
  name: string;
  you: string;
  what: string;
  know: string;
  choices: Choice[];
  right: string;
  worlds: Record<string, World[]>;
  /** Whether YouTube has published this behaviour, or it is the standard design. */
  source: "published" | "standard";
  handling: HandlingStep[];
}

const w = (name: string, works: boolean, cost: string, verdict: Verdict, text: string): World => ({ name, works, cost, verdict, text });

/** A 2 GB upload that drops at 80%. */
export const UPLOAD_GB = 2;
export const DROP_AT = 0.8;
const gb = (x: number) => `${Number(x.toFixed(1))} GB`;

/** People who press play on a new viral video in the same minute, behind one cache. */
export const VIRAL_VIEWERS = 50_000;

export const SCENARIOS: Scenario[] = [
  {
    id: "upload-drop",
    name: "Upload drops at 80%",
    you: "the upload server",
    what: `Priya's train goes into a tunnel ${Math.round(DROP_AT * 100)}% of the way through a ${UPLOAD_GB} GB upload. Her phone reconnects a minute later.`,
    know: `You have the first ${gb(UPLOAD_GB * DROP_AT)} safely.`,
    choices: [
      { id: "restart", name: "Start again", detail: "A fresh upload from byte 0" },
      { id: "resume", name: "Carry on", detail: "Tell the phone what you have" },
      { id: "keep", name: "Keep what arrived", detail: "Publish the first 80%" },
    ],
    right: "resume",
    worlds: {
      restart: [w("Priya's phone reconnects", true, `${gb(UPLOAD_GB)} sent again`, "meh", "Works, but on a connection that keeps dropping, a big upload may never finish")],
      resume: [w("Priya's phone reconnects", true, `${gb(UPLOAD_GB * (1 - DROP_AT))} left to send`, "good", "The phone asks how much arrived and sends only the rest")],
      keep: [w("Priya's phone reconnects", false, "nothing", "bad", "The last fifth of Priya's video is gone, and nobody told her")],
    },
    source: "published",
    handling: [
      { phase: "upload", explanation: "The phone uploads to its own session link until the connection drops." },
      { phase: "resume", explanation: "Back online, it asks the link how much arrived. The answer is “308 Resume Incomplete”, with the range of bytes the server has." },
      { phase: "resume", explanation: "It sends only the bytes after that range. If the server is struggling, it waits longer before each try." },
      { phase: "store", explanation: "The last byte arrives, the server answers “201 Created”, and the original is stored.", done: true },
    ],
  },
  {
    id: "encoder-crash",
    name: "Encoder crashes",
    you: "the processing system",
    what: "The machine encoding one 4-second piece of Priya's video in 1080p dies halfway through.",
    know: "Hundreds of other pieces are done or in progress on other machines. The original is in storage.",
    choices: [
      { id: "fail", name: "Fail the video", detail: "Ask Priya to upload again" },
      { id: "redo", name: "Redo that piece", detail: "On another machine" },
      { id: "skip", name: "Publish without it", detail: "One piece is missing" },
    ],
    right: "redo",
    worlds: {
      fail: [w("One machine fails", true, "a whole new upload", "meh", "Nothing is lost, but Priya pays for a fault in a machine she never saw")],
      redo: [w("One machine fails", true, "4 seconds of video encoded again", "good", "The piece is read again from the original and encoded on another machine")],
      skip: [w("One machine fails", false, "nothing", "bad", "Everyone watching in 1080p hits a frozen or broken moment at that point")],
    },
    source: "standard",
    handling: [
      { phase: "transcode", explanation: "Each piece is a small job with its own timer. The dead machine's job runs out of time." },
      { phase: "transcode", explanation: "The job goes back in the queue and another machine encodes it from the stored original." },
      { phase: "publish", explanation: "The video goes live once every piece of every version is ready.", done: true },
    ],
  },
  {
    id: "viral",
    name: "A video goes viral",
    you: "the edge cache",
    what: `${VIRAL_VIEWERS.toLocaleString("en-US")} people behind your internet provider press play on a brand-new video in the same minute.`,
    know: "You don't have it yet. Every miss crosses the provider's link to Google's network.",
    choices: [
      { id: "each", name: "Fetch for each viewer", detail: "Every miss goes upstream" },
      { id: "once", name: "Fetch once, make the rest wait", detail: "Then serve everyone the copy" },
      { id: "refuse", name: "Refuse until it's cached", detail: "Try again later" },
    ],
    right: "once",
    worlds: {
      each: [w("The first minute", true, `${VIRAL_VIEWERS.toLocaleString("en-US")} fetches of the same chunks`, "bad", "The provider's link fills up with copies of one video, and everything on it slows down")],
      once: [w("The first minute", true, "1 fetch per chunk", "good", "The first request waits a moment; everyone after is served from inside the provider")],
      refuse: [w("The first minute", false, "nothing fetched", "bad", "The video won't play for anyone at the very moment it's most wanted")],
    },
    source: "standard",
    handling: [
      { phase: "cache", explanation: "The first request for a chunk misses, and the cache fetches it from Google's network." },
      { phase: "cache", explanation: "Requests for the same chunk that arrive meanwhile wait for that one fetch instead of starting their own." },
      { phase: "stream", explanation: "When it lands, every waiting player gets it, and the next viewers are served from the cache.", done: true },
    ],
  },
  {
    id: "bots",
    name: "Bots fake views",
    you: "the view counter",
    what: "A script plays Priya's video over and over from a few hundred machines, to make it look popular.",
    know: "Each play looks like any other play when it arrives.",
    choices: [
      { id: "all", name: "Count every play at once", detail: "Fast and simple" },
      { id: "check", name: "Count the real-looking ones, check the rest", detail: "Hold back what's doubtful" },
      { id: "freeze", name: "Freeze the count", detail: "Until every play is checked" },
    ],
    right: "check",
    worlds: {
      all: [w("The script runs", false, "nothing", "bad", "The fake views show up, and they fool rankings and advertisers")],
      check: [w("The script runs", true, "a short delay on doubtful views", "good", "Real views appear quickly; the fake ones are held back and thrown away")],
      freeze: [w("The script runs", true, "a count that sits still for hours", "meh", "Honest but stale. Before 2015 new videos often sat at “301+” while views were checked")],
    },
    source: "published",
    handling: [
      { phase: "count", explanation: "Every play is recorded, but not shown yet." },
      { phase: "count", explanation: "Plays that look like real people are added to the public count." },
      { phase: "count", explanation: "Doubtful ones are held back and checked; low-quality plays are discarded. The count may slow down meanwhile.", done: true },
    ],
  },
];

// ---------------------------------------------------------------------------
// Adaptive streaming: the player picks a quality for every chunk

/** Example bitrates in megabits a second, a model rather than YouTube's numbers. */
export const QUALITIES = [
  { name: "240p", mbps: 0.4 },
  { name: "360p", mbps: 0.75 },
  { name: "480p", mbps: 1.5 },
  { name: "720p", mbps: 3 },
  { name: "1080p", mbps: 6 },
] as const;

export const CHUNK_S = 4;
export const CHUNKS = 30;
/** The player stops fetching ahead once it has this much video waiting. */
export const MAX_BUFFER_S = 30;

export type Network = "steady" | "tunnel" | "shaky";
export type Policy = "highest" | "lowest" | "adaptive";

/** Megabits a second available while fetching each chunk. */
export function bandwidth(net: Network): number[] {
  return Array.from({ length: CHUNKS }, (_, i) => {
    if (net === "steady") return 8;
    if (net === "tunnel") return i >= 10 && i < 18 ? 0.6 : 8;
    return [8, 2.5, 5, 1.2, 9, 3][i % 6];
  });
}

export interface PlayResult {
  /** Index into QUALITIES for each chunk. */
  picks: number[];
  /** Seconds before the first frame. */
  startup: number;
  /** Seconds frozen after playback started. */
  stalled: number;
  /** Times the quality changed. */
  switches: number;
  /** Average height of the picture, in lines (240 to 1080). */
  avgLines: number;
}

const lines = (q: number) => Number.parseInt(QUALITIES[q].name, 10);

/**
 * Plays 30 chunks of 4 seconds over the given network. "highest" and "lowest"
 * always ask for one quality. "adaptive" starts at 360p, then picks the best
 * quality under 80% of the speed it measured over the last three chunks, and
 * under half of it when less than 8 seconds is waiting. With 12 seconds or
 * more waiting, it rides out a one-step dip and climbs one step at a time.
 * A model of the idea, not YouTube's rule.
 */
export function play(net: Network, policy: Policy): PlayResult {
  const bw = bandwidth(net);
  const picks: number[] = [];
  let buffer = 0;
  let startup = 0;
  let stalled = 0;
  const seen: number[] = [];
  for (let i = 0; i < CHUNKS; i++) {
    let q: number;
    if (policy === "highest") q = QUALITIES.length - 1;
    else if (policy === "lowest") q = 0;
    else if (i === 0) q = 1;
    else {
      const recent = seen.slice(-3);
      const estimate = recent.length / recent.reduce((a, b) => a + 1 / b, 0); // harmonic mean: one fast chunk can't lift it much
      const room = estimate * (buffer < 8 ? 0.5 : 0.8);
      let fits = 0;
      QUALITIES.forEach((x, k) => {
        if (x.mbps <= room) fits = k;
      });
      const last = picks[i - 1];
      // With a healthy buffer, ride out a small dip; climb one step at a time.
      const healthy = buffer >= 12;
      if (fits < last) q = healthy && fits === last - 1 ? last : fits;
      else q = fits > last && healthy ? last + 1 : last;
    }
    picks.push(q);
    const fetchS = (QUALITIES[q].mbps * CHUNK_S) / bw[i];
    seen.push(bw[i]);
    if (i === 0) startup = fetchS;
    else if (fetchS > buffer) {
      stalled += fetchS - buffer;
      buffer = 0;
    } else buffer -= fetchS;
    buffer = Math.min(buffer + CHUNK_S, MAX_BUFFER_S);
  }
  let switches = 0;
  for (let i = 1; i < picks.length; i++) if (picks[i] !== picks[i - 1]) switches++;
  const avgLines = picks.reduce((a, q) => a + lines(q), 0) / picks.length;
  return { picks, startup, stalled, switches, avgLines };
}

// ---------------------------------------------------------------------------
// The long tail: how much a small cache can serve

/** A model: a million videos whose popularity falls off as 1/rank (a Zipf curve). */
export const CATALOG = 1_000_000;
export const CACHE_SHARES = [0.0001, 0.001, 0.01, 0.05, 0.2] as const;

/** 1 + 1/2 + … + 1/n. */
export function harmonic(n: number): number {
  if (n < 1000) {
    let s = 0;
    for (let k = 1; k <= n; k++) s += 1 / k;
    return s;
  }
  return Math.log(n) + 0.5772156649 + 1 / (2 * n) - 1 / (12 * n * n);
}

/** Share of plays served when the cache holds the most-watched `share` of videos. */
export const hitRate = (share: number) => harmonic(Math.round(CATALOG * share)) / harmonic(CATALOG);

// ---------------------------------------------------------------------------
// The encoding bill

export const SIZES = ["144p", "240p", "360p", "480p", "720p", "1080p", "1440p", "4K"] as const;
/** VP9 takes 5 times the computing to encode that H.264 does (YouTube, 2021). */
export const CODEC_WORK = { "H.264": 1, VP9: 5 } as const;
export type Codec = keyof typeof CODEC_WORK;

/** Hours of video uploaded every minute (YouTube, April 2021). */
export const UPLOAD_HOURS_PER_MIN = 500;

/** Hours of encoding every minute, counted in H.264 hours, for one size per entry in `sizes`. */
export function encodeLoad(sizes: number, codecs: Codec[]): { versions: number; work: number } {
  const perHour = codecs.reduce((a, c) => a + CODEC_WORK[c], 0) * sizes;
  return { versions: sizes * codecs.length, work: UPLOAD_HOURS_PER_MIN * perHour };
}

// ---------------------------------------------------------------------------
// The database: what Vitess was built for (vitess.io)

export const DB_STEPS: { title: string; text: string }[] = [
  { title: "One database", text: "Every read and write goes to a single MySQL server." },
  { title: "Add a copy for reads", text: "Traffic outgrows it, so writes go to the main server and reads to a copy of it." },
  { title: "More copies", text: "Reads outgrow the copy, so more copies are added." },
  { title: "Split the data", text: "Writes outgrow the main server, so the data is split across many servers by key. Now the app must know which server holds each row." },
  { title: "Vitess", text: "That knowledge moves out of the app into a layer in between. The app talks to Vitess as if it were one database." },
];

// ---------------------------------------------------------------------------
// Published figures

/** YouTube for Press: "on average, over 20 million videos uploaded daily" (no date given). */
export const VIDEOS_PER_DAY = 20e6;
/** YouTube's blog, 27 February 2017: the last official daily watch time. */
export const WATCH_HOURS_PER_DAY = 1e9;
/** YouTube for Press, from June 2025: Shorts daily views. A swipe past has counted as a view since 31 March 2025. */
export const SHORTS_VIEWS_PER_DAY = 200e9;
/** YouTube for Press: localized in over 100 countries, across 80 languages. */
export const COUNTRIES = 100;
export const LANGUAGES = 80;
/** Google Global Cache: "typically between 70-90% of cacheable traffic". */
export const GGC_SHARE = [0.7, 0.9] as const;
/** The VCU paper (ASPLOS 2021): improved efficiency over the earlier software. */
export const VCU_GAIN = [20, 33] as const;

const SECONDS = { second: 1, minute: 60, hour: 3600, day: 86_400 } as const;
export type Span = keyof typeof SECONDS;

/** Hours of video uploaded in a span, from 500 hours a minute. */
export const uploadedIn = (span: Span) => (UPLOAD_HOURS_PER_MIN * SECONDS[span]) / 60;

/** 1,157,407 → "1.2 million"; 6.9e10 → "69 billion"; 4,200 → "4,200"; 8.33 → "8.3". */
export function short(n: number): string {
  if (n >= 1e9) return `${Number((n / 1e9).toFixed(n >= 1e10 ? 0 : 1))} billion`;
  if (n >= 1e6) return `${Number((n / 1e6).toFixed(n >= 1e7 ? 0 : 1))} million`;
  if (n < 100) return String(Number(n.toFixed(1)));
  return Math.round(n).toLocaleString("en-US");
}
