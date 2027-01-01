// Articles that build on a visualizer, shown at the end of its page. The link
// back comes from each article's own `related` list, so there is one list to keep.

import { FileText } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import { articlePath, articlesAbout } from "../../lib/articles";
import { Surface } from "../ui/surface";

export default function RelatedArticles({ topicKey }: { topicKey: string }) {
  const chapter = useLocation().pathname.split("/")[3];
  const articles = articlesAbout(topicKey);
  if (chapter || articles.length === 0) return null;
  return (
    <Surface variant="card" radius="2xl" className="mx-auto mt-12 max-w-3xl space-y-3 border border-ink/[0.1] p-5">
      <h2 className="text-lg font-semibold text-foreground">Related articles</h2>
      <ul className="space-y-1">
        {articles.map((a) => (
          <li key={a.slug}>
            <Link to={articlePath(a.slug)} className="inline-flex min-h-11 items-center gap-2 text-sm text-primary hover:underline">
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" /> {a.title}
            </Link>
          </li>
        ))}
      </ul>
    </Surface>
  );
}
