import type { PreparedAudio } from "./prepared-audio";
import type { PlaybackSession, SessionState } from "./session";

let mediaOwner: AudioSession | undefined;

/** Playback advances in one native media stream, even when JS callbacks are suspended. */
export class AudioSession implements PlaybackSession {
  private state: SessionState;
  private listeners = new Set<() => void>();
  private disposed = false;
  private playing = false;
  private generation = 0;
  private recording = false;
  private lastPosition = 0;
  private heard = new Set<number>();
  private url: string;
  constructor(
    private clip: PreparedAudio,
    private audio: HTMLAudioElement = new Audio(),
    private media: MediaSession | undefined = typeof navigator === "undefined"
      ? undefined
      : navigator.mediaSession,
  ) {
    this.state = {
      phase: "idle",
      index: 0,
      total: clip.total,
      reading: 1,
      remaining: 0,
      waitKind: "repeat",
      error: "",
      heardIndices: [],
      silenced: audio.muted || audio.volume === 0,
    };
    this.url = URL.createObjectURL(clip.blob);
    audio.src = this.url;
    audio.playbackRate = 1;
    audio.preservesPitch = true;
    audio.preload = "auto";
    audio.hidden = true;
    audio.setAttribute("aria-hidden", "true");
    document.body.append(audio);
    audio.addEventListener("timeupdate", this.sync);
    audio.addEventListener("playing", this.onPlaying);
    audio.addEventListener("pause", this.onPause);
    audio.addEventListener("ended", this.finish);
    audio.addEventListener("error", this.onError);
    audio.addEventListener("volumechange", this.refreshVolume);
    document.addEventListener("visibilitychange", this.onVisibility);
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(patch: Partial<SessionState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }
  /** Capture only continuous playback, before changing position or playback state. */
  private captureHeard() {
    const end = Math.max(
      0,
      Math.min(this.clip.duration, this.audio.currentTime),
    );
    const start = this.lastPosition;
    this.lastPosition = end;
    if (!this.recording || this.state.silenced || end <= start) return;
    let changed = false;
    for (const cue of this.clip.cues) {
      if (cue.start >= end) break;
      if (
        cue.phase === "speaking" &&
        (!cue.kind || cue.kind === "speech") &&
        cue.end > start &&
        !this.heard.has(cue.index)
      ) {
        this.heard.add(cue.index);
        changed = true;
      }
    }
    if (changed) this.update({ heardIndices: [...this.heard] });
  }
  private refreshVolume = () => {
    if (this.disposed || this.state.phase === "completed") return;
    const silenced = this.audio.muted || this.audio.volume === 0;
    // The interval preceding volumechange was played with the previous volume.
    this.captureHeard();
    if (silenced !== this.state.silenced) this.update({ silenced });
    if (silenced && this.playing) this.pause();
  };
  private onVisibility = () => {
    if (!document.hidden) this.sync();
  };
  private onPlaying = () => {
    if (this.disposed || this.state.phase === "completed" || !this.playing)
      return;
    this.refreshVolume();
    if (this.state.silenced) return;
    this.recording = true;
    this.sync();
  };
  private onPause = () => {
    if (
      this.disposed ||
      this.state.phase === "completed" ||
      this.state.phase === "idle" ||
      this.state.phase === "error"
    )
      return;
    this.captureHeard();
    this.recording = false;
    this.playing = false;
    this.update({ phase: "paused" });
    this.sync();
    if (mediaOwner === this && this.media) this.media.playbackState = "paused";
  };
  private onError = () => {
    this.captureHeard();
    this.recording = false;
    this.playing = false;
    this.update({
      phase: "error",
      error: "Impossibile riprodurre l’audio. Premi Riprova.",
    });
    this.sync();
    if (mediaOwner === this && this.media) this.media.playbackState = "paused";
  };
  private sync = () => {
    if (
      this.disposed ||
      this.state.phase === "completed" ||
      (this.state.phase === "idle" && !this.playing)
    )
      return;
    this.captureHeard();
    const time = this.audio.currentTime;
    const cue = this.clip.cues.find(
      (item) => time >= item.start && time < item.end,
    );
    if (!cue) return;
    const stage = this.clip.stages?.find(
      (item) => time >= item.start && time < item.end,
    );
    this.update({
      stageDuration: stage ? stage.end - stage.start : undefined,
      stageRemaining: stage ? Math.max(0, stage.end - time) : undefined,
      phase: this.playing
        ? cue.phase
        : this.state.phase === "error"
          ? "error"
          : "paused",
      index: cue.index,
      reading: cue.reading,
      role: cue.role,
      step: cue.step,
      steps: this.clip.steps?.length,
      waitKind: cue.waitKind,
      remaining:
        cue.phase === "waiting"
          ? Math.max(0, Math.ceil((cue.end - time) / 1))
          : 0,
    });
    if (
      mediaOwner === this &&
      this.media?.setPositionState &&
      this.clip.duration > 0
    ) {
      try {
        this.media.setPositionState({
          duration: this.clip.duration,
          position: Math.min(time, this.clip.duration),
          playbackRate: 1,
        });
      } catch {
        /* Optional on older browsers. */
      }
    }
  };
  private attachMedia() {
    mediaOwner = this;
    if (!this.media) return;
    if (typeof MediaMetadata !== "undefined")
      this.media.metadata = new MediaMetadata({
        title: "Dettato",
        artist: "Dettati.",
      });
    const actions: Partial<
      Record<MediaSessionAction, MediaSessionActionHandler>
    > = {
      play: () => this.resume(),
      pause: () => this.pause(),
      stop: () => this.finish(),
      previoustrack: () => this.navigate(-1),
      nexttrack: () => this.navigate(1),
      seekto: (event) => {
        if (event.seekTime !== undefined) this.seek(event.seekTime);
      },
    };
    for (const [action, handler] of Object.entries(actions)) {
      try {
        this.media.setActionHandler(action as MediaSessionAction, handler!);
      } catch {
        /* Unsupported media action. */
      }
    }
    this.media.playbackState = "playing";
  }
  private detachMedia() {
    if (mediaOwner !== this) return;
    mediaOwner = undefined;
    if (!this.media) return;
    this.media.playbackState = "none";
    this.media.metadata = null;
    for (const action of [
      "play",
      "pause",
      "stop",
      "previoustrack",
      "nexttrack",
      "seekto",
    ] as const) {
      try {
        this.media.setActionHandler(action, null);
      } catch {
        /* Unsupported media action. */
      }
    }
  }
  private play() {
    if (this.disposed || this.state.phase === "completed") return;
    this.refreshVolume();
    if (this.state.silenced) return;
    const token = ++this.generation;
    this.playing = true;
    this.update({ error: "" });
    this.sync();
    this.attachMedia();
    try {
      void this.audio
        .play()
        .then(() => {
          if (!this.disposed && token === this.generation && this.playing) {
            this.recording = true;
            this.sync();
          }
        })
        .catch(() => {
          if (!this.disposed && token === this.generation) this.onError();
        });
    } catch {
      if (token === this.generation) this.onError();
    }
  }
  start() {
    if (this.state.phase === "idle") this.play();
  }
  pause() {
    if (this.disposed || !this.playing) return;
    this.captureHeard();
    ++this.generation;
    this.recording = false;
    this.playing = false;
    this.audio.pause();
    this.update({ phase: "paused" });
    this.sync();
    if (mediaOwner === this && this.media) this.media.playbackState = "paused";
  }
  resume() {
    if (
      this.state.phase === "paused" ||
      this.state.phase === "error" ||
      this.state.phase === "idle"
    )
      this.play();
  }
  enableAudio() {
    if (this.disposed || this.state.phase === "completed") return;
    this.audio.muted = false;
    try {
      this.audio.volume = 1;
    } catch {
      /* System-controlled volume. */
    }
    this.refreshVolume();
    if (!this.state.silenced) this.resume();
  }
  private seek(time: number) {
    if (this.disposed || this.state.phase === "completed") return;
    this.captureHeard();
    this.audio.currentTime = Math.max(
      0,
      Math.min(this.clip.duration - 0.001, time),
    );
    // A seek is not playback of the skipped interval.
    this.lastPosition = this.audio.currentTime;
    this.sync();
  }
  repeat() {
    if (
      this.disposed ||
      this.state.phase === "completed" ||
      this.state.phase === "idle"
    )
      return;
    const cue = this.clip.cues.find(
      (item) => item.index === this.state.index && item.reading === 1,
    );
    if (cue) this.seek(cue.start);
    if (this.state.phase === "error") this.play();
  }
  navigate(delta: -1 | 1) {
    if (
      this.disposed ||
      this.state.phase === "completed" ||
      this.state.phase === "idle"
    )
      return;
    if (this.clip.steps) {
      const step = this.clip.steps[(this.state.step ?? 0) + delta];
      if (step) this.seek(step.start);
      return;
    }
    const cue = this.clip.cues.find(
      (item) => item.index === this.state.index + delta && item.reading === 1,
    );
    if (cue) this.seek(cue.start);
  }
  finish = () => {
    if (this.disposed || this.state.phase === "completed") return;
    this.captureHeard();
    ++this.generation;
    this.recording = false;
    this.playing = false;
    this.update({ phase: "completed", remaining: 0 });
    this.audio.pause();
    this.detachMedia();
  };
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    ++this.generation;
    this.playing = false;
    this.audio.pause();
    this.audio.removeEventListener("timeupdate", this.sync);
    this.audio.removeEventListener("playing", this.onPlaying);
    this.audio.removeEventListener("pause", this.onPause);
    this.audio.removeEventListener("ended", this.finish);
    this.audio.removeEventListener("error", this.onError);
    this.audio.removeEventListener("volumechange", this.refreshVolume);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.audio.removeAttribute("src");
    this.audio.load();
    this.audio.remove();
    URL.revokeObjectURL(this.url);
    this.detachMedia();
    this.listeners.clear();
  }
}
