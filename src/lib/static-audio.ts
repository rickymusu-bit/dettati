import type { Voice } from "./speech";
import { decodeWav } from "./wav";
import { canonicalSegment, recordingKey } from "./predefined-material";
import type { Pronunciation } from "../../shared/rhythm";
import { appVersion } from "./site-updates";

export interface AudioManifest {
  version: 1;
  clips: Record<string, string>;
  marks?: Record<string, number[]>;
}

export class StaticAudioCatalog {
  constructor(
    private index?: AudioManifest,
    private base = `${import.meta.env.BASE_URL}audio/`,
  ) {}
  marks(text: string, voice: Voice, pronunciation: Pronunciation = "natural") {
    return this.index?.marks?.[recordingKey(voice.id, text, pronunciation)];
  }
  private async manifest(signal: AbortSignal): Promise<AudioManifest> {
    if (this.index) return this.index;
    const response = await fetch(`${this.base}manifest.json?v=${appVersion}`, {
      method: "GET",
      signal,
      cache: "no-cache",
      credentials: "omit",
    });
    if (!response.ok)
      throw new Error("Impossibile caricare il catalogo audio. Riprova.");
    const index = (await response.json()) as AudioManifest;
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    if (
      index.version !== 1 ||
      !index.clips ||
      typeof index.clips !== "object" ||
      Array.isArray(index.clips)
    )
      throw new Error("Catalogo audio non valido.");
    this.index = index;
    return index;
  }
  async read(text: string, voice: Voice, signal: AbortSignal, pronunciation: Pronunciation = "natural") {
    const canonical = canonicalSegment(text, voice.lang);
    if (!canonical) throw new Error("Seleziona un contenuto predefinito.");
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const index = this.index ?? (await this.manifest(signal));
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const file = index.clips[recordingKey(voice.id, canonical, pronunciation)];
    // A missing recording is a publishing error, never a reason to spend Google Cloud quota.
    if (
      index.version !== 1 ||
      !file ||
      !/^[a-f0-9]{64}\.(?:wav|mp3)$/u.test(file)
    )
      throw new Error("Audio predefinito non disponibile. Riprova più tardi.");
    const response = await fetch(`${this.base}${file}`, {
      method: "GET",
      signal,
      cache: "force-cache",
      credentials: "omit",
    });
    if (!response.ok)
      throw new Error("Impossibile caricare l’audio predefinito. Riprova.");
    const buffer = await response.arrayBuffer();
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    if (file.endsWith(".wav")) return decodeWav(buffer);
    const context = new OfflineAudioContext(1, 1, 24000);
    const audio = await context.decodeAudioData(buffer);
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    if (audio.numberOfChannels !== 1 || audio.sampleRate !== 24000)
      throw new Error("Formato audio non valido.");
    const samples = Int16Array.from(audio.getChannelData(0), (x) =>
      Math.max(-32768, Math.min(32767, Math.round(x * 32768))),
    );
    return { sampleRate: 24000, samples };
  }
}
