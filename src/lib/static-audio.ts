import manifest from "../../public/audio/manifest.json";
import type { Voice } from "./speech";
import { decodeWav } from "./wav";
import { predefinedSegments, recordingKey } from "./predefined-material";

export interface AudioManifest {
  version: 1;
  clips: Record<string, string>;
}
export const hasStaticAudio = Object.keys(manifest.clips).length > 0;

export class StaticAudioCatalog {
  private words = new Map<string, Set<string>>();
  constructor(
    private index: AudioManifest = manifest as AudioManifest,
    private base = `${import.meta.env.BASE_URL}audio/`,
  ) {}
  async read(text: string, voice: Voice, signal: AbortSignal) {
    const words =
      this.words.get(voice.lang) ?? new Set(predefinedSegments(voice.lang));
    this.words.set(voice.lang, words);
    if (!words.has(text.normalize("NFC"))) return undefined;
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const file = this.index.clips[recordingKey(voice.id, text)];
    // A missing recording is a publishing error, never a reason to spend Google Cloud quota.
    if (this.index.version !== 1 || !file || !/^[a-f0-9]{64}\.wav$/u.test(file))
      throw new Error("Audio predefinito non disponibile. Riprova più tardi.");
    const response = await fetch(`${this.base}${file}`, {
      signal,
      cache: "force-cache",
      credentials: "omit",
    });
    if (!response.ok)
      throw new Error("Impossibile caricare l’audio predefinito. Riprova.");
    return decodeWav(await response.arrayBuffer());
  }
}
