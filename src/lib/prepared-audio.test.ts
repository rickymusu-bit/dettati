// @vitest-environment node
import { expect, it, vi } from "vitest";
import { prepareAudio } from "./prepared-audio";
import { composePhases } from "./three-phase";
import { decodeWav } from "./wav";
const pcm = (value = 400, seconds = 1) => ({
  sampleRate: 8000,
  samples: new Int16Array(Math.round(8000 * seconds)).fill(value),
});
const settings = {
  voice: { id: "en", name: "English", lang: "en-GB", local: false },
  rate: 0.5,
  repetitions: 3,
  repeatPause: 15,
  writePause: 120,
};
const signal = () => new AbortController().signal;
it("composes three phases at recorded speed, ignoring obsolete speed and repetition preferences", async () => {
  const render = vi.fn(
    async (
      _text: string,
      _voice: unknown,
      _rate: number,
      _signal: AbortSignal,
    ) => pcm(),
  );
  const clip = await prepareAudio(
    render,
    ["Monday", "Tuesday"],
    settings,
    signal(),
    vi.fn(),
    0.5,
  );
  expect(clip.playbackRate).toBe(1);
  expect(clip.stages?.map((s) => s.role)).toEqual(["intro", "group", "review"]);
  expect(
    clip.cues.filter((c) => c.kind === "speech").map((c) => [c.role, c.index]),
  ).toEqual([
    ["intro", 0],
    ["intro", 1],
    ["group", 0],
    ["group", 1],
    ["review", 0],
    ["review", 1],
  ]);
  expect(clip.cues.filter((c) => c.kind === "signal")).toHaveLength(6);
  expect(clip.duration).toBeCloseTo(6 + 16 + 0.6 + 1.8 + 4);
  expect(clip.stages?.at(-1)?.end).toBe(clip.duration);
  expect(render.mock.calls[0]).toEqual([
    "Monday",
    settings.voice,
    1,
    expect.any(AbortSignal),
  ]);
  const decoded = decodeWav(await clip.blob.arrayBuffer());
  expect(decoded.samples.length / decoded.sampleRate).toBeCloseTo(
    clip.duration,
  );
  const speech = clip.cues.find((c) => c.kind === "speech")!;
  expect(
    [
      ...decoded.samples.slice(
        Math.round(speech.start * 8000),
        Math.round(speech.end * 8000),
      ),
    ].every((s) => s === 400),
  ).toBe(true);
  const tones = clip.cues.filter((c) => c.kind === "signal");
  expect(
    decoded.samples.slice(
      Math.round(tones[0].start * 8000),
      Math.round(tones[0].end * 8000),
    ),
  ).not.toEqual(
    decoded.samples.slice(
      Math.round(tones[1].start * 8000),
      Math.round(tones[1].end * 8000),
    ),
  );
});
it("keeps punctuation in place, in separate PCM with pauses, only during dictation", async () => {
  const clip = composePhases(
    ["Hello, Paul!"],
    {
      full: pcm(100, 2),
      marks: [0],
      speech: new Map([
        ["Hello", pcm(200)],
        ["Paul", pcm(300)],
      ]),
      punctuation: new Map([
        ["comma", pcm(600, 0.5)],
        ["exclamation mark", pcm(700, 0.5)],
      ]),
    },
    "en-GB",
    signal(),
  );
  expect(
    clip.cues.filter((c) => c.role === "group").map((c) => c.kind),
  ).toEqual([
    "signal",
    "speech",
    "silence",
    "punctuation",
    "silence",
    "speech",
    "silence",
    "punctuation",
    "silence",
    "silence",
    "signal",
    "silence",
  ]);
  expect(clip.cues.filter((c) => c.kind === "punctuation")).toHaveLength(2);
  expect(
    clip.cues.find(
      (c) => c.role === "group" && Math.abs(c.end - c.start - 16) < 0.00001,
    ),
  ).toBeTruthy();
  const decoded = decodeWav(await clip.blob.arrayBuffer()),
    announced = clip.cues.find((c) => c.kind === "punctuation")!;
  expect(decoded.samples[Math.round(announced.start * 8000)]).toBe(600);
  expect(
    clip.cues.filter((c) => c.kind === "speech" && c.role !== "group"),
  ).toHaveLength(2);
});
it("reuses duplicate clips and aborts before or after rendering", async () => {
  const render = vi.fn(async () => pcm());
  await prepareAudio(render, ["Monday", "Monday"], settings, signal(), vi.fn());
  expect(render).toHaveBeenCalledOnce();
  const c = new AbortController();
  c.abort();
  await expect(
    prepareAudio(render, ["Monday"], settings, c.signal, vi.fn()),
  ).rejects.toMatchObject({ name: "AbortError" });
  const d = new AbortController();
  await expect(
    prepareAudio(
      async () => {
        d.abort();
        return pcm();
      },
      ["Monday"],
      settings,
      d.signal,
      vi.fn(),
    ),
  ).rejects.toMatchObject({ name: "AbortError" });
});
it("validates sample formats, alignment and total duration including the three phases", () => {
  expect(() =>
    composePhases(
      ["x"],
      { speech: new Map([["x", pcm(1, 400)]]) },
      "en-GB",
      signal(),
    ),
  ).toThrow("20 minuti");
  expect(() =>
    composePhases(
      ["x"],
      {
        speech: new Map([["x", { sampleRate: 0, samples: new Int16Array() }]]),
      },
      "en-GB",
      signal(),
    ),
  ).toThrow("Formato");
  expect(() =>
    composePhases(
      ["x"],
      { speech: new Map([["x", pcm(1, 0)]]) },
      "en-GB",
      signal(),
    ),
  ).toThrow("Audio");
  expect(() =>
    composePhases(
      ["x", "y"],
      { full: pcm(), marks: [0, 2], speech: new Map() },
      "en-GB",
      signal(),
    ),
  ).toThrow("Riferimenti");
});
