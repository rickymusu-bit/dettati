import type { SessionSettings } from "./session";
import type { RenderSpeech } from "./audio-speech";

export interface AudioCue {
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
const maximumSeconds = 20 * 60;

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

/** All repetitions and writing pauses are media samples, independent of JS timers. */
export async function prepareAudio(
  render: RenderSpeech,
  segments: readonly string[],
  settings: SessionSettings,
  signal: AbortSignal,
  onProgress: (done: number) => void,
  playbackRate = 1,
): Promise<PreparedAudio> {
  if (
    !Number.isFinite(playbackRate) ||
    playbackRate < 0.5 ||
    playbackRate > 1.5
  )
    throw new Error("Velocità non valida.");
  const parts: Int16Array<ArrayBuffer>[] = [];
  const cues: AudioCue[] = [];
  let sampleRate = 0;
  let count = 0;
  const silence = new Map<number, Int16Array<ArrayBuffer>>();
  const cache = new Map<string, Awaited<ReturnType<RenderSpeech>>>();
  const append = (
    samples: Int16Array<ArrayBuffer>,
    cue: Omit<AudioCue, "start" | "end">,
  ) => {
    if (!samples.length) return;
    if ((count + samples.length) / sampleRate > maximumSeconds * playbackRate)
      throw new Error(
        "Il dettato supera 20 minuti. Riduci le parole o le pause.",
      );
    const start = count / sampleRate;
    parts.push(samples);
    count += samples.length;
    cues.push({ ...cue, start, end: count / sampleRate });
  };
  for (const [index, text] of segments.entries()) {
    // Let loading feedback paint even when all clips are cached.
    if (index % 10 === 0)
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const pcm =
      cache.get(text) ??
      (await render(text, settings.voice, settings.rate, signal));
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    cache.set(text, pcm);
    sampleRate ||= pcm.sampleRate;
    if (
      !pcm.samples.length ||
      pcm.sampleRate !== sampleRate ||
      sampleRate < 8000 ||
      sampleRate > 96000
    )
      throw new Error("Audio non disponibile. Riprova.");
    for (let reading = 1; reading <= settings.repetitions; reading++) {
      const waitKind = reading < settings.repetitions ? "repeat" : "write";
      append(pcm.samples, { phase: "speaking", index, reading, waitKind });
      const length = Math.round(
        (waitKind === "repeat" ? settings.repeatPause : settings.writePause) *
          sampleRate *
          playbackRate,
      );
      if (
        length / sampleRate + count / sampleRate >
        maximumSeconds * playbackRate
      )
        throw new Error(
          "Il dettato supera 20 minuti. Riduci le parole o le pause.",
        );
      if (!silence.has(length)) silence.set(length, new Int16Array(length));
      append(silence.get(length)!, {
        phase: "waiting",
        index,
        reading,
        waitKind,
      });
    }
    onProgress(index + 1);
  }
  return {
    blob: encodeWav(parts, sampleRate || 22050),
    cues,
    duration: count / (sampleRate || 22050),
    total: segments.length,
    playbackRate,
  };
}
