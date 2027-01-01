import { ArrowRight, Calendar, Clock } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { findArticle, formatDate } from "../../lib/articles";
import NotFoundPage from "../404";
import Footer from "../Footer";
import Header from "../Header";
import { Surface } from "../ui/surface";
import { EMBEDS } from "./embeds";
import Prose from "./Prose";

export default function ArticlePage() {
  const { slug } = useParams();
  const article = findArticle(slug);
  if (!article) return <NotFoundPage />;

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header />
      <main className="container mx-auto flex-1 px-4 pb-20 pt-28">
        <article className="mx-auto max-w-4xl">
          <nav aria-label="Breadcrumb" className="mb-5 text-sm text-muted-foreground">
            <Link to="/" className="text-primary hover:underline">Home</Link>
            <span aria-hidden="true"> › </span>
            <Link to="/articles" className="text-primary hover:underline">Articles</Link>
          </nav>
          <header className="mb-8 space-y-4">
            <div className="flex flex-wrap gap-2">
              {article.tags.map((t) => (
                <span key={t} className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                  {t}
                </span>
              ))}
            </div>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-5xl">{article.title}</h1>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" /> <time dateTime={article.published}>{formatDate(article.published)}</time></span>
              {article.updated && <span>Updated <time dateTime={article.updated}>{formatDate(article.updated)}</time></span>}
              <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" /> {article.readMinutes} min read</span>
            </p>
          </header>

          <div>
            {article.blocks.map((block, i) =>
              block.type === "md" ? (
                <div key={i} className="max-w-3xl">
                  <Prose text={block.text} />
                </div>
              ) : (
                <div key={i}>{EMBEDS[block.id]}</div>
              ),
            )}
          </div>

          {article.related.length > 0 && (
            <Surface variant="card" radius="2xl" className="mt-12 space-y-3 p-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">Keep exploring</p>
              <ul className="flex flex-wrap gap-3">
                {article.related.map((r) => (
                  <li key={r.to}>
                    <Link to={r.to} className="glass-pill glass-hover inline-flex min-h-9 items-center gap-1.5 px-4 text-sm text-foreground">
                      {r.label} <ArrowRight className="h-4 w-4" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Surface>
          )}
        </article>
      </main>
      <Footer />
    </div>
  );
}
