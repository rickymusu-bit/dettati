export interface Voice {
  id: string;
  name: string;
  lang: string;
  local: boolean;
}

export interface SpeechRequest {
  pronunciation?: import("../../shared/rhythm").Pronunciation;
  text: string;
  voice: Voice;
  rate: number;
  onEnd: () => void;
  onError: (message: string) => void;
}

/** Local playback of predefined recordings. */
export interface SpeechEngine {
  readonly supported: boolean;
  voices(): Voice[];
  subscribeVoices(listener: () => void): () => void;
  speak(request: SpeechRequest): void;
  cancel(): void;
}

export function canonicalLanguage(lang: string): string {
  try {
    return Intl.getCanonicalLocales(lang.replaceAll("_", "-"))[0];
  } catch {
    return lang;
  }
}
