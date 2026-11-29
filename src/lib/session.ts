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
}
export interface SessionSettings {
  voice: Voice;
  rate: number;
  repetitions: number;
  repeatPause: number;
  writePause: number;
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
