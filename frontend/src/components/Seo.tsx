import { Helmet } from "react-helmet-async";
import { useLocation } from "react-router-dom";
import { articleJsonLd, DEFAULT_IMAGE, getSeoPage, SITE_URL } from "../lib/seo";

export default function Seo() {
  const { pathname } = useLocation();
  const page = getSeoPage(pathname);
  const url = `${SITE_URL}${page.path}`;
  const image = `${SITE_URL}${page.image ?? DEFAULT_IMAGE}`;
  const jsonLd = articleJsonLd(page);

  return (
    <Helmet>
      <title>{page.title}</title>
      <meta name="description" content={page.description} />
      <meta name="robots" content={page.index ? "index, follow" : "noindex, follow"} />
      {page.index && <link rel="canonical" href={url} />}
      <meta property="og:title" content={page.title} />
      <meta property="og:description" content={page.description} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content={page.article ? "article" : "website"} />
      {page.article && <meta property="article:published_time" content={page.article.published} />}
      {page.article?.updated && <meta property="article:modified_time" content={page.article.updated} />}
      <meta property="og:image" content={image} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:site_name" content="CodeQuest101" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={page.title} />
      <meta name="twitter:description" content={page.description} />
      <meta name="twitter:image" content={image} />
      {jsonLd && <script type="application/ld+json">{jsonLd}</script>}
    </Helmet>
  );
}
