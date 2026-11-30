// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { RecordedSpeechEngine } from "./recorded-speech";
import { StaticAudioCatalog } from "./static-audio";
import { recordingKey, predefinedTexts } from "./predefined-material";
import { segmentText } from "./segments";
import { encodeWav } from "./prepared-audio";
import { decodeWav } from "./wav";
import { library } from "./library";
import { wordKey } from "../../shared/word-key";
import { dictationParts } from "./punctuation";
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
  expect(clip.duration).toBeCloseTo(40);
  expect(clip.playbackRate).toBe(1);
  expect(clip.cues.filter((cue) => cue.phase === "speaking")).toHaveLength(9);
  expect(decodeWav(await clip.blob.arrayBuffer()).samples.length).toBe(
    40 * 8000,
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
      Array(151).fill("Monday"),
      { ...settings, writePause: 120 },
      signal(),
      vi.fn(),
    ),
  ).rejects.toThrow("20 minuti");
  await expect(
    engine().prepare(Array(1001).fill("Monday"), settings, signal(), vi.fn()),
  ).rejects.toThrow("20 minuti");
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
it("offers only the six agreed voices in their exact locales", () => {
  const voices = engine().voices();
  expect(voices).toHaveLength(6);
  expect([...new Set(voices.map((item) => item.lang))]).toEqual([
    "en-GB",
    "fr-FR",
    "de-DE",
  ]);
});
it("loads speech and structural punctuation with different voices of the exact same locale", async () => {
  const text = library.find((t) => t.id === "fr-arc-en-ciel")!;
  const selected = new RecordedSpeechEngine()
    .voices()
    .find((v) => v.lang === text.language)!;
  const read = vi.fn(async (_text: string, v: typeof selected) => ({
    sampleRate: 8000,
    samples: new Int16Array(8000 * 4).fill(v.id === selected.id ? 1000 : 2000),
  }));
  const catalog = {
    read,
    marks: () => text.units.map((_, i) => i * 0.1),
  } as unknown as StaticAudioCatalog;
  const prepared = await new RecordedSpeechEngine(catalog).prepare(
    text.groups.beginner,
    { ...settings, voice: selected, textId: text.id },
    signal(),
    vi.fn(),
  );
  expect(prepared.stages?.map((s) => s.role)).toEqual([
    "intro",
    "group",
    "review",
  ]);
  for (const part of text.groups.beginner.flatMap((g) =>
    dictationParts(g, text.language),
  )) {
    const calls = read.mock.calls.filter(
      ([s]) => wordKey(s) === wordKey(part.text),
    );
    expect(calls.length).toBeGreaterThan(0);
    expect(
      calls.some(
        ([, v]) =>
          v.lang === selected.lang &&
          (part.kind === "punctuation"
            ? v.id !== selected.id
            : v.id === selected.id),
      ),
    ).toBe(true);
  }
});
