// What the study tracker counts: every page in the catalogue except the two
// practice tools (the Playground is never "finished", and Design Problems is
// counted problem by problem). New catalogue pages are counted automatically.

import { categories, visualizations, type CategoryKey, type Visualization } from "../../components/homepage/catalog";

const TOOLS = new Set(["playground", "designProblems"]);
const ORDER: CategoryKey[] = ["interviewPatterns", "algorithms", "dataStructures", "machineLearning", "systemDesign"];

export interface TopicSection {
  key: CategoryKey;
  title: string;
  topics: Visualization[];
}

export const TOPIC_SECTIONS: TopicSection[] = ORDER.map((key) => ({
  key,
  title: categories.find((c) => c.key === key)?.title ?? key,
  topics: visualizations[key].filter((v) => !TOOLS.has(v.key)),
}));

export interface TopicPlace {
  topic: Visualization;
  section: TopicSection;
  prev?: Visualization;
  next?: Visualization;
}

/** Where a page sits in its section, or null when the tracker doesn't count it. */
export function topicPlace(key: string): TopicPlace | null {
  for (const section of TOPIC_SECTIONS) {
    const i = section.topics.findIndex((t) => t.key === key);
    if (i >= 0) return { topic: section.topics[i], section, prev: section.topics[i - 1], next: section.topics[i + 1] };
  }
  return null;
}

/** The topic to carry on with: the next unfinished one after the last topic marked, or else the first unfinished one. */
export function continueWith(done: ReadonlyMap<string, number>): TopicPlace | null {
  let last: TopicPlace | null = null;
  let at = -1;
  for (const [key, when] of done) {
    const place = when > at ? topicPlace(key) : null;
    if (place) [last, at] = [place, when];
  }
  const open = (t: Visualization) => !done.has(t.key);
  if (last) {
    const { topics } = last.section;
    const i = topics.indexOf(last.topic);
    const next = [...topics.slice(i + 1), ...topics.slice(0, i)].find(open);
    if (next) return topicPlace(next.key);
  }
  const first = TOPIC_SECTIONS.flatMap((s) => s.topics).find(open);
  return first ? topicPlace(first.key) : null;
}
