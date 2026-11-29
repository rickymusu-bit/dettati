// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { prepareAudio, encodeWav } from "./prepared-audio";
import type { RenderSpeech } from "./audio-speech";
const settings = {
  voice: { id: "en", name: "English", lang: "en-GB", local: true },
  rate: 0.75,
  repetitions: 2,
  repeatPause: 2,
  writePause: 3,
};
const render = () =>
  vi.fn<RenderSpeech>(async () => ({
    samples: new Int16Array(8000).fill(400),
    sampleRate: 8000,
  }));
describe("prepared dictation audio", () => {
  it("encodes PCM, complete repetitions and pauses in a single WAV with an exact timeline", async () => {
    const synth = render();
    const progress = vi.fn();
    const clip = await prepareAudio(
      synth,
      ["Monday", "Tuesday"],
      settings,
      new AbortController().signal,
      progress,
    );
    expect(clip.duration).toBe(14);
    expect(
      clip.cues.map(({ phase, start, end, index, reading }) => [
        phase,
        start,
        end,
        index,
        reading,
      ]),
    ).toEqual([
      ["speaking", 0, 1, 0, 1],
      ["waiting", 1, 3, 0, 1],
      ["speaking", 3, 4, 0, 2],
      ["waiting", 4, 7, 0, 2],
      ["speaking", 7, 8, 1, 1],
      ["waiting", 8, 10, 1, 1],
      ["speaking", 10, 11, 1, 2],
      ["waiting", 11, 14, 1, 2],
    ]);
    const buffer = await clip.blob.arrayBuffer();
    const data = new DataView(buffer);
    expect(new TextDecoder().decode(buffer.slice(0, 4))).toBe("RIFF");
    expect(data.getUint32(24, true)).toBe(8000);
    expect(data.getUint32(40, true)).toBe(14 * 8000 * 2);
    expect(buffer.byteLength).toBe(44 + 14 * 8000 * 2);
    expect(data.getInt16(44, true)).toBe(400);
    expect(data.getInt16(44 + 8000 * 2, true)).toBe(0);
    expect(data.getInt16(44 + 3 * 8000 * 2, true)).toBe(400);
    expect(progress.mock.calls.map(([done]) => done)).toEqual([1, 2]);
    expect(synth).toHaveBeenCalledWith(
      "Monday",
      settings.voice,
      0.75,
      expect.any(AbortSignal),
    );
  });
  it("reuses identical words and allows zero pauses without artificial silence", async () => {
    const synth = render();
    const clip = await prepareAudio(
      synth,
      ["hello", "hello"],
      { ...settings, repeatPause: 0, writePause: 0 },
      new AbortController().signal,
      () => {},
    );
    expect(synth).toHaveBeenCalledTimes(1);
    expect(clip.duration).toBe(4);
    expect(clip.cues.every((cue) => cue.phase === "speaking")).toBe(true);
    expect(encodeWav([new Int16Array([-32768, 32767])], 8000).type).toBe(
      "audio/wav",
    );
  });
  it("rejects cancellation before rendering and after an in-flight render", async () => {
    const controller = new AbortController();
    controller.abort();
    const synth = render();
    await expect(
      prepareAudio(synth, ["one"], settings, controller.signal, () => {}),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(synth).not.toHaveBeenCalled();
    const another = new AbortController();
    const pending = prepareAudio(
      async () => {
        another.abort();
        return { samples: new Int16Array(8000), sampleRate: 8000 };
      },
      ["one"],
      settings,
      another.signal,
      () => {},
    );
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });
  it("limits memory usage and reports unsupported sample formats", async () => {
    await expect(
      prepareAudio(
        render(),
        Array(20).fill("word"),
        { ...settings, writePause: 120 },
        new AbortController().signal,
        () => {},
      ),
    ).rejects.toThrow("20 minuti");
    await expect(
      prepareAudio(
        async () => ({ samples: new Int16Array(), sampleRate: 0 }),
        ["word"],
        settings,
        new AbortController().signal,
        () => {},
      ),
    ).rejects.toThrow("Audio non disponibile");
  });
});

it.each([0.5, 0.75, 1.2, 1.5])(
  "keeps real pause durations at native playback rate %s",
  async (rate) => {
    const clip = await prepareAudio(
      render(),
      ["word"],
      { ...settings, rate },
      new AbortController().signal,
      vi.fn(),
      rate,
    );
    expect(clip.playbackRate).toBe(rate);
    expect(clip.duration / rate).toBeCloseTo(2 / rate + 5);
    const waits = clip.cues.filter((cue) => cue.phase === "waiting");
    expect((waits[0].end - waits[0].start) / rate).toBeCloseTo(2);
    expect((waits[1].end - waits[1].start) / rate).toBeCloseTo(3);
  },
);
