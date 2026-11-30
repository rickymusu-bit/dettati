import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioSession } from "./audio-session";
import { composePhases } from "./three-phase";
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

it("ignores legacy native speeds and reports remaining time at 1x", () => {
  const { audio, session, media, at } = setup({ ...clip, playbackRate: 0.5 });
  expect(audio.playbackRate).toBe(1);
  expect(audio.preservesPitch).toBe(true);
  session.start();
  at(1.5);
  expect(session.getSnapshot().remaining).toBe(2);
  expect(media.setPositionState).toHaveBeenLastCalledWith({
    duration: 14,
    position: 1.5,
    playbackRate: 1,
  });
  session.dispose();
});

function timeline(count = 4): PreparedAudio {
  return {
    blob: new Blob(["wav"]),
    total: count,
    duration: count * 2,
    cues: Array.from({ length: count }, (_, index) => [
      {
        phase: "speaking" as const,
        start: index * 2,
        end: index * 2 + 1,
        index,
        reading: 1,
        waitKind: "write" as const,
      },
      {
        phase: "waiting" as const,
        start: index * 2 + 1,
        end: index * 2 + 2,
        index,
        reading: 1,
        waitKind: "write" as const,
      },
    ]).flat(),
  };
}
it("records first-heard order once and excludes words skipped with navigation", () => {
  const { session, at } = setup(timeline());
  session.start();
  at(0.4);
  session.navigate(1);
  session.navigate(1);
  at(4.5);
  session.navigate(-1);
  at(2.3);
  session.repeat();
  at(2.8);
  session.finish();
  expect(session.getSnapshot().heardIndices).toEqual([0, 2, 1]);
  session.dispose();
});
it("collects uninterrupted playback while hidden at natural completion without callbacks", () => {
  const { audio, session } = setup(timeline());
  session.start();
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  audio.currentTime = 8;
  audio.dispatchEvent(new Event("ended"));
  expect(session.getSnapshot().heardIndices).toEqual([0, 1, 2, 3]);
  expect(vi.getTimerCount()).toBe(0);
  session.dispose();
});
it("collects delayed media time before native pauses and lock-screen seeks, but not paused skips", () => {
  const { audio, session, actions, at } = setup(timeline());
  session.start();
  audio.currentTime = 2.3;
  audio.dispatchEvent(new Event("pause"));
  expect(session.getSnapshot()).toMatchObject({
    phase: "paused",
    index: 1,
    heardIndices: [0, 1],
  });
  session.navigate(1);
  session.navigate(1);
  expect(session.getSnapshot().heardIndices).toEqual([0, 1]);
  session.resume();
  at(6.2);
  actions.get("seekto")!({ action: "seekto", seekTime: 4 });
  at(4.4);
  session.finish();
  expect(session.getSnapshot().heardIndices).toEqual([0, 1, 3, 2]);
  session.dispose();
});
it("does not count media before successful playback or after a failed start", async () => {
  const { audio, session } = setup(timeline());
  vi.mocked(audio.play).mockRejectedValueOnce(new Error("blocked"));
  session.start();
  await Promise.resolve();
  await Promise.resolve();
  expect(session.getSnapshot().phase).toBe("error");
  session.finish();
  expect(session.getSnapshot().heardIndices).toEqual([]);
  session.dispose();
});
it.each(["muted", "volume"] as const)(
  "blocks a silenced player (%s) and enables it with an explicit gesture",
  (property) => {
    const { audio, session, at } = setup(timeline());
    if (property === "muted") audio.muted = true;
    else audio.volume = 0;
    audio.dispatchEvent(new Event("volumechange"));
    session.start();
    expect(audio.play).not.toHaveBeenCalled();
    expect(session.getSnapshot()).toMatchObject({
      phase: "idle",
      silenced: true,
      heardIndices: [],
    });
    session.enableAudio();
    at(0.3);
    expect(audio.play).toHaveBeenCalledOnce();
    expect(session.getSnapshot()).toMatchObject({
      silenced: false,
      heardIndices: [0],
    });
    session.dispose();
  },
);
it("pauses on mute without counting silence and resumes at the same media position", () => {
  const { audio, session, at } = setup(timeline());
  session.start();
  audio.currentTime = 0.3;
  audio.muted = true;
  audio.dispatchEvent(new Event("volumechange"));
  expect(session.getSnapshot()).toMatchObject({
    phase: "paused",
    silenced: true,
    heardIndices: [0],
  });
  session.resume();
  expect(audio.play).toHaveBeenCalledOnce();
  session.enableAudio();
  expect(audio.currentTime).toBe(0.3);
  at(2.2);
  session.finish();
  expect(session.getSnapshot().heardIndices).toEqual([0, 1]);
  session.dispose();
});
it("ignores late playing and volume events after manual pause or disposal", () => {
  const { audio, session } = setup(timeline());
  session.start();
  session.pause();
  audio.dispatchEvent(new Event("playing"));
  expect(session.getSnapshot().phase).toBe("paused");
  session.dispose();
  const state = session.getSnapshot();
  audio.muted = true;
  audio.dispatchEvent(new Event("volumechange"));
  expect(session.getSnapshot()).toBe(state);
});

it("tracks phase remaining time across pauses, navigation and hidden playback without counting signals", async () => {
  const pcm = { sampleRate: 8000, samples: new Int16Array(8000).fill(100) };
  const phases = composePhases(
    ["Monday", "Tuesday"],
    {
      speech: new Map([
        ["Monday", pcm],
        ["Tuesday", pcm],
      ]),
    },
    "en-GB",
    new AbortController().signal,
  );
  const { session, at } = setup(phases);
  session.start();
  at(0.2);
  expect(session.getSnapshot().heardIndices).toEqual([]);
  expect(session.getSnapshot().role).toBe("intro");
  expect(session.getSnapshot().stageRemaining).toBeCloseTo(
    phases.stages![0].end - 0.2,
  );
  at(0.4);
  expect(session.getSnapshot().heardIndices).toEqual([0]);
  session.pause();
  const remaining = session.getSnapshot().stageRemaining;
  expect(session.getSnapshot().phase).toBe("paused");
  expect(session.getSnapshot().stageRemaining).toBe(remaining);
  session.navigate(1);
  expect(session.getSnapshot().role).toBe("group");
  expect(session.getSnapshot().phase).toBe("paused");
  session.resume();
  await Promise.resolve();
  at(phases.stages![2].start + 0.4);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(session.getSnapshot().role).toBe("review");
  expect(session.getSnapshot().stageRemaining).toBeCloseTo(
    phases.stages![2].end - phases.stages![2].start - 0.4,
  );
  expect(session.getSnapshot().heardIndices).toEqual([0, 1]);
  session.dispose();
});
