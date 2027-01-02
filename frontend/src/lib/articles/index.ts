import { aiCybersecurity } from "./aiCybersecurity";
import { azureIndigoOutage } from "./azureIndigoOutage";
import { bankCyberattacks } from "./bankCyberattacks";
import { p256Deadlines } from "./p256Deadlines";
import { promptInjection } from "./promptInjection";
import { rsaNpHard } from "./rsaNpHard";
import { tspNpHard } from "./tspNpHard";
import type { Article } from "./types";
import { upiMoneyDebited } from "./upiMoneyDebited";

export type { Article, ArticleBlock, ArticleMeta, EmbedId } from "./types";

/** Newest first. Add a post by creating its file and listing it here. */
export const ARTICLES: Article[] = [rsaNpHard, aiCybersecurity, promptInjection, upiMoneyDebited, p256Deadlines, bankCyberattacks, tspNpHard, azureIndigoOutage].sort((a, b) => b.published.localeCompare(a.published));

export const articlePath = (slug: string) => `/articles/${slug}`;
export const findArticle = (slug: string | undefined) => ARTICLES.find((a) => a.slug === slug);

/** Articles that list this visualizer as worth opening next. */
export const articlesAbout = (vizKey: string) => ARTICLES.filter((a) => a.related.some((r) => r.to === `/visualize/${vizKey}`));

export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
