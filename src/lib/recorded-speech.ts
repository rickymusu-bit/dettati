import recordedVoices from "../../shared/tts-voices.json";
import type { SpeechRequest, Voice } from "./speech";
import type { SessionSettings } from "./session";
import type {
  AudioSpeechEngine,
  RenderSpeech,
  SpeechSamples,
} from "./audio-speech";
import { encodeWav, prepareAudio } from "./prepared-audio";
import { StaticAudioCatalog } from "./static-audio";
import { decodeSynthesisResult } from "./speech-result";
import { analyzeGeneration } from "./generation-analysis";
import { wordKey } from "../../shared/word-key";

export class RecordedSpeechEngine implements AudioSpeechEngine {
  readonly supported =
    typeof Audio !== "undefined" && typeof fetch !== "undefined";
  private cache = new Map<string, SpeechSamples>();
  private preview?: {
    controller: AbortController;
    audio: HTMLAudioElement;
    url?: string;
  };
  constructor(
    private endpoint?: string,
    private catalog = new StaticAudioCatalog(),
  ) {}
  voices() {
    return recordedVoices.map((voice) => ({ ...voice }));
  }
  subscribeVoices() {
    return () => {};
  }
  private key(text: string, voice: Voice) {
    return JSON.stringify([wordKey(text), voice.id]);
  }
  analyze = (segments: readonly string[], voice: Voice) =>
    analyzeGeneration(segments, voice.lang, (text) =>
      this.cache.has(this.key(text, voice)),
    );
  private store(key: string, pcm: SpeechSamples) {
    this.cache.delete(key);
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
    signal: AbortSignal,
  ) {
    if (
      !recordedVoices.some(
        (item) => item.id === voice.id && item.lang === voice.lang,
      )
    )
      throw new Error("Voce non disponibile.");
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const inspection = this.analyze(segments, voice);
    if (inspection.error) throw new Error(inspection.error);
    const material = new Map<string, SpeechSamples>();
    const unique = [...new Set(segments.map(wordKey))];
    // Pin cached PCM for the entire preparation, even when new downloads evict the LRU.
    const held = new Map(
      unique.map((text) => [text, this.cache.get(this.key(text, voice))]),
    );
    const missing: string[] = [];
    for (const text of unique) {
      const pcm =
        held.get(text) ?? (await this.catalog.read(text, voice, signal));
      if (pcm) {
        material.set(text, pcm);
        this.store(this.key(text, voice), pcm);
      } else missing.push(text);
    }
    if (missing.length && !this.endpoint)
      throw new Error(
        "Servizio vocale non configurato per i contenuti personalizzati.",
      );
    for (const batch of inspection.requests) {
      if (signal.aborted) throw new DOMException("Annullato", "AbortError");
      const response = await fetch(this.endpoint!, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        cache: "no-store",
        body: JSON.stringify({ voice: voice.id, rate: 1, segments: batch }),
        signal,
      });
      if (!response.ok) {
        if (response.status === 429)
          throw new Error(
            "Limite del servizio vocale raggiunto. Riprova più tardi.",
          );
        throw new Error("Servizio vocale non disponibile. Riprova più tardi.");
      }
      const samples = decodeSynthesisResult(
        await response.json(),
        batch.length,
      );
      for (const [index, text] of batch.entries()) {
        material.set(text, samples[index]);
        this.store(this.key(text, voice), samples[index]);
      }
    }
    return material;
  }
  render: RenderSpeech = async (text, voice, _rate, signal) => {
    const material = await this.load([text], voice, signal);
    return material.get(wordKey(text))!;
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
    if (pauses > 1200 || segments.length > 1000)
      throw new Error(
        "Il dettato è troppo lungo. Riduci le parole o le pause.",
      );
    const material = await this.load(segments, settings.voice, signal);
    return prepareAudio(
      async (text) => material.get(wordKey(text))!,
      segments,
      settings,
      signal,
      progress,
      settings.rate,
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
        preview.audio.playbackRate = request.rate;
        preview.audio.preservesPitch = true;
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
