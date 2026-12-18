import { Link } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import { categories, groupVisualizations, type Visualization, visualizations } from "./homepage/catalog";
import { SystemDesignDirectory } from "./systemDesign/section";

function CardList({ items, Title }: { items: Visualization[]; Title: "h3" | "h4" }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((viz) => (
        <li key={viz.key}>
          <Link to={`/visualize/${viz.key}`} className="glass glass-hover block h-full rounded-2xl p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <Title className="mb-2 text-lg font-semibold">{viz.seoTitle ?? `${viz.title} Visualizer`}</Title>
            <p className="text-sm leading-relaxed text-muted-foreground">{viz.description}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function VisualizationDirectory() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header />
      <main className="container mx-auto flex-1 space-y-12 px-4 pb-16 pt-28">
        <div className="max-w-3xl space-y-4">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Algorithm, data structure and ML visualizers</h1>
          <p className="text-lg text-muted-foreground">Choose a topic, explore its explanation and watch the steps unfold. These interactive learning tools are free to use.</p>
        </div>
        {categories.map((category) => (
          <section key={category.key} aria-labelledby={`directory-${category.key}`} className="space-y-5">
            <h2 id={`directory-${category.key}`} className="scroll-mt-28 text-2xl font-semibold">{category.title}</h2>
            {category.key === "systemDesign" ? <SystemDesignDirectory /> : (() => {
              const { loose, groups } = groupVisualizations(visualizations[category.key]);
              if (!groups.length) return <CardList items={loose} Title="h3" />;
              return (
                <>
                  <nav aria-label={`${category.title} groups`} className="flex flex-wrap gap-2 text-sm">
                    {groups.map((g) => (
                      <a key={g.key} href={`#directory-${category.key}-${g.key}`} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
                        {g.title} <span className="text-muted-foreground">{g.items.length}</span>
                      </a>
                    ))}
                  </nav>
                  {loose.length > 0 && <CardList items={loose} Title="h3" />}
                  {groups.map((g) => (
                    <section key={g.key} aria-labelledby={`directory-${category.key}-${g.key}`} className="space-y-4 pt-2">
                      <div className="space-y-1">
                        <h3 id={`directory-${category.key}-${g.key}`} className="scroll-mt-28 text-xl font-semibold">
                          {g.title}
                        </h3>
                        <p className="text-sm text-muted-foreground">{g.blurb}</p>
                      </div>
                      <CardList items={g.items} Title="h4" />
                    </section>
                  ))}
                </>
              );
            })()}
          </section>
        ))}
      </main>
      <Footer />
    </div>
  );
}
