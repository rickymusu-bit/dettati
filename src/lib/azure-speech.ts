import azureVoices from "../../shared/azure-voices.json";
import type { SpeechRequest, Voice } from "./speech";
import type { SessionSettings } from "./session";
import type {
  AudioSpeechEngine,
  RenderSpeech,
  SpeechSamples,
} from "./audio-speech";
import { encodeWav, prepareAudio } from "./prepared-audio";
import { decodeWav } from "./wav";

export class AzureSpeechEngine implements AudioSpeechEngine {
  readonly supported =
    typeof Audio !== "undefined" && typeof fetch !== "undefined";
  private cache = new Map<string, SpeechSamples>();
  private preview?: {
    controller: AbortController;
    audio: HTMLAudioElement;
    url?: string;
  };
  constructor(private endpoint: string) {}
  voices() {
    return azureVoices.map((voice) => ({ ...voice }));
  }
  subscribeVoices() {
    return () => {};
  }
  private key(text: string, voice: Voice, rate: number) {
    return JSON.stringify([text, voice.id, rate]);
  }
  private store(key: string, pcm: SpeechSamples) {
    let size = [...this.cache.values()].reduce(
      (sum, item) => sum + item.samples.byteLength,
      0,
    );
    while (size + pcm.samples.byteLength > 8_000_000 && this.cache.size) {
      const first = this.cache.keys().next().value!;
      size -= this.cache.get(first)!.samples.byteLength;
      this.cache.delete(first);
    }
    if (pcm.samples.byteLength <= 8_000_000) this.cache.set(key, pcm);
  }
  private async load(
    segments: readonly string[],
    voice: Voice,
    rate: number,
    signal: AbortSignal,
  ) {
    if (
      !azureVoices.some(
        (item) => item.id === voice.id && item.lang === voice.lang,
      )
    )
      throw new Error("Voce non disponibile.");
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const material = new Map<string, SpeechSamples>();
    const missing = [...new Set(segments)].filter((text) => {
      const cached = this.cache.get(this.key(text, voice, rate));
      if (cached) material.set(text, cached);
      return !cached;
    });
    while (missing.length) {
      if (signal.aborted) throw new DOMException("Annullato", "AbortError");
      const batch: string[] = [];
      let count = 0;
      while (
        missing.length &&
        batch.length < 100 &&
        count + missing[0].length <= 6000
      ) {
        const text = missing.shift()!;
        if (text.length > 2000)
          throw new Error(
            "Una voce della lista è troppo lunga. Dividila in più righe.",
          );
        batch.push(text);
        count += text.length;
      }
      if (!batch.length)
        throw new Error("Testo troppo lungo. Dividilo in più segmenti.");
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        cache: "no-store",
        body: JSON.stringify({ voice: voice.id, rate, segments: batch }),
        signal,
      });
      if (!response.ok) {
        if (response.status === 429)
          throw new Error("Troppe preparazioni. Attendi un minuto e riprova.");
        throw new Error("Servizio vocale non disponibile. Riprova più tardi.");
      }
      const result = await response.json();
      if (
        typeof result.audio !== "string" ||
        result.audio.length > 60_000_000 ||
        !Array.isArray(result.boundaries) ||
        result.boundaries.length !== batch.length
      )
        throw new Error("Audio ricevuto non valido.");
      const binary = atob(result.audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const pcm = decodeWav(bytes.buffer);
      for (const [index, text] of batch.entries()) {
        const { start, end } = result.boundaries[index] ?? {};
        if (
          !Number.isFinite(start) ||
          !Number.isFinite(end) ||
          start < 0 ||
          end <= start ||
          end > pcm.samples.length / pcm.sampleRate + 0.01
        )
          throw new Error("Tempi dell’audio non validi. Riprova.");
        const segment = {
          sampleRate: pcm.sampleRate,
          samples: pcm.samples.slice(
            Math.round(start * pcm.sampleRate),
            Math.min(pcm.samples.length, Math.round(end * pcm.sampleRate)),
          ),
        };
        if (!segment.samples.length)
          throw new Error("Audio ricevuto vuoto. Riprova.");
        material.set(text, segment);
        this.store(this.key(text, voice, rate), segment);
      }
    }
    return material;
  }
  render: RenderSpeech = async (text, voice, rate, signal) => {
    const material = await this.load([text], voice, rate, signal);
    return material.get(text)!;
  };
  async prepare(
    segments: readonly string[],
    settings: SessionSettings,
    signal: AbortSignal,
    progress: (done: number) => void,
  ) {
    const pauses =
      (settings.repeatPause * (settings.repetitions - 1) +
        settings.writePause) *
      segments.length;
    if (
      pauses > 1200 ||
      segments.length > 1000 ||
      segments.reduce((sum, text) => sum + text.length, 0) > 30000
    )
      throw new Error(
        "Il dettato è troppo lungo. Riduci le parole o le pause.",
      );
    const material = await this.load(
      segments,
      settings.voice,
      settings.rate,
      signal,
    );
    return prepareAudio(
      async (text) => material.get(text)!,
      segments,
      settings,
      signal,
      progress,
    );
  }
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
        try {
          await preview.audio.play();
        } catch {
          throw new Error(
            "Premi di nuovo «Ascolta la voce» per avviare l’anteprima.",
          );
        }
      })
      .catch((error) => {
        if (this.preview !== preview || preview.controller.signal.aborted)
          return;
        this.cancel();
        request.onError(
          error instanceof Error
            ? error.message
            : "Servizio vocale non disponibile.",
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
