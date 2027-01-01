// Article prose: Markdown styled to match the site, with internal links routed client-side.

import { Link } from "react-router-dom";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

const components: Components = {
  h2: ({ children }) => <h2 className="mb-3 mt-10 text-2xl font-bold tracking-tight text-foreground">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-2 mt-6 text-lg font-semibold text-foreground">{children}</h3>,
  p: ({ children }) => <p className="mb-4 leading-relaxed text-muted-foreground">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  ul: ({ children }) => <ul className="mb-4 list-disc space-y-2 pl-6 leading-relaxed text-muted-foreground marker:text-primary/70">{children}</ul>,
  ol: ({ children }) => <ol className="mb-4 list-decimal space-y-2 pl-6 leading-relaxed text-muted-foreground marker:text-primary/70">{children}</ol>,
  blockquote: ({ children }) => <blockquote className="mb-4 border-l-2 border-primary/60 pl-4 italic text-muted-foreground">{children}</blockquote>,
  code: ({ children }) => <code className="rounded bg-ink/10 px-1.5 py-0.5 font-mono text-[0.9em] text-foreground">{children}</code>,
  pre: ({ children }) => <pre className="mb-4 overflow-x-auto rounded-xl border border-ink/10 bg-well/20 p-4 text-sm leading-relaxed [&_code]:bg-transparent [&_code]:p-0">{children}</pre>,
  table: ({ children }) => (
    <div className="mb-6 mt-4 overflow-x-auto rounded-xl border border-border">
      <table className="w-full border-collapse text-left text-sm leading-relaxed">{children}</table>
    </div>
  ),
  th: ({ children }) => <th scope="col" className="bg-ink/[0.04] px-3 py-2 font-semibold text-foreground">{children}</th>,
  td: ({ children }) => <td className="border-t border-border px-3 py-2 align-top text-muted-foreground">{children}</td>,
  a: ({ href = "", children }) =>
    href.startsWith("/") ? (
      <Link to={href} className="text-primary underline-offset-2 hover:underline">
        {children}
      </Link>
    ) : (
      <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-2 hover:underline">
        {children}
      </a>
    ),
};

export default function Prose({ text }: { text: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {text}
    </ReactMarkdown>
  );
}
