import { library, groupBoundaries, rhythmicGroups, wordCount } from "./library";
import { dictationParts } from "./punctuation";
import { composePhases } from "./three-phase";
import recordedVoices from "../../shared/tts-voices.json";
import type { SpeechRequest, Voice } from "./speech";
import type { SessionSettings } from "./session";
import type {
  AudioSpeechEngine,
  RenderSpeech,
  SpeechSamples,
} from "./audio-speech";
import { encodeWav } from "./prepared-audio";
import { StaticAudioCatalog } from "./static-audio";
import { canonicalSegment, previewText } from "./predefined-material";
import { wordKey } from "../../shared/word-key";
import { recordingKey } from "./predefined-material";
import { readingFor, type Pronunciation } from "../../shared/rhythm";

export class RecordedSpeechEngine implements AudioSpeechEngine {
  readonly supported =
    typeof Audio !== "undefined" && typeof fetch !== "undefined";
  private cache = new Map<string, SpeechSamples>();
  private preview?: {
    controller: AbortController;
    audio: HTMLAudioElement;
    url?: string;
  };
  constructor(private catalog = new StaticAudioCatalog()) {}
  voices() {
    return recordedVoices.map((voice) => ({ ...voice }));
  }
  subscribeVoices() {
    return () => {};
  }
  private key(text: string, voice: Voice, pronunciation: Pronunciation = "natural") {
    return recordingKey(voice.id, text, pronunciation);
  }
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
    pronunciation: Pronunciation = "natural",
  ) {
    if (
      !recordedVoices.some(
        (item) => item.id === voice.id && item.lang === voice.lang,
      )
    )
      throw new Error("Voce non disponibile.");
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    if (segments.some((text) => !canonicalSegment(text, voice.lang)))
      throw new Error("Seleziona un contenuto predefinito.");
    const material = new Map<string, SpeechSamples>();
    const unique = [...new Set(segments.map(wordKey))];
    // Pin cached PCM for the entire preparation, even when new downloads evict the LRU.
    const held = new Map(
      unique.map((text) => [text, this.cache.get(this.key(text, voice, pronunciation))]),
    );
    for (const text of unique) {
      const pcm =
        held.get(text) ?? (await this.catalog.read(text, voice, signal, pronunciation));
      if (pcm) {
        material.set(text, pcm);
        this.store(this.key(text, voice, pronunciation), pcm);
      } else throw new Error("Audio non disponibile. Riprova.");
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
    const rhythm = settings.rhythm;
    const pronunciation = rhythm?.pronunciation ?? "natural";
    const readingPronunciation = rhythm ? readingFor(rhythm.pronunciation, settings.voice.id) : "natural";
    if (settings.textId) {
      const text = library.find(
        (t) => t.id === settings.textId && t.language === settings.voice.lang,
      );
      if (!text) throw new Error("Seleziona un testo predefinito.");
      const groups = rhythm ? rhythmicGroups(text, rhythm.grouping) : text.groups.beginner;
      if (segments.join(" ") !== groups.join(" "))
        throw new Error("Gruppi non validi.");
      if (
        groups.reduce(
          (n, g) =>
            n +
            g
              .trim()
              .split(/\s+/u)
              .filter((w) => /[\p{L}\p{N}]/u.test(w)).length *
              (rhythm?.writePause ?? 8),
          0,
        ) > 1200
      )
        throw new Error(
          "Il dettato supera 20 minuti. Scegli un testo più breve.",
        );
      const parts = groups.flatMap((g) => dictationParts(g, text.language));
      const opposite = this.voices().find(
        (v) => v.lang === settings.voice.lang && v.id !== settings.voice.id,
      );
      if (!opposite)
        throw new Error("Voce per la punteggiatura non disponibile.");
      const speech = await this.load(
        [
          ...parts.filter((p) => p.kind === "speech").map((p) => p.text),
        ],
        settings.voice,
        signal,
        pronunciation,
      );
      const fullReading = await this.load([text.text], settings.voice, signal, readingPronunciation);
      const punctuation = await this.load(
        parts.filter((p) => p.kind === "punctuation").map((p) => p.text),
        opposite,
        signal,
        pronunciation,
      );
      const fullMarks = this.catalog.marks(text.text, settings.voice, readingPronunciation);
      const marks =
        fullMarks &&
        groupBoundaries(text, groups)
          .slice(0, -1)
          .map((i) => fullMarks[i]);
      return composePhases(
        groups,
        { speech, punctuation, full: fullReading.get(wordKey(text.text)), marks },
        text.language,
        signal,
        rhythm,
      );
    }
    if (segments.length > 1000 || segments.reduce((sum, text) => sum + (rhythm ? wordCount(text) : 1), 0) * (rhythm?.writePause ?? 8) > 1200)
      throw new Error("Il dettato supera 20 minuti. Seleziona meno parole.");
    const speech = await this.load(segments, settings.voice, signal, pronunciation);
    const readings = pronunciation === readingPronunciation ? speech : await this.load(segments, settings.voice, signal, readingPronunciation);
    progress(segments.length);
    return composePhases(segments, { speech, readings }, settings.voice.lang, signal, rhythm);
  }
  async preloadPreview(voice: Voice, signal: AbortSignal, pronunciation: Pronunciation = "natural") {
    await this.load([previewText[voice.lang.split("-")[0]]], voice, signal, pronunciation);
  }
  speak(request: SpeechRequest) {
    this.cancel();
    const preview = {
      controller: new AbortController(),
      audio: new Audio(),
      url: undefined as string | undefined,
    };
    this.preview = preview;
    const play = async (pcm: SpeechSamples) => {
      if (this.preview !== preview) return;
      preview.url = URL.createObjectURL(
        encodeWav([pcm.samples], pcm.sampleRate),
      );
      preview.audio.src = preview.url;
      preview.audio.playbackRate = 1;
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
          request.onError("Impossibile riprodurre la prova. Riprova.");
        }
      };
      try {
        await preview.audio.play();
      } catch {
        throw new Error("Premi di nuovo il pulsante per ascoltare la prova.");
      }
    };
    const fail = (error: unknown) => {
      if (this.preview !== preview || preview.controller.signal.aborted) return;
      this.cancel();
      request.onError(
        error instanceof Error ? error.message : "Audio non disponibile.",
      );
    };
    const valid = recordedVoices.some(
      (voice) =>
        voice.id === request.voice.id && voice.lang === request.voice.lang,
    );
    const cached =
      valid && canonicalSegment(request.text, request.voice.lang)
        ? this.cache.get(this.key(request.text, request.voice, request.pronunciation))
        : undefined;
    // A warmed preview calls play synchronously in the user's click handler.
    if (cached) void play(cached).catch(fail);
    else
      void this.load(
        [request.text],
        request.voice,
        preview.controller.signal,
        request.pronunciation,
      )
        .then((material) => material.get(wordKey(request.text))!)
        .then(play)
        .catch(fail);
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
