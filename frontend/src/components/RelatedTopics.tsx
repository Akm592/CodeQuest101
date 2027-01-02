// A few pages worth opening next, each with the reason. The list is in
// lib/relatedTopics.ts.

import { ArrowRight } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import { RELATED_TOPICS } from "../lib/relatedTopics";
import { allVisualizations } from "./homepage/catalog";
import { Surface } from "./ui/surface";

export default function RelatedTopics({ topicKey }: { topicKey: string }) {
  const chapter = useLocation().pathname.split("/")[3];
  const links = RELATED_TOPICS[topicKey];
  if (chapter || !links) return null;
  return (
    <Surface variant="card" radius="2xl" className="mx-auto mt-12 max-w-3xl space-y-3 border border-ink/[0.1] p-5">
      <h2 className="text-lg font-semibold text-foreground">Related topics</h2>
      <ul className="space-y-3">
        {links.map(({ key, why }) => (
          <li key={key}>
            <Link to={`/visualize/${key}`} className="group block min-h-11 rounded-lg">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-primary group-hover:underline">
                {allVisualizations.find((v) => v.key === key)?.title} <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </span>
              <span className="block text-sm leading-relaxed text-muted-foreground">{why}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Surface>
  );
}
