// @vitest-environment node
import { wordKey } from "../../shared/word-key";
import { afterEach, expect, it, vi } from "vitest";
import { RecordedSpeechEngine } from "./recorded-speech";
import { StaticAudioCatalog } from "./static-audio";
import {
  predefinedSegments,
  predefinedTexts,
  previewText,
  recordingKey,
} from "./predefined-material";
import { encodeWav } from "./prepared-audio";
import { segmentText } from "./segments";
import { wizardLanguages, wizardTopics } from "./word-wizard";
import { themes } from "./collections";
import voices from "../../shared/tts-voices.json";

const voice = voices[0];
const file = `${"a".repeat(64)}.wav`;
const settings = {
  voice,
  rate: 0.75,
  repetitions: 2,
  repeatPause: 2,
  writePause: 3,
};
const signal = () => new AbortController().signal;
async function wav() {
  return encodeWav([new Int16Array(8000).fill(1000)], 8000).arrayBuffer();
}
const catalog = (texts: string[]) =>
  new StaticAudioCatalog(
    {
      version: 1,
      clips: Object.fromEntries(
        texts.map((text) => [recordingKey(voice.id, text), file]),
      ),
    },
    "/dettati/audio/",
  );
afterEach(() => vi.unstubAllGlobals());

it("covers every public collection, example text segment and preview in the correct locale", () => {
  for (const language of wizardLanguages) {
    const locale = language.requiredLocale ?? "fr-FR";
    const words = new Set(predefinedSegments(locale));
    for (const topic of wizardTopics(
      language.id,
      themes.map((theme) => theme.id),
    ))
      for (const word of topic.words)
        expect(words.has(wordKey(word))).toBe(true);
    for (const phrase of segmentText(
      predefinedTexts[language.contentLanguage],
      locale,
    ))
      expect(words.has(wordKey(phrase))).toBe(true);
    expect(words.has(wordKey(previewText[language.contentLanguage]))).toBe(
      true,
    );
  }
});
it("uses only static GETs for known material, across speed changes, repetitions and app reloads", async () => {
  const bytes = await wav();
  const fetcher = vi.fn(async () => new Response(bytes));
  vi.stubGlobal("fetch", fetcher);
  const speech = new RecordedSpeechEngine(
    undefined,
    catalog(["Monday", "Tuesday"]),
  );
  const clip = await speech.prepare(
    ["Monday", "Tuesday", "Monday"],
    settings,
    signal(),
    vi.fn(),
  );
  expect(clip.playbackRate).toBe(0.75);
  expect(clip.duration / clip.playbackRate!).toBe(23);
  await speech.prepare(
    ["Tuesday", "Monday"],
    { ...settings, rate: 1.5 },
    signal(),
    vi.fn(),
  );
  expect(fetcher).toHaveBeenCalledTimes(2);
  await new RecordedSpeechEngine(undefined, catalog(["Monday"])).render(
    "Monday",
    voice,
    0.5,
    signal(),
  );
  expect(fetcher).toHaveBeenCalledTimes(3);
  for (const [url, options] of fetcher.mock.calls as unknown as [
    string,
    RequestInit,
  ][]) {
    expect(url).toBe(`/dettati/audio/${file}`);
    expect(options).toMatchObject({
      cache: "force-cache",
      credentials: "omit",
    });
    expect(options.method).toBeUndefined();
  }
});
it("sends only new material from an edited list to Google Cloud, always at the reusable base speed", async () => {
  const bytes = await wav();
  const fetcher = vi.fn(async (_url, options) =>
    options.method === "POST"
      ? new Response(
          JSON.stringify({
            audio: Buffer.from(bytes).toString("base64"),
            boundaries: [{ start: 0, end: 1 }],
          }),
        )
      : new Response(bytes),
  );
  vi.stubGlobal("fetch", fetcher);
  await new RecordedSpeechEngine(
    "https://tts.example/synthesize",
    catalog(["Monday"]),
  ).prepare(
    ["Monday", "unlistedword", "Monday", "unlistedword"],
    settings,
    signal(),
    vi.fn(),
  );
  const posts = fetcher.mock.calls.filter(
    ([, options]) => options.method === "POST",
  );
  expect(posts).toHaveLength(1);
  expect(JSON.parse(posts[0][1].body)).toEqual({
    voice: voice.id,
    rate: 1,
    segments: ["unlistedword"],
  });
});
it("never falls back to live synthesis for missing, failed or corrupt predefined recordings", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const missing = new RecordedSpeechEngine(
    "https://tts.example/synthesize",
    catalog([]),
  );
  await expect(missing.render("Monday", voice, 1, signal())).rejects.toThrow(
    "predefinito non disponibile",
  );
  expect(fetcher).not.toHaveBeenCalled();
  fetcher
    .mockResolvedValueOnce(new Response("", { status: 404 }))
    .mockResolvedValueOnce(new Response("not audio"));
  const speech = new RecordedSpeechEngine(
    "https://tts.example/synthesize",
    catalog(["Monday"]),
  );
  await expect(speech.render("Monday", voice, 1, signal())).rejects.toThrow(
    "caricare",
  );
  await expect(speech.render("Monday", voice, 1, signal())).rejects.toThrow(
    "non valido",
  );
  expect(
    fetcher.mock.calls.every(([, options]) => options.method !== "POST"),
  ).toBe(true);
});
it("supports predefined texts without a backend and reports missing custom-service configuration", async () => {
  const phrases = segmentText(predefinedTexts.en, "en-GB");
  const bytes = await wav();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(bytes)),
  );
  const speech = new RecordedSpeechEngine(undefined, catalog(phrases));
  expect(
    (await speech.prepare(phrases, settings, signal(), vi.fn())).total,
  ).toBe(phrases.length);
  await expect(
    speech.render("unlistedword", voice, 1, signal()),
  ).rejects.toThrow("personalizzati");
});
