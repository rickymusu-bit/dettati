import type { SessionSettings } from "./session";
import type { RenderSpeech } from "./audio-speech";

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

export function encodeWav(
  parts: readonly Int16Array<ArrayBuffer>[],
  sampleRate: number,
): Blob {
  const count = parts.reduce((total, part) => total + part.length, 0);
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const ascii = (offset: number, value: string) =>
    [...value].forEach((char, i) =>
      view.setUint8(offset + i, char.charCodeAt(0)),
    );
  ascii(0, "RIFF");
  view.setUint32(4, 36 + count * 2, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, count * 2, true);
  return new Blob([header, ...parts], { type: "audio/wav" });
}

/** Fallback for an injected engine: still compose the same fixed three phases. */
export async function prepareAudio(
  render: RenderSpeech,
  segments: readonly string[],
  settings: SessionSettings,
  signal: AbortSignal,
  onProgress: (done: number) => void,
  _playbackRate = 1,
): Promise<PreparedAudio> {
  const { composePhases } = await import("./three-phase");
  const { wordKey } = await import("../../shared/word-key");
  const speech = new Map();
  for (const [i, text] of segments.entries()) {
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    if (!speech.has(wordKey(text)))
      speech.set(wordKey(text), await render(text, settings.voice, 1, signal));
    onProgress(i + 1);
  }
  return composePhases(segments, { speech }, settings.voice.lang, signal);
}
