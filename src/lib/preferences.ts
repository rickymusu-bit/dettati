import { difficultyPreset, isDifficulty, type Difficulty } from "./difficulty";
import type { Mode } from "./segments";
import {
  collectionLanguages,
  themes,
  vocabularyLevels,
  type CollectionId,
  type CollectionLanguage,
  type VocabularyLevel,
} from "./collections";

export interface Preferences {
  mode: Mode;
  lang: string;
  voiceId: string;
  difficulty: Difficulty;
  grouping: Difficulty;
  initialReading: boolean;
  finalReading: boolean;
  fullReadingRate: number;
  spokenPunctuation: boolean;
  rate: number;
  repetitions: number;
  repeatPause: number;
  writePause: number;
  collectionId: CollectionId;
  collectionLanguage: CollectionLanguage;
  vocabularyLevel: VocabularyLevel;
  wordCount: number;
  contentLanguage: string;
}
export const defaults: Preferences = {
  mode: "list",
  lang: "",
  voiceId: "",
  ...difficultyPreset("beginner"),
  collectionId: "weather",
  collectionLanguage: "it",
  vocabularyLevel: "easy",
  wordCount: 0,
  contentLanguage: "it",
};
export const preferencesKey = "dettati.preferences.v1";

function bounded(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  integer = false,
): number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max &&
    (!integer || Number.isInteger(value))
    ? value
    : fallback;
}
export function loadPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(preferencesKey) ?? "null");
    if (!stored || typeof stored !== "object") return { ...defaults };
    return {
      mode: stored.mode === "text" ? "text" : "list",
      lang: typeof stored.lang === "string" ? stored.lang : "",
      voiceId: typeof stored.voiceId === "string" ? stored.voiceId : "",
      difficulty: isDifficulty(stored.difficulty)
        ? stored.difficulty
        : "beginner",
      grouping: isDifficulty(stored.grouping) ? stored.grouping : "beginner",
      initialReading: stored.initialReading !== false,
      finalReading: stored.finalReading !== false,
      fullReadingRate: bounded(stored.fullReadingRate, 0.5, 1.5, 1),
      spokenPunctuation: stored.spokenPunctuation === true,
      rate: bounded(stored.rate, 0.5, 1.5, defaults.rate),
      repetitions: bounded(
        stored.repetitions,
        1,
        3,
        defaults.repetitions,
        true,
      ),
      repeatPause: bounded(stored.repeatPause, 0, 30, defaults.repeatPause),
      writePause: bounded(stored.writePause, 0, 120, defaults.writePause),
      collectionId: themes.some((theme) => theme.id === stored.collectionId)
        ? stored.collectionId
        : defaults.collectionId,
      collectionLanguage: collectionLanguages.includes(
        stored.collectionLanguage,
      )
        ? stored.collectionLanguage
        : defaults.collectionLanguage,
      vocabularyLevel: vocabularyLevels.some(
        (level) => level.id === stored.vocabularyLevel,
      )
        ? stored.vocabularyLevel
        : defaults.vocabularyLevel,
      wordCount: bounded(stored.wordCount, 0, 100000, defaults.wordCount, true),
      contentLanguage:
        typeof stored.contentLanguage === "string" &&
        /^[a-z]{2,3}$/u.test(stored.contentLanguage)
          ? stored.contentLanguage
          : typeof stored.lang === "string" &&
              /^[a-z]{2,3}(?:-|$)/iu.test(stored.lang)
            ? stored.lang.split("-")[0].toLowerCase()
            : defaults.contentLanguage,
    };
  } catch {
    return { ...defaults };
  }
}
export function savePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(preferences));
  } catch {
    /* Private browsing or a full storage must not block the dictation. */
  }
}
