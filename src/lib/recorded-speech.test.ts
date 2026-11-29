// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { RecordedSpeechEngine } from "./recorded-speech";
import { StaticAudioCatalog } from "./static-audio";
import { recordingKey, predefinedTexts } from "./predefined-material";
import { segmentText } from "./segments";
import { encodeWav } from "./prepared-audio";
import { decodeWav } from "./wav";
const voice = new RecordedSpeechEngine().voices()[0];
const settings = {
  voice,
  rate: 0.75,
  repetitions: 3,
  repeatPause: 1,
  writePause: 2,
};
const signal = () => new AbortController().signal;
function engine(words: string[] = ["Monday", "Tuesday"]) {
  return new RecordedSpeechEngine(
    new StaticAudioCatalog(
      {
        version: 1,
        clips: Object.fromEntries(
          words.map((text) => [
            recordingKey(voice.id, text),
            `${"a".repeat(64)}.wav`,
          ]),
        ),
      },
      "/dettati/audio/",
    ),
  );
}
async function downloads() {
  const bytes = await encodeWav(
    [new Int16Array(8000).fill(1200)],
    8000,
  ).arrayBuffer();
  const fetcher = vi.fn(
    async (_url: string, _options: RequestInit) => new Response(bytes),
  );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
afterEach(() => vi.unstubAllGlobals());
it("rejects arbitrary material before any download, including when mixed with known words", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(
    engine().prepare(
      ["Monday", "arbitrary input"],
      settings,
      signal(),
      vi.fn(),
    ),
  ).rejects.toThrow("predefinito");
  expect(fetcher).not.toHaveBeenCalled();
});
it("downloads distinct predefined words once and composes pauses and repetitions locally", async () => {
  const fetcher = await downloads();
  const speech = engine();
  const clip = await speech.prepare(
    ["Monday", "Tuesday", "Monday"],
    settings,
    signal(),
    vi.fn(),
  );
  expect(clip.duration).toBe(18);
  expect(clip.playbackRate).toBe(0.75);
  expect(clip.cues.filter((cue) => cue.phase === "speaking")).toHaveLength(9);
  expect(decodeWav(await clip.blob.arrayBuffer()).samples.length).toBe(
    18 * 8000,
  );
  expect(fetcher).toHaveBeenCalledTimes(2);
  await speech.render("Monday", voice, 1.5, signal());
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(
    fetcher.mock.calls.every(
      ([, options]) => (options as RequestInit).method === "GET",
    ),
  ).toBe(true);
  const stopped = new AbortController();
  stopped.abort();
  await expect(
    speech.render("Monday", voice, 1, stopped.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
});
it("rejects unknown voices and excessive pauses or segment counts before downloads", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(
    engine().render("Monday", { ...voice, lang: "en-US" }, 1, signal()),
  ).rejects.toThrow("Voce");
  await expect(
    engine().prepare(
      Array(11).fill("Monday"),
      { ...settings, writePause: 120 },
      signal(),
      vi.fn(),
    ),
  ).rejects.toThrow("lungo");
  await expect(
    engine().prepare(Array(1001).fill("Monday"), settings, signal(), vi.fn()),
  ).rejects.toThrow("lungo");
  expect(fetcher).not.toHaveBeenCalled();
});
it("plays whole predefined text segments and reuses them after changing speed", async () => {
  const fetcher = await downloads();
  const phrases = segmentText(predefinedTexts.en, "en-GB");
  const speech = engine(phrases);
  expect(
    (await speech.prepare(phrases, settings, signal(), vi.fn())).total,
  ).toBe(phrases.length);
  await speech.prepare(phrases, { ...settings, rate: 1.2 }, signal(), vi.fn());
  expect(fetcher).toHaveBeenCalledTimes(phrases.length);
});
it("reports missing static files without trying any synthesis service", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(engine([]).render("Monday", voice, 1, signal())).rejects.toThrow(
    "predefinito non disponibile",
  );
  expect(fetcher).not.toHaveBeenCalled();
});
it("offers only the eight agreed voices in their exact locales", () => {
  const voices = engine().voices();
  expect(voices).toHaveLength(8);
  expect([...new Set(voices.map((item) => item.lang))]).toEqual([
    "en-GB",
    "fr-FR",
    "es-ES",
    "de-DE",
  ]);
});
