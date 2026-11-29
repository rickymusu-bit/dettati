import { wordKey } from "../../shared/word-key";
import { themes } from "./collections";
import { segmentText } from "./segments";
import { wizardLanguages, wizardTopics } from "./word-wizard";

export const previewText: Record<string, string> = {
  en: "Hello! Listen and write at your own pace. Sun, school, thought.",
  fr: "Bonjour ! Écoute et écris à ton rythme. Soleil, école, cœur.",
  es: "¡Hola! Escucha y escribe a tu ritmo. Sol, escuela, corazón.",
  de: "Hallo! Höre zu und schreibe in deinem Tempo. Sonne, Schule, schön.",
};

export const predefinedTexts: Record<string, string> = {
  en: "Today is Monday. In the morning, I open the window. The sky is blue. Tomorrow I will visit a friend.",
  fr: "Aujourd’hui, c’est lundi. Le matin, j’ouvre la fenêtre. Le ciel est bleu. Demain, je rendrai visite à un ami.",
  es: "Hoy es lunes. Por la mañana, abro la ventana. El cielo es azul. Mañana visitaré a un amigo.",
  de: "Heute ist Montag. Am Morgen öffne ich das Fenster. Der Himmel ist blau. Morgen besuche ich einen Freund.",
};

/** Public material only. User drafts must never be added to the static catalog. */
export function predefinedSegments(locale: string): string[] {
  const language = wizardLanguages.find(
    (item) => item.contentLanguage === locale.split("-")[0],
  );
  if (!language) return [];
  return [
    ...new Set(
      [
        ...wizardTopics(
          language.id,
          themes.map((theme) => theme.id),
        ).flatMap((topic) => topic.words),
        ...segmentText(predefinedTexts[language.contentLanguage], locale),
        previewText[language.contentLanguage],
      ].map((text) => wordKey(text)),
    ),
  ];
}

export function recordingKey(voice: string, text: string) {
  return JSON.stringify([voice, wordKey(text)]);
}

const indexes = new Map<string, Map<string, string>>();
export function canonicalSegment(
  text: string,
  locale: string,
): string | undefined {
  let index = indexes.get(locale);
  if (!index) {
    index = new Map(
      predefinedSegments(locale).map((item) => [wordKey(item), item]),
    );
    indexes.set(locale, index);
  }
  return index.get(wordKey(text));
}
export function predefinedWords(locale: string): Set<string> {
  const language = wizardLanguages.find(
    (item) => item.contentLanguage === locale.split("-")[0],
  );
  return new Set(
    language
      ? wizardTopics(
          language.id,
          themes.map((theme) => theme.id),
        )
          .flatMap((topic) => topic.words)
          .map(wordKey)
      : [],
  );
}
