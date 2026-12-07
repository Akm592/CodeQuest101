// The site's own pages, as the chat tutor sees them.
//
// When a chat answer is about something the site already teaches with a
// hand-built visualizer or article, the chat links to it: those pages are
// checked, interactive and free to show, unlike a generated trace. The backend
// can't import this TypeScript, so a copy lives at
// backend/app/data/site_pages.json; sitePages.test.ts fails when the two
// drift, and `UPDATE_SITE_PAGES=1 npx vitest run src/lib/sitePages.test.ts`
// rewrites the copy.

import { allVisualizations } from "../components/homepage/catalog";
import { ARTICLES, articlePath } from "./articles";

export interface SitePage {
  key: string;
  title: string;
  /** The catalogue's longer search title, when it has one: often names the examples used. */
  seoTitle?: string;
  path: string;
  /** The catalogue's own description, verbatim. */
  description: string;
}

export function sitePages(): SitePage[] {
  return [
    ...allVisualizations.map((v) => ({
      key: v.key,
      title: v.title,
      ...(v.seoTitle && { seoTitle: v.seoTitle }),
      path: `/visualize/${v.key}`,
      description: v.description,
    })),
    ...ARTICLES.map((a) => ({
      key: `article:${a.slug}`,
      title: a.title,
      path: articlePath(a.slug),
      description: a.description,
    })),
  ];
}
