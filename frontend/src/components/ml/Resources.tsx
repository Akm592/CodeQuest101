// "Learn more": hand-picked external links at the end of an ML page.
// Every link was opened and checked when it was added.

import { BookOpen, Code, ExternalLink, FileText, GraduationCap, Newspaper, Play } from "lucide-react";
import * as React from "react";

import { Surface } from "../ui/surface";
import { SectionTitle } from "./mathBlocks";

export type ResourceKind = "course" | "video" | "book" | "article" | "paper" | "docs";

export interface Resource {
  title: string;
  /** Who made it: a course, channel, author or library. */
  source: string;
  url: string;
  kind: ResourceKind;
  /** One sentence on why it's worth opening. */
  note: string;
}

const KIND: Record<ResourceKind, { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  course: { label: "Course", Icon: GraduationCap },
  video: { label: "Video", Icon: Play },
  book: { label: "Book", Icon: BookOpen },
  article: { label: "Article", Icon: Newspaper },
  paper: { label: "Paper", Icon: FileText },
  docs: { label: "Docs", Icon: Code },
};

export const Resources: React.FC<{ id: string; items: Resource[] }> = ({ id, items }) => (
  <section aria-labelledby={id} className="space-y-4">
    <SectionTitle id={id} kicker="Keep going" title="Resources">
      <p>Hand-picked places to go deeper. They're all free to read or watch, and they open in a new tab.</p>
    </SectionTitle>
    <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      {items.map((r) => {
        const { label, Icon } = KIND[r.kind];
        return (
          <li key={r.url} className="min-w-0">
            <Surface variant="card" radius="2xl" className="h-full p-0">
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="group flex h-full flex-col gap-1.5 rounded-2xl p-4 transition-colors hover:bg-ink/[0.04]">
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Icon className="h-3.5 w-3.5 text-primary" />
                  {label} · {r.source}
                </span>
                <span className="flex items-start gap-1.5 font-semibold text-foreground group-hover:text-primary">
                  {r.title}
                  <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
                </span>
                <span className="text-sm leading-relaxed text-muted-foreground">{r.note}</span>
              </a>
            </Surface>
          </li>
        );
      })}
    </ul>
  </section>
);
