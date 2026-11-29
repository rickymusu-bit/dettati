import { vi } from "vitest";
import type { AudioSpeechEngine } from "./lib/audio-speech";
import { prepareAudio } from "./lib/prepared-audio";
import voices from "../shared/tts-voices.json";

export function mockEngine(): AudioSpeechEngine & {
  prepare: ReturnType<typeof vi.fn<NonNullable<AudioSpeechEngine["prepare"]>>>;
  speak: ReturnType<typeof vi.fn<AudioSpeechEngine["speak"]>>;
  cancel: ReturnType<typeof vi.fn<() => void>>;
} {
  const render = vi.fn(async () => ({
    samples: new Int16Array(800),
    sampleRate: 8000,
  }));
  return {
    supported: true,
    voices: () => voices.map((voice) => ({ ...voice })),
    subscribeVoices: () => () => {},
    render,
    prepare: vi.fn((segments, settings, signal, progress) =>
      prepareAudio(render, segments, settings, signal, progress, settings.rate),
    ),
    speak: vi.fn(),
    cancel: vi.fn(() => {}),
  };
}
export function stubMedia() {
  const NativeURL = URL;
  vi.stubGlobal(
    "URL",
    class extends NativeURL {
      static createObjectURL = vi.fn(() => "blob:dictation");
      static revokeObjectURL = vi.fn();
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  const prototype = HTMLDialogElement.prototype;
  for (const method of ["showModal", "close"] as const) {
    if (!prototype[method])
      Object.defineProperty(prototype, method, {
        configurable: true,
        value() {},
      });
  }
  vi.spyOn(prototype, "showModal").mockImplementation(function (
    this: HTMLDialogElement,
  ) {
    this.open = true;
  });
  vi.spyOn(prototype, "close").mockImplementation(function (
    this: HTMLDialogElement,
  ) {
    this.open = false;
  });
}
