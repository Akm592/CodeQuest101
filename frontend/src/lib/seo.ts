import { allVisualizations } from "../components/homepage/catalog";
import { ADVANCED_CHAPTERS } from "./advancedRag/curriculum";
import { ARTICLES, articlePath } from "./articles";
import { AGENT_CHAPTERS } from "./aiAgents/curriculum";
import { NEETCODE_PATH } from "./learningPath";

export const SITE_URL = "https://codequest101.vercel.app";

export interface SeoPage {
  path: string;
  title: string;
  description: string;
  index: boolean;
  /** Picture for shared links, 1200x630, made by scripts/og-images.mjs. */
  image?: string;
  /** Set for articles: the dates and headline that search engines and social cards read. */
  article?: { headline: string; published: string; updated?: string; tags: string[] };
}

export const DEFAULT_IMAGE = "/og/default.png";

export const publicPages: SeoPage[] = [
  {
    path: "/",
    title: "Algorithm & Data Structure Visualizer | CodeQuest101",
    description: "Learn algorithms, data structures, coding interview patterns and machine learning with free interactive visualizations and an AI tutor. No account needed to start.",
    index: true,
  },
  {
    path: "/visualizations",
    title: "Browse Algorithm, DSA & ML Visualizers | CodeQuest101",
    description: "Browse free visualizers for sorting, binary search, linked lists, trees, graphs, interview patterns and machine learning. Explore each topic step by step.",
    index: true,
  },
  {
    path: NEETCODE_PATH,
    title: "Coding Interview Patterns Visualized, Step by Step | CodeQuest101",
    description: "Learn 18 coding interview patterns one at a time across 150 classic problems, from arrays and hashing to bit manipulation, with animated step-by-step visualizations and Python solutions.",
    index: true,
  },
  {
    path: "/about",
    title: "About CodeQuest101 | Learn Algorithms Visually",
    description: "Meet the developer behind CodeQuest101, a free learning platform for interactive algorithm, data structure and machine learning visualizations.",
    index: true,
  },
  {
    path: "/articles",
    title: "Articles: Algorithms, Complexity and Cryptography Explained | CodeQuest101",
    description: "Short explainers on the ideas behind the visualizers, such as P vs NP and RSA, each with interactive pieces to try as you read.",
    index: true,
  },
  ...ARTICLES.map((article) => ({
    path: articlePath(article.slug),
    title: `${article.seoTitle ?? article.title} | CodeQuest101`,
    description: article.description,
    index: true,
    image: `/og/${article.slug}.png`,
    article: { headline: article.title, published: article.published, updated: article.updated, tags: article.tags },
  })),
  ...allVisualizations.map((viz) => ({
    path: `/visualize/${viz.key}`,
    title: `${viz.seoTitle ?? `${viz.title} Visualizer`} | CodeQuest101`,
    description: viz.description,
    index: true,
  })),
  ...ADVANCED_CHAPTERS.map((chapter) => ({
    path: `/visualize/advancedRag/${chapter.slug}`,
    title: `${chapter.title} | Advanced RAG | CodeQuest101`,
    description: chapter.summary,
    index: true,
  })),
  ...AGENT_CHAPTERS.map((chapter) => ({
    path: `/visualize/aiAgents/${chapter.slug}`,
    title: `${chapter.title} | AI Agents & Tool Calling | CodeQuest101`,
    description: chapter.summary,
    index: true,
  })),
];

export const utilityPages: SeoPage[] = [
  { path: "/chat", title: "AI Coding Tutor", description: "Ask the CodeQuest101 AI tutor about algorithms, data structures and your code." },
  { path: "/progress", title: "My Progress", description: "See which CodeQuest101 topics and design problems you have finished, and what is left." },
  { path: "/login", title: "Log In", description: "Log in to your CodeQuest101 account." },
  { path: "/signup", title: "Create an Account", description: "Create your CodeQuest101 account." },
  { path: "/forgot-password", title: "Reset Password", description: "Reset your CodeQuest101 account password." },
  { path: "/auth/callback", title: "Signing In", description: "Complete your CodeQuest101 sign-in." },
].map((page) => ({ ...page, title: `${page.title} | CodeQuest101`, index: false }));

export function getSeoPage(pathname: string): SeoPage {
  const path = pathname.replace(/\/+$/, "") || "/";
  return [...publicPages, ...utilityPages].find((page) => page.path === path) ?? {
    path,
    title: "Page Not Found | CodeQuest101",
    description: "This page could not be found. Browse CodeQuest101's interactive algorithm and data structure visualizers.",
    index: false,
  };
}

/** Google's Article markup (https://developers.google.com/search/docs/appearance/structured-data/article). */
export function articleJsonLd(page: SeoPage): string | null {
  if (!page.article) return null;
  const { headline, published, updated } = page.article;
  const site = { "@type": "Organization", name: "CodeQuest101", url: SITE_URL };
  // The dates are days in India, where the site is run.
  const day = (iso: string) => `${iso}T00:00:00+05:30`;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline,
    description: page.description,
    image: [`${SITE_URL}${page.image ?? DEFAULT_IMAGE}`],
    datePublished: day(published),
    dateModified: day(updated ?? published),
    author: { ...site, url: `${SITE_URL}/about` },
    publisher: site,
    mainEntityOfPage: `${SITE_URL}${page.path}`,
  }).replace(/</g, "\\u003c");
}
