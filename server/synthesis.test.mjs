// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { buildSsml, createSynthesizer, validateRequest } from "./synthesis.mjs";

const input = {
  voice: "en-GB-SoniaNeural",
  rate: 0.75,
  segments: ["Monday", "Tuesday"],
};
describe("Azure synthesis boundary", () => {
  it("escapes material as XML and uses the selected locale and relative speed", () => {
    const ssml = buildSsml(
      validateRequest({ ...input, segments: ['<voice> & "oggi"'] }),
    );
    expect(ssml).toContain('xml:lang="en-GB"');
    expect(ssml).toContain('rate="-25%"');
    expect(ssml).toContain("&lt;voice&gt; &amp; &quot;oggi&quot;");
    expect(ssml).toContain('<bookmark mark="s0"/>');
    expect(ssml).toContain('<bookmark mark="e0"/>');
  });
  it.each([
    { ...input, voice: "arbitrary" },
    { ...input, rate: 2 },
    { ...input, segments: [] },
    { ...input, segments: [" "] },
    { ...input, segments: ["x".repeat(2001)] },
    { ...input, segments: Array(101).fill("word") },
    { ...input, segments: Array(4).fill("x".repeat(1600)) },
  ])("rejects requests outside the public API limits", (invalid) => {
    expect(() => validateRequest(invalid)).toThrow();
  });
  it("collects bookmark times without playing through server speakers and closes the SDK", async () => {
    let instance;
    class Synthesizer {
      close = vi.fn();
      constructor(config, output) {
        instance = this;
        expect(output).toBe(null);
        expect(config.speechSynthesisOutputFormat).toBe(24);
      }
      speakSsmlAsync(_ssml, done) {
        for (const [text, audioOffset] of [
          ["s0", 0],
          ["e0", 10_000_000],
          ["s1", 11_000_000],
          ["e1", 21_000_000],
        ])
          this.bookmarkReached(null, { text, audioOffset });
        done({ reason: 1, audioData: Uint8Array.of(1, 2, 3).buffer });
      }
    }
    const speechSdk = {
      SpeechConfig: { fromSubscription: vi.fn(() => ({})) },
      SpeechSynthesisOutputFormat: { Riff24Khz16BitMonoPcm: 24 },
      SpeechSynthesizer: Synthesizer,
      ResultReason: { SynthesizingAudioCompleted: 1 },
    };
    const synthesize = createSynthesizer({
      key: "test",
      region: "westeurope",
      speechSdk,
    });
    expect(
      await synthesize(validateRequest(input), new AbortController().signal),
    ).toEqual({
      audio: "AQID",
      boundaries: [
        { start: 0, end: 1 },
        { start: 1.1, end: 2.1 },
      ],
    });
    expect(instance.close).toHaveBeenCalledOnce();
  });
  it("aborts an in-flight SDK request and rejects missing bookmarks", async () => {
    let instance;
    class Synthesizer {
      close = vi.fn();
      constructor() {
        instance = this;
      }
      speakSsmlAsync(_ssml, done) {
        this.done = done;
      }
    }
    const speechSdk = {
      SpeechConfig: { fromSubscription: () => ({}) },
      SpeechSynthesisOutputFormat: {},
      SpeechSynthesizer: Synthesizer,
      ResultReason: { SynthesizingAudioCompleted: 1 },
    };
    const synthesize = createSynthesizer({
      key: "test",
      region: "westeurope",
      speechSdk,
    });
    const controller = new AbortController();
    const job = synthesize(validateRequest(input), controller.signal);
    controller.abort();
    await expect(job).rejects.toMatchObject({ name: "AbortError" });
    expect(instance.close).toHaveBeenCalledOnce();
    const second = synthesize(
      validateRequest(input),
      new AbortController().signal,
    );
    instance.done({ reason: 1, audioData: new ArrayBuffer(3) });
    await expect(second).rejects.toThrow("Impossibile preparare");
  });
});
