import { aiCybersecurity } from "./aiCybersecurity";
import { rsaNpHard } from "./rsaNpHard";
import type { Article } from "./types";

export type { Article, ArticleBlock, ArticleMeta, EmbedId } from "./types";

/** Newest first. Add a post by creating its file and listing it here. */
export const ARTICLES: Article[] = [rsaNpHard, aiCybersecurity].sort((a, b) => b.published.localeCompare(a.published));

export const articlePath = (slug: string) => `/articles/${slug}`;
export const findArticle = (slug: string | undefined) => ARTICLES.find((a) => a.slug === slug);

export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
