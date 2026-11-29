// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordedSpeechEngine } from "./recorded-speech";
import { encodeWav } from "./prepared-audio";
import { decodeWav } from "./wav";

const engine = () => new RecordedSpeechEngine("https://tts.example/synthesize");
const voice = engine().voices()[0];
const settings = {
  voice,
  rate: 0.75,
  repetitions: 3,
  repeatPause: 1,
  writePause: 2,
};
const signal = () => new AbortController().signal;
async function response(count = 2) {
  const wav = await encodeWav(
    [new Int16Array(count * 8000).fill(1200)],
    8000,
  ).arrayBuffer();
  return {
    audio: Buffer.from(wav).toString("base64"),
    boundaries: Array.from({ length: count }, (_, i) => ({
      start: i,
      end: i + 1,
    })),
  };
}
afterEach(() => vi.unstubAllGlobals());
describe("Google Cloud dictation audio", () => {
  it("rejects over-budget preparation before any download or synthesis", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const words = Array.from(
      { length: 100 },
      (_, i) => String(i).padStart(3, "0") + "x".repeat(47),
    );
    words[99] += "x";
    await expect(
      engine().prepare(["Monday", ...words], settings, signal(), vi.fn()),
    ).rejects.toThrow("5.000");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("synthesizes each distinct word once, composes repetitions locally and reuses cached speech", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(await response())));
    vi.stubGlobal("fetch", fetcher);
    const speech = engine();
    const clip = await speech.prepare(
      ["newwordone", "newwordtwo", "newwordone"],
      settings,
      signal(),
      vi.fn(),
    );
    expect(clip.duration).toBe(18);
    expect(clip.playbackRate).toBe(0.75);
    expect(clip.duration / clip.playbackRate!).toBe(24);
    expect(clip.cues.filter((cue) => cue.phase === "speaking")).toHaveLength(9);
    expect(decodeWav(await clip.blob.arrayBuffer()).samples.length).toBe(
      18 * 8000,
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
      voice: voice.id,
      rate: 1,
      segments: ["newwordone", "newwordtwo"],
    });
    expect(fetcher.mock.calls[0][1]).toMatchObject({
      credentials: "omit",
      cache: "no-store",
    });
    await speech.render("newwordone", voice, 1.5, signal());
    expect(fetcher).toHaveBeenCalledTimes(1);
    const canceled = new AbortController();
    canceled.abort();
    await expect(
      speech.render("newwordone", voice, 0.75, canceled.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
  it("batches long lists to respect the per-request segment limit", async () => {
    const fetcher = vi.fn(
      async (_url, options) =>
        new Response(
          JSON.stringify(
            await response(JSON.parse(options.body).segments.length),
          ),
        ),
    );
    vi.stubGlobal("fetch", fetcher);
    await engine().prepare(
      Array.from({ length: 101 }, (_, i) => `word ${i}`),
      { ...settings, repetitions: 1, writePause: 0 },
      signal(),
      vi.fn(),
    );
    expect(
      fetcher.mock.calls.map(
        ([, options]) => JSON.parse(options.body).segments.length,
      ),
    ).toEqual([100, 1]);
  });
  it("rejects unknown voices, excessive pauses and oversized segments before any service call", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await expect(
      engine().render("newwordone", { ...voice, lang: "en-US" }, 1, signal()),
    ).rejects.toThrow("Voce");
    await expect(
      engine().render("x".repeat(5001), voice, 1, signal()),
    ).rejects.toThrow("5.000");
    await expect(
      engine().prepare(
        Array(11).fill("newwordone"),
        { ...settings, writePause: 120 },
        signal(),
        vi.fn(),
      ),
    ).rejects.toThrow("lungo");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("reports service throttling and rejects invalid audio boundaries", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(
      engine().render("newwordone", voice, 1, signal()),
    ).rejects.toThrow("Limite");
    const invalid = await response(1);
    invalid.boundaries[0].end = 100;
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify(invalid)));
    await expect(
      engine().render("newwordone", voice, 1, signal()),
    ).rejects.toThrow("Tempi");
  });
  it("only offers voices from the agreed regional variants", () => {
    const voices = engine().voices();
    expect([...new Set(voices.map((item) => item.lang))]).toEqual([
      "en-GB",
      "fr-FR",
      "es-ES",
      "de-DE",
    ]);
    expect(voices.every((item) => !item.local)).toBe(true);
  });
});
