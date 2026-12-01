import additionalTopics from "../content/topics.json";
import { themes, type Theme } from "./collections";

export const wizardLanguages = [
  {
    id: "en-GB",
    name: "Inglese",
    contentLanguage: "en",
    requiredLocale: "en-GB",
  },
  {
    id: "fr",
    name: "Francese",
    contentLanguage: "fr",
    requiredLocale: undefined,
  },
  {
    id: "de-DE",
    name: "Tedesco",
    contentLanguage: "de",
    requiredLocale: "de-DE",
  },
] as const;
export type WizardLanguage = (typeof wizardLanguages)[number]["id"];
export function wizardLanguage(language: WizardLanguage) {
  return wizardLanguages.find((item) => item.id === language)!;
}
export interface WordTopic {
  id: string;
  theme: Theme;
  name: string;
  words: string[];
}
export interface WordEntry {
  text: string;
}
export interface ReviewDraft {
  mode: "theme" | "mix";
  themeIds: Theme[];
  topicSelections: Record<string, boolean>;
  topicIds: string[];
  entries: WordEntry[];
  omitted: string[];
  text: string;
}
export interface WizardState {
  step: 1 | 2 | 3;
  language: WizardLanguage;
  kind: "theme" | "mix";
  themeIds: Theme[];
  drafts: Record<string, ReviewDraft>;
}
export function createWizardState(
  language: WizardLanguage = "en-GB",
): WizardState {
  return {
    step: 1,
    language,
    kind: "theme",
    themeIds: ["calendar"],
    drafts: {},
  };
}
export function wizardKey(
  state: Pick<WizardState, "language" | "kind" | "themeIds">,
): string {
  if (state.kind === "mix") return `${state.language}:mix`;
  return `${state.language}:${state.kind}:${[...state.themeIds].sort().join(",")}`;
}
export function wizardThemeName(theme: Theme): string {
  return themes.find((item) => item.id === theme)!.name;
}

/** A small initial taxonomy. Existing vocabulary levels remain available in data. */
export function wizardTopics(
  language: WizardLanguage,
  selectedThemes: readonly Theme[],
): WordTopic[] {
  const lang = wizardLanguage(language).contentLanguage;
  return selectedThemes.flatMap((theme) => additionalTopics
    .filter((topic) => topic.theme === theme && topic.words[lang].length > 0)
    .sort((a, b) => (a.order?.[lang] ?? 0) - (b.order?.[lang] ?? 0))
    .map((topic) => ({ id: `${theme}.${topic.id}`, theme, name: topic.name, words: topic.words[lang] })));
}

function topicWords(
  topics: readonly WordTopic[],
  topicIds: readonly string[],
): string[] {
  return [
    ...new Set(
      topics
        .filter((topic) => topicIds.includes(topic.id))
        .flatMap((topic) => topic.words),
    ),
  ];
}
export function createReview(
  topics: readonly WordTopic[],
  mode: ReviewDraft["mode"] = topics.length ? "theme" : "mix",
): ReviewDraft {
  const topicIds = topics.map((topic) => topic.id);
  const words = topicWords(topics, topicIds);
  return {
    mode,
    themeIds: [...new Set(topics.map((topic) => topic.theme))],
    topicSelections: Object.fromEntries(topicIds.map((id) => [id, true])),
    topicIds,
    entries: words.map((text) => ({ text })),
    omitted: [],
    text: words.join("\n"),
  };
}
export function changeReviewTopics(
  draft: ReviewDraft,
  topics: readonly WordTopic[],
  topicIds: string[],
): ReviewDraft {
  const pool = topicWords(topics, topicIds);
  const entries = draft.entries.filter((entry) => pool.includes(entry.text));
  const existing = new Set(entries.map((entry) => entry.text));
  for (const word of pool) {
    if (!draft.omitted.includes(word) && !existing.has(word)) {
      entries.push({ text: word });
      existing.add(word);
    }
  }
  return {
    ...draft,
    topicSelections: {
      ...draft.topicSelections,
      ...Object.fromEntries(
        topics.map((topic) => [topic.id, topicIds.includes(topic.id)]),
      ),
    },
    topicIds,
    entries,
    text: entries.map((entry) => entry.text).join("\n"),
  };
}
export function removeReviewEntry(
  draft: ReviewDraft,
  index: number,
): ReviewDraft {
  const removed = draft.entries[index];
  if (!removed) return draft;
  const entries = draft.entries.filter((_, position) => position !== index);
  const omitted = [...new Set([...draft.omitted, removed.text])];
  return {
    ...draft,
    entries,
    omitted,
    text: entries.map((entry) => entry.text).join("\n"),
  };
}
