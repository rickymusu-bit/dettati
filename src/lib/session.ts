import type { Voice } from "./speech";

export type Phase =
  | "idle"
  | "speaking"
  | "waiting"
  | "paused"
  | "completed"
  | "error";
export interface SessionState {
  phase: Phase;
  index: number;
  total: number;
  reading: number;
  remaining: number;
  waitKind: "repeat" | "write";
  error: string;
  heardIndices: readonly number[];
  silenced: boolean;
  role?: "intro" | "group" | "review";
  step?: number;
  steps?: number;
  stageDuration?: number;
  stageRemaining?: number;
}
export interface SessionSettings {
  rhythm?: import("./rhythm").RhythmSettings;
  voice: Voice;
  rate: number;
  repetitions: number;
  repeatPause: number;
  writePause: number;
  textId?: string;
  grouping?: import("./difficulty").Difficulty;
  initialReading?: boolean;
  finalReading?: boolean;
  fullReadingRate?: number;
  spokenPunctuation?: boolean;
}

export interface PlaybackSession {
  getSnapshot: () => SessionState;
  subscribe: (listener: () => void) => () => void;
  start(): void;
  pause(): void;
  resume(): void;
  enableAudio(): void;
  repeat(): void;
  navigate(delta: -1 | 1): void;
  finish(): void;
  dispose(): void;
}
