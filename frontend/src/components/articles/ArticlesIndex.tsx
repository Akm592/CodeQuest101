import { ArrowRight, Calendar, Clock } from "lucide-react";
import { Link } from "react-router-dom";

import { ARTICLES, articlePath, formatDate } from "../../lib/articles";
import Footer from "../Footer";
import Header from "../Header";
import { Surface } from "../ui/surface";

export default function ArticlesIndex() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header />
      <main className="container mx-auto flex-1 px-4 pb-20 pt-28">
        <div className="mx-auto max-w-4xl">
          <nav aria-label="Breadcrumb" className="mb-5 text-sm text-muted-foreground">
            <Link to="/" className="text-primary hover:underline">Home</Link>
            <span aria-hidden="true"> › </span>
            Articles
          </nav>
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">Articles</p>
          <h1 className="mb-4 text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">Ideas worth reading, with things to play with</h1>
          <p className="mb-10 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Short explainers on the ideas behind the visualizers, each with interactive pieces you can try as you read.
          </p>
          <ul className="space-y-4">
            {ARTICLES.map((a) => (
              <li key={a.slug}>
                <Surface variant="card" radius="2xl" className="p-0">
                  <Link to={articlePath(a.slug)} className="group block space-y-3 rounded-2xl p-5 transition-colors hover:bg-white/[0.04] sm:p-6">
                    <div className="flex flex-wrap gap-2">
                      {a.tags.map((t) => (
                        <span key={t} className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{t}</span>
                      ))}
                    </div>
                    <h2 className="text-2xl font-bold tracking-tight text-foreground group-hover:text-primary">{a.title}</h2>
                    <p className="leading-relaxed text-muted-foreground">{a.description}</p>
                    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" /> {formatDate(a.published)}</span>
                      <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" /> {a.readMinutes} min read</span>
                      <span className="ml-auto flex items-center gap-1 font-medium text-primary">Read <ArrowRight className="h-4 w-4" /></span>
                    </p>
                  </Link>
                </Surface>
              </li>
            ))}
          </ul>
        </div>
      </main>
      <Footer />
    </div>
  );
}
