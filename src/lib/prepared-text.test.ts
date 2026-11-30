import { Blob as NodeBlob } from "node:buffer";
import { it, expect, vi, afterEach, beforeEach } from "vitest";
import { library } from "./library";
import { prepareTextAudio } from "./prepared-text";
import { decodeWav } from "./wav";
import { AudioSession } from "./audio-session";
import { stubMedia } from "../test-support";
const text = library.find((t) => t.id === "en-happy-thought")!;
const groups = text.groups.beginner;
const settings = {
  voice: { id: "test", name: "test", lang: "en-GB", local: true },
  rate: 0.75,
  repetitions: 2,
  repeatPause: 2,
  writePause: 3,
  initialReading: true,
  finalReading: true,
  fullReadingRate: 1,
};
const pcm = (seconds: number) => ({
  samples: new Int16Array(8000 * seconds).fill(1000),
  sampleRate: 8000,
});
const material = {
  full: pcm(text.units.length),
  marks: text.units.map((_, i) => i),
  groups: new Map(groups.map((g) => [g, pcm(1)])),
};
const stretch = vi.fn(async (input: ReturnType<typeof pcm>, rate: number) => ({
  ...input,
  samples: new Int16Array(Math.ceil(input.samples.length / rate)).fill(1000),
}));
const prepare = (extra = {}) =>
  prepareTextAudio(
    text,
    groups,
    material,
    { ...settings, ...extra },
    new AbortController().signal,
    stretch,
  );
beforeEach(() => vi.stubGlobal("Blob", NodeBlob));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("composes continuous initial/final readings and proportional writing pauses into a 1× native stream", async () => {
  const clip = await prepare();
  expect(clip.playbackRate).toBe(1);
  expect(clip.steps!.map((s) => s.role)).toEqual([
    "intro",
    ...groups.map(() => "group"),
    "review",
  ]);
  const intro = clip.cues.filter((c) => c.role === "intro");
  expect(intro).toHaveLength(groups.length);
  expect(
    intro.every((c, i) =>
      i === 0 ? c.start === 0 : c.start === intro[i - 1].end,
    ),
  ).toBe(true);
  expect(intro.at(-1)!.end).toBe(text.units.length);
  const writing = clip.cues.filter(
    (c) =>
      c.role === "group" && c.phase === "waiting" && c.waitKind === "write",
  );
  expect(writing.reduce((n, c) => n + c.end - c.start, 0)).toBeCloseTo(
    text.wordCount * 3,
  );
  expect(
    clip.cues.filter((c) => c.role === "group" && c.phase === "speaking"),
  ).toHaveLength(groups.length * 2);
  expect(
    decodeWav(await clip.blob.arrayBuffer()).samples.length / 8000,
  ).toBeCloseTo(clip.duration);
  expect(stretch).toHaveBeenCalledWith(material.full, 1);
});
it("can omit full readings, and rejects excessive sessions and canceled preparation without truncating", async () => {
  const clip = await prepare({
    initialReading: false,
    finalReading: false,
    repetitions: 1,
    repeatPause: 30,
  });
  expect(clip.steps!.every((s) => s.role === "group")).toBe(true);
  expect(clip.cues.some((c) => c.waitKind === "repeat")).toBe(false);
  await expect(prepare({ writePause: 120 })).rejects.toThrow("20 minuti");
  const abort = new AbortController();
  abort.abort();
  await expect(
    prepareTextAudio(text, groups, material, settings, abort.signal, stretch),
  ).rejects.toMatchObject({ name: "AbortError" });
});
it("captures full-reading boundaries during hidden playback and navigates whole phases as logical steps", async () => {
  stubMedia();
  const clip = await prepare();
  const audio = new Audio();
  const session = new AudioSession(clip, audio, undefined);
  session.start();
  await Promise.resolve();
  audio.currentTime = material.full.samples.length / 8000 - 0.1;
  audio.dispatchEvent(new Event("timeupdate"));
  expect(session.getSnapshot().heardIndices).toEqual(groups.map((_, i) => i));
  expect(session.getSnapshot().role).toBe("intro");
  session.navigate(1);
  expect(audio.currentTime).toBe(clip.steps![1].start);
  expect(session.getSnapshot().role).toBe("group");
  expect(session.getSnapshot().index).toBe(0);
  session.navigate(-1);
  expect(audio.currentTime).toBe(0);
  session.finish();
  expect(session.getSnapshot().heardIndices).toEqual(groups.map((_, i) => i));
  session.dispose();
});
it("does not count skipped groups when terminating early in a full reading", async () => {
  stubMedia();
  const clip = await prepare();
  const audio = new Audio();
  const session = new AudioSession(clip, audio, undefined);
  session.start();
  await Promise.resolve();
  audio.currentTime = 0.1;
  audio.dispatchEvent(new Event("timeupdate"));
  session.navigate(1);
  session.finish();
  expect(session.getSnapshot().heardIndices).toEqual([0]);
  session.dispose();
});

it("rejects a session whose pauses fit but full readings and speech exceed the limit before starting DSP", async () => {
  const worker = vi.fn();
  const long = {
    ...material,
    full: pcm(590),
    marks: text.units.map((_, i) => i * 10),
  };
  await expect(
    prepareTextAudio(
      text,
      groups,
      long,
      settings,
      new AbortController().signal,
      worker,
    ),
  ).rejects.toThrow("20 minuti");
  expect(worker).not.toHaveBeenCalled();
});
