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
  preloadPreview?: (voice: Voice, signal: AbortSignal, pronunciation?: import("../../shared/rhythm").Pronunciation) => Promise<void>;
  prepare?: (
    segments: readonly string[],
    settings: SessionSettings,
    signal: AbortSignal,
    progress: (done: number) => void,
  ) => Promise<PreparedAudio>;
}
