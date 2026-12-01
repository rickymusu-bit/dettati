import { catalogTextSegments } from "./library";
import { wordKey } from "../../shared/word-key";
import { themes } from "./collections";
import { segmentText } from "./segments";
import { wizardLanguages, wizardTopics } from "./word-wizard";
import { rateFor, type Pronunciation } from "../../shared/rhythm";

export const previewText: Record<string, string> = {
  en: "Hello! Listen and write at your own pace. Sun, school, thought.",
  fr: "Bonjour ! Écoute et écris à ton rythme. Soleil, école, cœur.",

  de: "Hallo! Höre zu und schreibe in deinem Tempo. Sonne, Schule, schön.",
};

export const predefinedTexts: Record<string, string> = {
  en: "Today is Monday. In the morning, I open the window. The sky is blue. Tomorrow I will visit a friend.",
  fr: "Aujourd’hui, c’est lundi. Le matin, j’ouvre la fenêtre. Le ciel est bleu. Demain, je rendrai visite à un ami.",

  de: "Heute ist Montag. Am Morgen öffne ich das Fenster. Der Himmel ist blau. Morgen besuche ich einen Freund.",
};

export function predefinedListSegments(locale: string): string[] {
  const language = wizardLanguages.find((item) => item.contentLanguage === locale.split("-")[0]);
  return language ? [...new Set(wizardTopics(language.id, themes.map((theme) => theme.id)).flatMap((topic) => topic.words).map(wordKey))] : [];
}

/** Public material only. User drafts must never be added to the static catalog. */
export function predefinedSegments(locale: string, includeRhythm = false): string[] {
  const language = wizardLanguages.find(
    (item) => item.contentLanguage === locale.split("-")[0],
  );
  if (!language) return [];
  return [
    ...new Set(
      [
        ...predefinedListSegments(locale),
        ...segmentText(predefinedTexts[language.contentLanguage], locale),
        previewText[language.contentLanguage],
        ...catalogTextSegments(locale, includeRhythm),
      ].map((text) => wordKey(text)),
    ),
  ];
}

export function recordingKey(voice: string, text: string, pronunciation: Pronunciation = "natural") {
  return JSON.stringify(pronunciation === "natural" || pronunciation.startsWith("reading-") && rateFor(voice, pronunciation) === 1 ? [voice, wordKey(text)] : [voice, wordKey(text), pronunciation, rateFor(voice, pronunciation)]);
}

const indexes = new Map<string, Map<string, string>>();
export function canonicalSegment(
  text: string,
  locale: string,
): string | undefined {
  let index = indexes.get(locale);
  if (!index) {
    index = new Map(
      predefinedSegments(locale, true).map((item) => [wordKey(item), item]),
    );
    indexes.set(locale, index);
  }
  return index.get(wordKey(text));
}
