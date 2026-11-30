import { Blob as NodeBlob } from "node:buffer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RecordedSpeechEngine } from "./recorded-speech";
import { StaticAudioCatalog } from "./static-audio";
import { previewText, recordingKey } from "./predefined-material";
import { encodeWav } from "./prepared-audio";
import { stubMedia } from "../test-support";
const voice = new RecordedSpeechEngine().voices()[0];
beforeEach(() => {
  stubMedia();
  vi.stubGlobal("Blob", NodeBlob);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
async function setup() {
  const elements: HTMLAudioElement[] = [];
  vi.stubGlobal(
    "Audio",
    vi.fn(function () {
      const element = document.createElement("audio");
      elements.push(element);
      return element;
    }),
  );
  const bytes = await encodeWav(
    [new Int16Array(8000).fill(1000)],
    8000,
  ).arrayBuffer();
  const fetcher = vi.fn(async (_url: string) => new Response(bytes));
  vi.stubGlobal("fetch", fetcher);
  const engine = new RecordedSpeechEngine(
    new StaticAudioCatalog(
      {
        version: 1,
        clips: {
          [recordingKey(voice.id, previewText.en)]: `${"a".repeat(64)}.wav`,
        },
      },
      "/dettati/audio/",
    ),
  );
  return { engine, fetcher, elements };
}
it("preloads a static preview and plays synchronously on the next gesture without another fetch", async () => {
  const { engine, fetcher, elements } = await setup();
  await engine.preloadPreview(voice, new AbortController().signal);
  const onEnd = vi.fn();
  const onError = vi.fn();
  engine.speak({ text: previewText.en, voice, rate: 0.75, onEnd, onError });
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledOnce();
  expect(elements[0].playbackRate).toBe(1);
  expect(elements[0].preservesPitch).toBe(true);
  elements[0].dispatchEvent(new Event("ended"));
  expect(onEnd).toHaveBeenCalledOnce();
  expect(onError).not.toHaveBeenCalled();
  expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
});
it("does not bypass voice validation through a warm cache", async () => {
  const { engine } = await setup();
  await engine.preloadPreview(voice, new AbortController().signal);
  const onError = vi.fn();
  engine.speak({
    text: previewText.en,
    voice: { ...voice, lang: "en-US" },
    rate: 1,
    onEnd: vi.fn(),
    onError,
  });
  await vi.waitFor(() => expect(onError).toHaveBeenCalled());
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
});
it("cancels pending preview loads and never plays a late response", async () => {
  const { engine, fetcher } = await setup();
  let respond!: (response: Response) => void;
  fetcher.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        respond = resolve;
      }),
  );
  const onError = vi.fn();
  engine.speak({
    text: previewText.en,
    voice,
    rate: 1,
    onEnd: vi.fn(),
    onError,
  });
  engine.cancel();
  respond(new Response("canceled"));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
});

it("plays the selected pronunciation variant at 1x and does not reuse the natural preview", async () => {
  const { fetcher } = await setup();
  const engine = new RecordedSpeechEngine(new StaticAudioCatalog({ version: 1, clips: {
    [recordingKey(voice.id, previewText.en)]: `${"a".repeat(64)}.wav`,
    [recordingKey(voice.id, previewText.en, "slow")]: `${"b".repeat(64)}.wav`,
  } }));
  await engine.preloadPreview(voice, new AbortController().signal);
  await engine.preloadPreview(voice, new AbortController().signal, "slow");
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    expect.stringContaining("a".repeat(64)), expect.stringContaining("b".repeat(64)),
  ]);
  engine.speak({ text: previewText.en, voice, rate: 0.75, pronunciation: "slow", onEnd: vi.fn(), onError: vi.fn() });
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledTimes(2);
});
