import { fixedPlayback, type Difficulty } from "./difficulty";
import { loadRhythm, rhythmPreset, type RhythmSettings } from "./rhythm";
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
  rhythm: RhythmSettings;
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
  rhythm: rhythmPreset("beginner"),
  mode: "list",
  lang: "",
  voiceId: "",
  ...fixedPlayback,
  collectionId: "weather",
  collectionLanguage: "it",
  vocabularyLevel: "easy",
  wordCount: 0,
  contentLanguage: "it",
};
export const preferencesKey = "dettati.preferences.v1";

export function loadPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(preferencesKey) ?? "null");
    if (!stored || typeof stored !== "object") return { ...defaults };
    return {
      rhythm: loadRhythm(stored.rhythm),
      mode: stored.mode === "text" ? "text" : "list",
      lang:
        typeof stored.lang === "string"
          ? stored.lang.startsWith("es")
            ? "en-GB"
            : stored.lang
          : "",
      voiceId:
        typeof stored.voiceId === "string" &&
        !String(stored.lang).startsWith("es")
          ? stored.voiceId
          : "",
      ...fixedPlayback,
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
      wordCount: 0,
      contentLanguage:
        typeof stored.contentLanguage === "string" &&
        /^[a-z]{2,3}$/u.test(stored.contentLanguage)
          ? stored.contentLanguage === "es"
            ? "en"
            : stored.contentLanguage
          : typeof stored.lang === "string" &&
              /^[a-z]{2,3}(?:-|$)/iu.test(stored.lang)
            ? stored.lang.startsWith("es")
              ? "en"
              : stored.lang.split("-")[0].toLowerCase()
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
