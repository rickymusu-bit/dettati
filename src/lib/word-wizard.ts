import { collectionWords, themes, type Theme } from "./collections";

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
    id: "es-ES",
    name: "Spagnolo",
    contentLanguage: "es",
    requiredLocale: "es-ES",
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
  return theme === "calendar"
    ? "Giorni e mesi"
    : themes.find((item) => item.id === theme)!.name;
}

/** A small initial taxonomy. Existing vocabulary levels remain available in data. */
export function wizardTopics(
  language: WizardLanguage,
  selectedThemes: readonly Theme[],
): WordTopic[] {
  const lang = wizardLanguage(language).contentLanguage;
  const seasons = {
    en: ["spring", "summer", "autumn", "winter"],
    fr: ["printemps", "été", "automne", "hiver"],
    es: ["primavera", "verano", "otoño", "invierno"],
    de: ["Frühling", "Sommer", "Herbst", "Winter"],
  }[lang];
  const result: WordTopic[] = [];
  for (const theme of selectedThemes) {
    const words = collectionWords(lang, theme, "hard");
    const add = (id: string, name: string, items: string[]) =>
      result.push({ id: `${theme}.${id}`, theme, name, words: items });
    if (theme === "calendar") {
      add("days", "Giorni della settimana", words.slice(0, 7));
      add("months", "Mesi dell’anno", words.slice(10, 22));
      add("relative", "Ieri, oggi e domani", words.slice(7, 10));
      add("time", "Momenti della giornata", words.slice(22));
      add("seasons", "Stagioni", seasons);
    } else if (theme === "weather") {
      add("sky", "Cielo e condizioni", words.slice(0, 10));
      add("seasons", "Stagioni", seasons);
      add(
        "phenomena",
        "Fenomeni atmosferici",
        words.slice(10).filter((word) => !seasons.includes(word)),
      );
    } else if (theme === "colors") {
      add("colors", "Colori comuni", words.slice(0, 10));
      add("shades", "Tonalità e sfumature", words.slice(10));
    } else {
      const furniture = new Set(
        {
          en: [
            "bed",
            "table",
            "chair",
            "door",
            "sofa",
            "wardrobe",
            "window",
            "mirror",
            "carpet",
            "lamp",
            "sideboard",
            "bookshelf",
            "lampshade",
            "upholstery",
            "footstool",
            "mantelpiece",
          ],
          fr: [
            "lit",
            "table",
            "chaise",
            "porte",
            "canapé",
            "armoire",
            "fenêtre",
            "miroir",
            "tapis",
            "lampe",
            "commode",
            "buffet",
            "étagère",
            "abat-jour",
          ],
          es: [
            "cama",
            "mesa",
            "silla",
            "puerta",
            "sofá",
            "armario",
            "ventana",
            "espejo",
            "alfombra",
            "lámpara",
            "cómoda",
            "aparador",
            "estantería",
            "pantalla",
          ],
          de: [
            "Bett",
            "Tisch",
            "Stuhl",
            "Tür",
            "Sofa",
            "Schrank",
            "Fenster",
            "Spiegel",
            "Teppich",
            "Lampe",
            "Kommode",
            "Anrichte",
            "Bücherregal",
            "Lampenschirm",
            "Heizkörperverkleidung",
          ],
        }[lang],
      );
      add(
        "furniture",
        "Mobili e arredi",
        words.filter((word) => furniture.has(word)),
      );
      add(
        "objects",
        "Oggetti di tutti i giorni",
        words.filter((word) => !furniture.has(word)),
      );
    }
  }
  return result;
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
