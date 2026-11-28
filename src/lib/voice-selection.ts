import { canonicalLanguage, type Voice } from "./speech";

export function languageOf(locale: string): string {
  return canonicalLanguage(locale).split("-")[0].toLowerCase();
}

/** Content owns the language. Only voices for that language may be selected. */
export function selectContentVoice(
  voices: readonly Voice[],
  contentLanguage: string,
  previousLocale: string,
  previousVoiceId: string,
): { lang: string; voiceId: string } {
  const language = languageOf(contentLanguage);
  const matching = voices
    .filter((voice) => languageOf(voice.lang) === language)
    .sort((a, b) => Number(b.local) - Number(a.local));
  if (languageOf(previousLocale) === language) {
    const exact = matching.filter((voice) => voice.lang === previousLocale);
    // Preserve explicit regional choices, including a voice that went missing.
    if (previousVoiceId || exact.length || previousLocale !== language) {
      return {
        lang: previousLocale,
        voiceId: previousVoiceId || exact[0]?.id || "",
      };
    }
  }
  const best = matching[0];
  return { lang: best?.lang ?? language, voiceId: best?.id ?? "" };
}
