import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DictationSession } from "./session";
import type { SpeechEngine, SpeechRequest } from "./speech";

const voice = { id: "test", name: "Test", lang: "it-IT", local: true };
class FakeEngine implements SpeechEngine {
  supported = true;
  requests: SpeechRequest[] = [];
  active = false;
  voices() {
    return [voice];
  }
  subscribeVoices() {
    return () => {};
  }
  speak(request: SpeechRequest) {
    expect(this.active).toBe(false);
    this.active = true;
    this.requests.push(request);
  }
  cancel() {
    this.active = false;
  }
  end() {
    this.active = false;
    this.requests.at(-1)!.onEnd();
  }
}
const settings = {
  voice,
  rate: 0.75,
  repetitions: 2,
  repeatPause: 2,
  writePause: 8,
};

describe("DictationSession", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("waits for real end events, repeats, allows writing, then completes", () => {
    const engine = new FakeEngine();
    const session = new DictationSession(engine, ["città", "perché"], settings);
    session.start();
    session.start();
    expect(engine.requests).toHaveLength(1);
    expect(engine.requests[0]).toMatchObject({
      text: "città",
      voice,
      rate: 0.75,
    });
    vi.advanceTimersByTime(60_000);
    expect(session.getSnapshot().phase).toBe("speaking");
    engine.end();
    expect(session.getSnapshot()).toMatchObject({
      phase: "waiting",
      remaining: 2,
      waitKind: "repeat",
    });
    vi.advanceTimersByTime(2000);
    expect(engine.requests.map((item) => item.text)).toEqual([
      "città",
      "città",
    ]);
    engine.end();
    vi.advanceTimersByTime(7999);
    expect(session.getSnapshot().index).toBe(0);
    vi.advanceTimersByTime(1);
    expect(engine.requests.at(-1)!.text).toBe("perché");
    engine.end();
    vi.advanceTimersByTime(2000);
    engine.end();
    vi.advanceTimersByTime(8000);
    expect(session.getSnapshot().phase).toBe("completed");
    expect(vi.getTimerCount()).toBe(0);
  });
  it("pauses speech by canceling and restarts the interrupted reading on resume", () => {
    const engine = new FakeEngine();
    const session = new DictationSession(engine, ["uno"], settings);
    session.start();
    const stale = engine.requests[0];
    session.pause();
    session.pause();
    stale.onEnd();
    stale.onError("stale");
    vi.advanceTimersByTime(10000);
    expect(session.getSnapshot().phase).toBe("paused");
    session.resume();
    session.resume();
    expect(engine.requests).toHaveLength(2);
    expect(session.getSnapshot()).toMatchObject({
      phase: "speaking",
      reading: 1,
    });
  });
  it("freezes the countdown and resumes its remaining duration", () => {
    const engine = new FakeEngine();
    const session = new DictationSession(engine, ["uno"], settings);
    session.start();
    engine.end();
    vi.advanceTimersByTime(650);
    session.pause();
    vi.advanceTimersByTime(5000);
    session.resume();
    vi.advanceTimersByTime(1349);
    expect(engine.requests).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(engine.requests).toHaveLength(2);
  });
  it("invalidates callbacks and timers under rapid repeat/navigation", () => {
    const engine = new FakeEngine();
    const session = new DictationSession(
      engine,
      ["uno", "due", "tre"],
      settings,
    );
    session.start();
    const first = engine.requests[0];
    engine.end();
    session.repeat();
    session.navigate(1);
    session.navigate(-1);
    session.navigate(1);
    first.onEnd();
    first.onError("obsolete");
    vi.advanceTimersByTime(50000);
    expect(session.getSnapshot()).toMatchObject({
      phase: "speaking",
      index: 1,
      reading: 1,
      error: "",
    });
    expect(engine.requests.at(-1)!.text).toBe("due");
    engine.end();
    session.finish();
    vi.runAllTimers();
    expect(session.getSnapshot().phase).toBe("completed");
    expect(vi.getTimerCount()).toBe(0);
  });
  it("uses elapsed time after a delayed background timer without skipping unread words", () => {
    const engine = new FakeEngine();
    const session = new DictationSession(engine, ["uno", "due"], settings);
    session.start();
    engine.end();
    // Simulate timer throttling: wall time moves, but callbacks have not run.
    vi.setSystemTime(Date.now() + 60000);
    vi.advanceTimersByTime(100);
    expect(engine.requests.map((request) => request.text)).toEqual([
      "uno",
      "uno",
    ]);
    expect(session.getSnapshot()).toMatchObject({
      phase: "speaking",
      index: 0,
      reading: 2,
    });
    engine.end();
    vi.advanceTimersByTime(7999);
    expect(engine.requests).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(engine.requests.at(-1)!.text).toBe("due");
    session.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("ignores duplicate speech completion callbacks", () => {
    const engine = new FakeEngine();
    const session = new DictationSession(engine, ["uno"], settings);
    session.start();
    const request = engine.requests[0];
    engine.end();
    vi.advanceTimersByTime(1000);
    request.onEnd();
    vi.advanceTimersByTime(1000);
    expect(engine.requests).toHaveLength(2);
  });
  it("keeps navigation and repeat paused until the user resumes", () => {
    const engine = new FakeEngine();
    const session = new DictationSession(engine, ["uno", "due"], settings);
    session.start();
    session.pause();
    session.navigate(1);
    session.repeat();
    expect(session.getSnapshot()).toMatchObject({ phase: "paused", index: 1 });
    expect(engine.requests).toHaveLength(1);
    session.resume();
    expect(engine.requests.at(-1)!.text).toBe("due");
    session.navigate(1);
    expect(engine.requests).toHaveLength(2);
  });
  it("uses the current completed segment for repeat during the writing pause", () => {
    const engine = new FakeEngine();
    const session = new DictationSession(engine, ["uno", "due"], {
      ...settings,
      repetitions: 1,
    });
    session.start();
    engine.end();
    session.repeat();
    expect(engine.requests.at(-1)!.text).toBe("uno");
    expect(session.getSnapshot().reading).toBe(1);
  });
  it("handles errors, explicit retry, disposal, and zero pauses", () => {
    const engine = new FakeEngine();
    const session = new DictationSession(engine, ["uno"], {
      ...settings,
      repeatPause: 0,
      writePause: 0,
    });
    session.start();
    engine.requests[0].onError("offline");
    expect(session.getSnapshot()).toMatchObject({
      phase: "error",
      error: "offline",
    });
    session.repeat();
    engine.end();
    vi.runOnlyPendingTimers();
    expect(session.getSnapshot().reading).toBe(2);
    const last = engine.requests.at(-1)!;
    session.dispose();
    last.onEnd();
    last.onError("stale");
    vi.runAllTimers();
    expect(vi.getTimerCount()).toBe(0);
    expect(engine.active).toBe(false);
  });
  it("completes an empty session safely", () => {
    const session = new DictationSession(new FakeEngine(), [], settings);
    session.start();
    expect(session.getSnapshot().phase).toBe("completed");
  });
  it("makes disposal idempotent without canceling a replacement session", () => {
    const engine = new FakeEngine();
    const previous = new DictationSession(engine, ["uno"], settings);
    previous.start();
    previous.dispose();
    const replacement = new DictationSession(engine, ["due"], settings);
    replacement.start();
    previous.dispose();
    previous.start();
    previous.pause();
    previous.resume();
    previous.repeat();
    previous.navigate(1);
    previous.finish();
    expect(engine.active).toBe(true);
    expect(engine.requests).toHaveLength(2);
    expect(replacement.getSnapshot().phase).toBe("speaking");
    replacement.dispose();
  });
});
