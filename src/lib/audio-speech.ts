import type { GenerationAnalysis } from "./generation-analysis";
import type { SpeechEngine, Voice } from "./speech";
import type { SessionSettings } from "./session";
import type { PreparedAudio } from "./prepared-audio";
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
  analyze?: (segments: readonly string[], voice: Voice) => GenerationAnalysis;
  prepare?: (
    segments: readonly string[],
    settings: SessionSettings,
    signal: AbortSignal,
    progress: (done: number) => void,
  ) => Promise<PreparedAudio>;
}
export function hasAudioRenderer(
  engine: SpeechEngine,
): engine is AudioSpeechEngine {
  return typeof (engine as Partial<AudioSpeechEngine>).render === "function";
}
