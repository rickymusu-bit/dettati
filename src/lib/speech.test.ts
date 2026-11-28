import { afterEach, describe, expect, it, vi } from "vitest";
import { BrowserSpeechEngine } from "./speech";

afterEach(() => vi.unstubAllGlobals());
describe("BrowserSpeechEngine", () => {
  function setup() {
    const nativeVoices = [
      { voiceURI: "cloud", name: "Cloud", lang: "en_US", localService: false },
      { voiceURI: "local", name: "Local", lang: "en-GB", localService: true },
    ];
    class Utterance {
      constructor(public text: string) {}
    }
    const synthesis = {
      getVoices: vi.fn(() => nativeVoices),
      speak: vi.fn(),
      cancel: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal("speechSynthesis", synthesis);
    vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
    return { synthesis, engine: new BrowserSpeechEngine() };
  }
  it("prefers local voices, canonicalizes locales and subscribes to late voices", () => {
    const { engine, synthesis } = setup();
    expect(engine.voices().map((item) => [item.name, item.lang])).toEqual([
      ["Local", "en-GB"],
      ["Cloud", "en-US"],
    ]);
    const listener = vi.fn();
    const unsubscribe = engine.subscribeVoices(listener);
    expect(synthesis.addEventListener).toHaveBeenCalledWith(
      "voiceschanged",
      listener,
    );
    unsubscribe();
    expect(synthesis.removeEventListener).toHaveBeenCalledWith(
      "voiceschanged",
      listener,
    );
  });
  it("passes voice, variant and rate and detaches callbacks on cancellation", () => {
    const { engine, synthesis } = setup();
    const onEnd = vi.fn();
    const onError = vi.fn();
    engine.speak({
      text: "thought",
      voice: engine.voices()[0],
      rate: 0.75,
      onEnd,
      onError,
    });
    const utterance = synthesis.speak.mock
      .calls[0][0] as SpeechSynthesisUtterance;
    expect(utterance).toMatchObject({
      text: "thought",
      lang: "en-GB",
      rate: 0.75,
    });
    expect(utterance.voice?.name).toBe("Local");
    engine.cancel();
    expect(utterance.onend).toBeNull();
    expect(utterance.onerror).toBeNull();
    expect(onEnd).not.toHaveBeenCalled();
  });
  it("fails explicitly if a voice disappears", () => {
    const { engine, synthesis } = setup();
    const voice = engine.voices()[0];
    synthesis.getVoices.mockReturnValue([]);
    const onError = vi.fn();
    engine.speak({ text: "sole", voice, rate: 1, onEnd: vi.fn(), onError });
    expect(onError).toHaveBeenCalledWith(
      expect.stringContaining("non è più disponibile"),
    );
    expect(synthesis.speak).not.toHaveBeenCalled();
  });
});
