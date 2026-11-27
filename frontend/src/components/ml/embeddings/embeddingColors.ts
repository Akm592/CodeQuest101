// One colour per toy group and per handbook topic, shared across the Embeddings page.

import type { Group } from "../../../lib/ml/embeddings";
import { C } from "../colors";

export const GROUP_COLOR: Record<Group, string> = { royalty: C.violet, people: C.sky, animals: C.green, food: C.amber };

export const TOPIC_COLOR: Record<string, string> = { returns: C.teal, refunds: C.violet, delivery: C.sky, warranty: C.amber, question: C.fg };
