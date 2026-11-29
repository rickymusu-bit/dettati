import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioSession } from "./audio-session";
import type { PreparedAudio } from "./prepared-audio";
const NativeURL = URL;
const clip: PreparedAudio = {
  blob: new Blob(["wav"]),
  duration: 14,
  total: 2,
  cues: [
    {
      phase: "speaking",
      start: 0,
      end: 1,
      index: 0,
      reading: 1,
      waitKind: "repeat",
    },
    {
      phase: "waiting",
      start: 1,
      end: 3,
      index: 0,
      reading: 1,
      waitKind: "repeat",
    },
    {
      phase: "speaking",
      start: 3,
      end: 4,
      index: 0,
      reading: 2,
      waitKind: "write",
    },
    {
      phase: "waiting",
      start: 4,
      end: 7,
      index: 0,
      reading: 2,
      waitKind: "write",
    },
    {
      phase: "speaking",
      start: 7,
      end: 8,
      index: 1,
      reading: 1,
      waitKind: "repeat",
    },
    {
      phase: "waiting",
      start: 8,
      end: 10,
      index: 1,
      reading: 1,
      waitKind: "repeat",
    },
    {
      phase: "speaking",
      start: 10,
      end: 11,
      index: 1,
      reading: 2,
      waitKind: "write",
    },
    {
      phase: "waiting",
      start: 11,
      end: 14,
      index: 1,
      reading: 2,
      waitKind: "write",
    },
  ],
};
function setup(prepared = clip) {
  const audio = document.createElement("audio");
  vi.spyOn(audio, "play").mockImplementation(async () => {
    audio.dispatchEvent(new Event("playing"));
  });
  vi.spyOn(audio, "pause").mockImplementation(() => {
    audio.dispatchEvent(new Event("pause"));
  });
  vi.spyOn(audio, "load").mockImplementation(() => {});
  const actions = new Map<string, MediaSessionActionHandler>();
  const media = {
    playbackState: "none",
    metadata: null,
    setPositionState: vi.fn(),
    setActionHandler: vi.fn((action, handler) => {
      if (handler) actions.set(action, handler);
      else actions.delete(action);
    }),
  } as unknown as MediaSession;
  const session = new AudioSession(prepared, audio, media);
  const at = (seconds: number) => {
    audio.currentTime = seconds;
    audio.dispatchEvent(new Event("timeupdate"));
  };
  return { audio, session, actions, media, at };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "URL",
    class extends NativeURL {
      static createObjectURL = vi.fn(() => "blob:dictation");
      static revokeObjectURL = vi.fn();
    },
  );
});
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe("single-file audio session", () => {
  it("waits for an explicit gesture and follows media time while hidden without JS timers", () => {
    const { audio, session, at } = setup();
    expect(session.getSnapshot().phase).toBe("idle");
    expect(audio.play).not.toHaveBeenCalled();
    session.start();
    at(2);
    expect(session.getSnapshot()).toMatchObject({
      phase: "waiting",
      remaining: 1,
      reading: 1,
    });
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(audio.pause).not.toHaveBeenCalled();
    // Native media advanced while the page received no callbacks.
    audio.currentTime = 10.5;
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(session.getSnapshot()).toMatchObject({
      phase: "speaking",
      index: 1,
      reading: 2,
    });
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    session.dispose();
  });
  it("preserves the exact media position on pause and keeps navigation paused", () => {
    const { audio, session, at } = setup();
    session.start();
    at(2.35);
    session.pause();
    expect(session.getSnapshot().phase).toBe("paused");
    session.resume();
    expect(audio.currentTime).toBe(2.35);
    session.pause();
    session.navigate(1);
    expect(audio.currentTime).toBe(7);
    expect(session.getSnapshot()).toMatchObject({ phase: "paused", index: 1 });
    session.repeat();
    expect(audio.currentTime).toBe(7);
    session.resume();
    at(10.2);
    session.repeat();
    expect(audio.currentTime).toBe(7);
    expect(session.getSnapshot()).toMatchObject({
      phase: "speaking",
      reading: 1,
    });
    session.dispose();
  });
  it("supports lock-screen actions and releases media, object URLs and listeners on completion and disposal", () => {
    const { audio, session, actions, media } = setup();
    session.start();
    actions.get("pause")!({ action: "pause" });
    expect(session.getSnapshot().phase).toBe("paused");
    actions.get("play")!({ action: "play" });
    actions.get("nexttrack")!({ action: "nexttrack" });
    expect(session.getSnapshot().index).toBe(1);
    audio.dispatchEvent(new Event("ended"));
    expect(session.getSnapshot().phase).toBe("completed");
    expect(media.playbackState).toBe("none");
    expect(actions.size).toBe(0);
    session.dispose();
    session.dispose();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(document.querySelector("audio")).toBeNull();
    audio.dispatchEvent(new Event("playing"));
    expect(session.getSnapshot().phase).toBe("completed");
  });
  it("ignores late play failures after cancellation and retries genuine playback errors", async () => {
    const { audio, session } = setup();
    let reject!: (reason: Error) => void;
    vi.mocked(audio.play).mockImplementationOnce(
      () =>
        new Promise((_, fail) => {
          reject = fail;
        }),
    );
    session.start();
    session.pause();
    session.resume();
    reject(new Error("old request"));
    await Promise.resolve();
    expect(session.getSnapshot().phase).toBe("speaking");
    audio.dispatchEvent(new Event("error"));
    expect(session.getSnapshot().phase).toBe("error");
    session.repeat();
    expect(session.getSnapshot().phase).toBe("speaking");
    session.dispose();
  });
  it("never lets a disposed session clear the newer media owner", () => {
    const first = setup();
    first.session.start();
    const second = setup();
    second.session.start();
    first.session.dispose();
    expect(second.actions.has("pause")).toBe(true);
    expect(second.media.playbackState).toBe("playing");
    second.session.dispose();
  });
});

it("sets native speed with preserved pitch and reports countdowns in real seconds", () => {
  const { audio, session, media, at } = setup({ ...clip, playbackRate: 0.5 });
  expect(audio.playbackRate).toBe(0.5);
  expect(audio.preservesPitch).toBe(true);
  session.start();
  at(1.5);
  expect(session.getSnapshot().remaining).toBe(3);
  expect(media.setPositionState).toHaveBeenLastCalledWith({
    duration: 14,
    position: 1.5,
    playbackRate: 0.5,
  });
  session.dispose();
});
