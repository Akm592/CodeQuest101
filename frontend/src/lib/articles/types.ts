// An article is metadata plus a list of blocks: prose in Markdown, or an
// embedded interactive piece chosen by id (see components/articles/embeds.tsx).

export type EmbedId = "rsaToy" | "factoringRace" | "complexityMap" | "speedGap" | "lethalTrifecta" | "upiBreakIt" | "upiRetryStorm" | "certChainCheck" | "cryptoTimeline" | "latticeToy";

export type ArticleBlock = { type: "md"; text: string } | { type: "embed"; id: EmbedId };

export interface ArticleMeta {
  /** URL part: /articles/<slug>. Lowercase letters, digits and hyphens. */
  slug: string;
  title: string;
  /** One or two sentences, used for the list and the search-result snippet. */
  description: string;
  /** ISO date, YYYY-MM-DD. */
  published: string;
  readMinutes: number;
  tags: string[];
  /** Visualizer pages worth opening next. */
  related: { label: string; to: string }[];
}

export interface Article extends ArticleMeta {
  blocks: ArticleBlock[];
}
