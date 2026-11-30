import levels from "../content/topic-cefr.json";
import type { WordTopic, WizardLanguage } from "./word-wizard";
const order = ["A1", "A2", "B1", "B2", "C1", "C2"];
/** Editorial vocabulary ranges, not a certification or an age equivalence. */
export function topicCefr(
  language: WizardLanguage,
  topic: string,
): readonly string[] {
  const entries = levels as Record<string, Record<string, string[]>>;
  const range = entries[language]?.[topic];
  if (!range) throw new Error(`Livello CEFR mancante: ${language}/${topic}`);
  return range;
}
export function cefrRange(
  language: WizardLanguage,
  topics: readonly WordTopic[],
) {
  if (!topics.length) return "Da definire";
  const values = topics
    .flatMap((t) => [...topicCefr(language, t.id)])
    .map((v) => order.indexOf(v));
  const low = order[Math.min(...values)],
    high = order[Math.max(...values)];
  return low === high ? low : `${low}–${high}`;
}
