import type { SpeechEngine, Voice } from "./speech";

export type Phase =
  "idle" | "speaking" | "waiting" | "paused" | "completed" | "error";
export interface SessionState {
  phase: Phase;
  index: number;
  total: number;
  reading: number;
  remaining: number;
  waitKind: "repeat" | "write";
  error: string;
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
  repeat(): void;
  navigate(delta: -1 | 1): void;
  finish(): void;
  dispose(): void;
}

/** The only owner of speech and timing. Every cancellation invalidates callbacks. */
export class DictationSession {
  private state: SessionState = {
    phase: "idle",
    index: 0,
    total: 0,
    reading: 1,
    remaining: 0,
    waitKind: "repeat",
    error: "",
  };
  private listeners = new Set<() => void>();
  private generation = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private deadline = 0;
  private pausedFrom: "speaking" | "waiting" = "speaking";
  private remainingMs = 0;
  private disposed = false;

  constructor(
    private engine: SpeechEngine,
    private segments: readonly string[],
    private settings: SessionSettings,
  ) {
    this.state = { ...this.state, total: segments.length };
  }

  getSnapshot = (): SessionState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(patch: Partial<SessionState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }
  private invalidate() {
    ++this.generation;
    clearTimeout(this.timer);
    this.engine.cancel();
  }
  start() {
    if (this.disposed || this.state.phase !== "idle") return;
    if (!this.segments.length) {
      this.update({ phase: "completed" });
      return;
    }
    this.read();
  }
  private read() {
    this.invalidate();
    const token = this.generation;
    this.update({ phase: "speaking", remaining: 0, error: "" });
    this.engine.speak({
      text: this.segments[this.state.index],
      voice: this.settings.voice,
      rate: this.settings.rate,
      onEnd: () => {
        if (token !== this.generation || this.state.phase !== "speaking")
          return;
        const repeating = this.state.reading < this.settings.repetitions;
        this.update({ waitKind: repeating ? "repeat" : "write" });
        this.wait(
          (repeating ? this.settings.repeatPause : this.settings.writePause) *
            1000,
        );
      },
      onError: (error) => {
        if (token !== this.generation) return;
        this.invalidate();
        this.update({ phase: "error", error });
      },
    });
  }
  private wait(ms: number) {
    // Invalidate even duplicate onEnd events from the same utterance.
    this.invalidate();
    const token = this.generation;
    this.deadline = Date.now() + ms;
    this.update({ phase: "waiting", remaining: Math.ceil(ms / 1000) });
    const tick = () => {
      if (token !== this.generation || this.state.phase !== "waiting") return;
      const left = Math.max(0, this.deadline - Date.now());
      this.update({ remaining: Math.ceil(left / 1000) });
      if (left <= 0) {
        if (this.state.waitKind === "repeat") {
          this.update({ reading: this.state.reading + 1 });
          this.read();
        } else if (this.state.index + 1 < this.segments.length) {
          this.update({ index: this.state.index + 1, reading: 1 });
          this.read();
        } else this.finish();
      } else this.timer = setTimeout(tick, Math.min(left, 100));
    };
    this.timer = setTimeout(tick, Math.min(ms, 100));
  }
  pause() {
    if (this.disposed) return;
    if (this.state.phase !== "speaking" && this.state.phase !== "waiting")
      return;
    this.pausedFrom = this.state.phase;
    this.remainingMs = Math.max(0, this.deadline - Date.now());
    this.invalidate();
    this.update({ phase: "paused" });
  }
  resume() {
    if (this.disposed || this.state.phase !== "paused") return;
    if (this.pausedFrom === "waiting") this.wait(this.remainingMs);
    else this.read();
  }
  repeat() {
    if (this.disposed) return;
    if (!["speaking", "waiting", "paused", "error"].includes(this.state.phase))
      return;
    const paused = this.state.phase === "paused";
    this.invalidate();
    this.update({ reading: 1, remaining: 0, error: "" });
    if (paused) this.pausedFrom = "speaking";
    else this.read();
  }
  navigate(delta: -1 | 1) {
    if (this.disposed) return;
    if (!["speaking", "waiting", "paused", "error"].includes(this.state.phase))
      return;
    const next = this.state.index + delta;
    if (next < 0 || next >= this.segments.length) return;
    const paused = this.state.phase === "paused";
    this.invalidate();
    this.update({ index: next, reading: 1, remaining: 0, error: "" });
    if (paused) this.pausedFrom = "speaking";
    else this.read();
  }
  finish() {
    if (this.disposed) return;
    this.invalidate();
    this.update({ phase: "completed", remaining: 0 });
  }
  dispose() {
    // React may clean up a previous session after its replacement has started.
    // A disposed session must never cancel the new owner's utterance.
    if (this.disposed) return;
    this.invalidate();
    this.disposed = true;
    this.listeners.clear();
  }
}
