import { composePhases } from "./three-phase";
import { wordKey } from "../../shared/word-key";
import type { SessionSettings } from "./session";
import type { RenderSpeech } from "./audio-speech";
import { rateFor, readingFor } from "../../shared/rhythm";

export interface AudioCue {
  kind?: "speech" | "punctuation" | "signal" | "silence";
  phase: "speaking" | "waiting";
  start: number;
  end: number;
  index: number;
  reading: number;
  waitKind: "repeat" | "write";
  role?: "intro" | "group" | "review";
  step?: number;
}
export interface PreparedAudio {
  stages?: { role: "intro" | "group" | "review"; start: number; end: number }[];
  blob: Blob;
  cues: AudioCue[];
  duration: number;
  total: number;
  playbackRate?: number;
  steps?: {
    start: number;
    role: "intro" | "group" | "review";
    index: number;
  }[];
}

export { encodeWav } from "./wav";

/** Fallback for an injected engine: still compose the same fixed three phases. */
export async function prepareAudio(
  render: RenderSpeech,
  segments: readonly string[],
  settings: SessionSettings,
  signal: AbortSignal,
  onProgress: (done: number) => void,
  _playbackRate = 1,
): Promise<PreparedAudio> {
  const speech = new Map();
  const readings = new Map();
  const pronunciationRate = settings.rhythm ? rateFor(settings.voice.id, settings.rhythm.pronunciation) : 1;
  const readingRate = settings.rhythm ? rateFor(settings.voice.id, readingFor(settings.rhythm.pronunciation, settings.voice.id)) : 1;
  for (const [i, text] of segments.entries()) {
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    if (!speech.has(wordKey(text)))
      speech.set(wordKey(text), await render(text, settings.voice, pronunciationRate, signal));
    if (settings.rhythm && !readings.has(wordKey(text)))
      readings.set(wordKey(text), await render(text, settings.voice, readingRate, signal));
    onProgress(i + 1);
  }
  return composePhases(segments, { speech, ...(settings.rhythm ? { readings } : {}) }, settings.voice.lang, signal, settings.rhythm);
}
