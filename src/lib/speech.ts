export interface Voice {
  id: string;
  name: string;
  lang: string;
  local: boolean;
}

export interface SpeechRequest {
  text: string;
  voice: Voice;
  rate: number;
  onEnd: () => void;
  onError: (message: string) => void;
}

/** Providers may cache generated audio per segment here in future implementations. */
export interface SpeechEngine {
  readonly supported: boolean;
  voices(): Voice[];
  subscribeVoices(listener: () => void): () => void;
  speak(request: SpeechRequest): void;
  cancel(): void;
}

function voiceId(voice: SpeechSynthesisVoice): string {
  return JSON.stringify([voice.voiceURI, voice.lang, voice.name]);
}

export function canonicalLanguage(lang: string): string {
  try {
    return Intl.getCanonicalLocales(lang.replaceAll("_", "-"))[0];
  } catch {
    return lang;
  }
}

export class BrowserSpeechEngine implements SpeechEngine {
  private synthesis =
    typeof window !== "undefined" ? window.speechSynthesis : undefined;
  private active: SpeechSynthesisUtterance | null = null;
  readonly supported =
    !!this.synthesis && typeof SpeechSynthesisUtterance !== "undefined";

  voices(): Voice[] {
    return (this.synthesis?.getVoices() ?? [])
      .map((voice) => ({
        id: voiceId(voice),
        name: voice.name,
        lang: canonicalLanguage(voice.lang),
        local: voice.localService,
      }))
      .sort(
        (a, b) =>
          Number(b.local) - Number(a.local) || a.name.localeCompare(b.name),
      );
  }

  subscribeVoices(listener: () => void): () => void {
    this.synthesis?.addEventListener("voiceschanged", listener);
    return () => this.synthesis?.removeEventListener("voiceschanged", listener);
  }

  speak(request: SpeechRequest): void {
    this.cancel();
    const voice = this.synthesis
      ?.getVoices()
      .find((item) => voiceId(item) === request.voice.id);
    if (!this.supported || !voice) {
      request.onError(
        "La voce selezionata non è più disponibile. Torna alle impostazioni e scegli una voce.",
      );
      return;
    }
    const utterance = new SpeechSynthesisUtterance(request.text);
    utterance.voice = voice;
    utterance.lang = request.voice.lang;
    utterance.rate = request.rate;
    utterance.onend = () => {
      if (this.active !== utterance) return;
      this.active = null;
      request.onEnd();
    };
    utterance.onerror = (event) => {
      if (this.active !== utterance) return;
      this.active = null;
      const message =
        event.error === "not-allowed"
          ? "Il browser ha bloccato la voce. Premi Riprova per avviarla con un nuovo tocco."
          : `La sintesi vocale si è interrotta (${event.error}). Riprova o scegli un’altra voce nelle impostazioni.`;
      request.onError(message);
    };
    // Keep a strong reference: some browsers otherwise lose utterance callbacks.
    this.active = utterance;
    try {
      this.synthesis!.speak(utterance);
    } catch {
      this.active = null;
      request.onError(
        "Impossibile avviare la sintesi vocale. Riprova o cambia browser.",
      );
    }
  }

  cancel(): void {
    if (this.active) {
      this.active.onend = null;
      this.active.onerror = null;
      this.active = null;
    }
    this.synthesis?.cancel();
  }
}
