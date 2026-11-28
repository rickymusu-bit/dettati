import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalSpeechEngine } from "./local-speech";
class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage?: (event: { data: unknown }) => void;
  onerror?: () => void;
  messages: { id: number; text: string; lang: string; rate: number }[] = [];
  terminate = vi.fn();
  constructor(public url: string) {
    FakeWorker.instances.push(this);
  }
  postMessage(value: FakeWorker["messages"][number]) {
    this.messages.push(value);
  }
  respond() {
    this.onmessage?.({
      data: {
        id: this.messages.at(-1)!.id,
        samples: new Int16Array([120, -200]).buffer,
        sampleRate: 22050,
      },
    });
  }
}
beforeEach(() => {
  FakeWorker.instances = [];
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubEnv("BASE_URL", "/dettati/");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("local speech worker client", () => {
  it("uses same-origin assets and returns transferable samples for the exact regional voice", async () => {
    const engine = new LocalSpeechEngine();
    const voice = engine.voices().find((item) => item.lang === "es-ES")!;
    const pending = engine.render(
      "mañana",
      voice,
      0.75,
      new AbortController().signal,
    );
    const worker = FakeWorker.instances[0];
    expect(worker.url).toBe("/dettati/speech-worker.js");
    expect(worker.messages[0]).toMatchObject({
      text: "mañana",
      lang: "es-ES",
      rate: 0.75,
    });
    worker.respond();
    const result = await pending;
    expect([...result.samples]).toEqual([120, -200]);
    expect(result.sampleRate).toBe(22050);
    await engine.render("mañana", voice, 0.75, new AbortController().signal);
    expect(worker.messages).toHaveLength(1);
    expect(engine.voices().map((item) => item.lang)).toEqual([
      "en-GB",
      "fr-FR",
      "es-ES",
      "de-DE",
    ]);
  });
  it("terminates an aborted job and recreates a working worker on retry", async () => {
    const engine = new LocalSpeechEngine();
    const voice = engine.voices()[0];
    const controller = new AbortController();
    const pending = engine.render("one", voice, 1, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(FakeWorker.instances[0].terminate).toHaveBeenCalled();
    const retry = engine.render("two", voice, 1, new AbortController().signal);
    FakeWorker.instances[1].respond();
    await expect(retry).resolves.toHaveProperty("sampleRate", 22050);
  });
  it("allows recovery from a worker load error and rejects unknown voices", async () => {
    const engine = new LocalSpeechEngine();
    const voice = engine.voices()[0];
    const pending = engine.render(
      "one",
      voice,
      1,
      new AbortController().signal,
    );
    FakeWorker.instances[0].onerror!();
    await expect(pending).rejects.toThrow("caricare");
    const retry = engine.render("one", voice, 1, new AbortController().signal);
    FakeWorker.instances[1].respond();
    await retry;
    await expect(
      engine.render(
        "one",
        { ...voice, lang: "en-US" },
        1,
        new AbortController().signal,
      ),
    ).rejects.toThrow("Voce");
  });
});
