import type { SpeechEngine, SpeechRequest, Voice } from "./speech";
import { encodeWav } from "./prepared-audio";

export interface SpeechSamples {
  samples: Int16Array<ArrayBuffer>;
  sampleRate: number;
}
export type RenderSpeech = (
  text: string,
  voice: Voice,
  rate: number,
  signal: AbortSignal,
) => Promise<SpeechSamples>;
export interface AudioSpeechEngine extends SpeechEngine {
  render: RenderSpeech;
}
export function hasAudioRenderer(
  engine: SpeechEngine,
): engine is AudioSpeechEngine {
  return typeof (engine as Partial<AudioSpeechEngine>).render === "function";
}
const voices: Voice[] = [
  { id: "local-en-GB", name: "Inglese britannico", lang: "en-GB", local: true },
  { id: "local-fr-FR", name: "Francese", lang: "fr-FR", local: true },
  {
    id: "local-es-ES",
    name: "Spagnolo (castigliano)",
    lang: "es-ES",
    local: true,
  },
  { id: "local-de-DE", name: "Tedesco (Germania)", lang: "de-DE", local: true },
];

/** Produces PCM locally in a separate worker; never sends the material to a server. */
export class LocalSpeechEngine implements AudioSpeechEngine {
  readonly supported =
    typeof Worker !== "undefined" && typeof Audio !== "undefined";
  private worker?: Worker;
  private sequence = 0;
  private pending = new Map<
    number,
    { resolve: (value: SpeechSamples) => void; reject: (error: Error) => void }
  >();
  private preview?: {
    controller: AbortController;
    audio: HTMLAudioElement;
    url?: string;
  };
  private cache = new Map<string, SpeechSamples>();
  voices() {
    return [...voices];
  }
  subscribeVoices() {
    return () => {};
  }
  private reset(error: Error) {
    this.worker?.terminate();
    this.worker = undefined;
    for (const request of this.pending.values()) request.reject(error);
    this.pending.clear();
  }
  private getWorker() {
    if (!this.worker) {
      this.worker = new Worker(`${import.meta.env.BASE_URL}speech-worker.js`, {
        type: "module",
      });
      this.worker.onmessage = ({ data }) => {
        const request = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) {
          const error = new Error(
            "Impossibile generare l’audio. Controlla la connessione e riprova.",
          );
          request?.reject(error);
          this.reset(error);
        } else
          request?.resolve({
            samples: new Int16Array(data.samples),
            sampleRate: data.sampleRate,
          });
      };
      this.worker.onerror = () =>
        this.reset(
          new Error(
            "Impossibile caricare le voci locali. Controlla la connessione e riprova.",
          ),
        );
    }
    return this.worker;
  }
  render: RenderSpeech = async (text, voice, rate, signal) => {
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    if (
      !voices.some((item) => item.id === voice.id && item.lang === voice.lang)
    )
      throw new Error("Voce non disponibile.");
    if (text.length > 10000)
      throw new Error(
        "Una voce della lista è troppo lunga. Dividila in più righe.",
      );
    const key = JSON.stringify([text, voice.id, rate]);
    const cached = this.cache.get(key);
    if (cached) return cached;
    const id = ++this.sequence;
    const abort = () => this.reset(new DOMException("Annullato", "AbortError"));
    signal.addEventListener("abort", abort, { once: true });
    try {
      const worker = this.getWorker();
      const result = await new Promise<SpeechSamples>((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        worker.postMessage({ id, text, lang: voice.lang, rate });
      });
      // A bounded in-memory cache; nothing is written to browser storage.
      let size = [...this.cache.values()].reduce(
        (sum, item) => sum + item.samples.byteLength,
        0,
      );
      while (size + result.samples.byteLength > 8_000_000 && this.cache.size) {
        const oldest = this.cache.keys().next().value!;
        size -= this.cache.get(oldest)!.samples.byteLength;
        this.cache.delete(oldest);
      }
      if (result.samples.byteLength <= 8_000_000) this.cache.set(key, result);
      return result;
    } finally {
      signal.removeEventListener("abort", abort);
      this.pending.delete(id);
    }
  };
  speak(request: SpeechRequest) {
    this.cancel();
    const preview = {
      controller: new AbortController(),
      audio: new Audio(),
      url: undefined as string | undefined,
    };
    this.preview = preview;
    void this.render(
      request.text,
      request.voice,
      request.rate,
      preview.controller.signal,
    )
      .then(async (pcm) => {
        if (this.preview !== preview) return;
        if (this.preview !== preview) return;
        preview.url = URL.createObjectURL(
          encodeWav([pcm.samples], pcm.sampleRate),
        );
        preview.audio.src = preview.url;
        preview.audio.onended = () => {
          if (this.preview === preview) {
            this.cancel();
            request.onEnd();
          }
        };
        preview.audio.onerror = () => {
          if (this.preview === preview) {
            this.cancel();
            request.onError("Impossibile riprodurre l’anteprima. Riprova.");
          }
        };
        await preview.audio.play();
      })
      .catch(() => {
        if (this.preview !== preview || preview.controller.signal.aborted)
          return;
        this.cancel();
        request.onError(
          "Premi di nuovo «Ascolta la voce» per avviare l’anteprima.",
        );
      });
  }
  cancel() {
    const previous = this.preview;
    this.preview = undefined;
    if (!previous) return;
    previous.controller.abort();
    previous.audio.onended = previous.audio.onerror = null;
    previous.audio.pause();
    previous.audio.removeAttribute("src");
    previous.audio.load();
    if (previous.url) URL.revokeObjectURL(previous.url);
  }
}
