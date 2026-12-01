// @vitest-environment node
import { wordKey } from "../../shared/word-key";
import { afterEach, expect, it, vi } from "vitest";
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
const signal = () => new AbortController().signal;
const isManifest = (url: string) => new URL(url, "https://example.test").pathname.endsWith("/manifest.json");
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
it("requests only local catalog WAV files with no credentials", async () => {
  const bytes = await wav();
  const fetcher = vi.fn(async () => new Response(bytes));
  vi.stubGlobal("fetch", fetcher);
  await catalog(["Monday"]).read("Monday", voice, signal());
  expect(fetcher).toHaveBeenCalledWith(
    `/dettati/audio/${file}`,
    expect.objectContaining({
      method: "GET",
      cache: "force-cache",
      credentials: "omit",
    }),
  );
});
it("rejects foreign material and missing manifest entries before fetching", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(catalog([]).read("Monday", voice, signal())).rejects.toThrow(
    "predefinito non disponibile",
  );
  await expect(
    catalog([]).read("arbitrary input", voice, signal()),
  ).rejects.toThrow("predefinito");
  expect(fetcher).not.toHaveBeenCalled();
});
it("handles failed, corrupt and canceled downloads without a synthesis fallback", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("", { status: 404 }))
    .mockResolvedValueOnce(new Response("not audio"));
  vi.stubGlobal("fetch", fetcher);
  const source = catalog(["Monday"]);
  await expect(source.read("Monday", voice, signal())).rejects.toThrow(
    "caricare",
  );
  await expect(source.read("Monday", voice, signal())).rejects.toThrow(
    "non valido",
  );
  const stopped = new AbortController();
  stopped.abort();
  await expect(
    source.read("Monday", voice, stopped.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(
    fetcher.mock.calls.every(([, options]) => options.method === "GET"),
  ).toBe(true);
});

it("loads the static manifest lazily once and never fetches it for arbitrary input", async () => {
  const bytes = await wav();
  const index = {
    version: 1,
    clips: { [recordingKey(voice.id, "Monday")]: file },
  };
  const fetcher = vi.fn(async (url: string) =>
    isManifest(url) ? Response.json(index) : new Response(bytes),
  );
  vi.stubGlobal("fetch", fetcher);
  const source = new StaticAudioCatalog(undefined, "/dettati/audio/");
  await expect(
    source.read("unlisted user input", voice, signal()),
  ).rejects.toThrow("predefinito");
  expect(fetcher).not.toHaveBeenCalled();
  await source.read("Monday", voice, signal());
  await source.read("Monday", voice, signal());
  expect(
    fetcher.mock.calls.filter(([u]) => isManifest(u)),
  ).toHaveLength(1);
  expect(
    fetcher.mock.calls.every(([u]) => u.startsWith("/dettati/audio/")),
  ).toBe(true);
});

it("revalidates the index after a deployment while keeping hashed clips immutable", async () => {
  const bytes = await wav();
  const index = {
    version: 1,
    clips: { [recordingKey(voice.id, "Monday")]: file },
  };
  const fetcher = vi.fn(async (url: string, _options: RequestInit) =>
    isManifest(url) ? Response.json(index) : new Response(bytes),
  );
  vi.stubGlobal("fetch", fetcher);
  await new StaticAudioCatalog(undefined, "/dettati/audio/").read(
    "Monday",
    voice,
    signal(),
  );
  expect(fetcher.mock.calls[0][1]).toMatchObject({
    cache: "no-cache",
    credentials: "omit",
  });
  expect(fetcher.mock.calls[1][1]).toMatchObject({
    cache: "force-cache",
    credentials: "omit",
  });
});
