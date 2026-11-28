import { describe, expect, it } from "vitest";
import { languageOf, selectContentVoice } from "./voice-selection";
import type { Voice } from "./speech";

const itLocal: Voice = {
  id: "it",
  name: "Italiano",
  lang: "it-IT",
  local: true,
};
const gb: Voice = { id: "gb", name: "British", lang: "en-GB", local: true };
const us: Voice = { id: "us", name: "American", lang: "en-US", local: false };

describe("content-driven voice selection", () => {
  it("enforces British English even when an American voice is local or saved", () => {
    expect(selectContentVoice([us, gb], "en", "en-US", "us", "en-GB")).toEqual({
      lang: "en-GB",
      voiceId: "gb",
    });
    expect(selectContentVoice([us], "en", "en-US", "us", "en-GB")).toEqual({
      lang: "en-GB",
      voiceId: "",
    });
    expect(selectContentVoice([], "en", "en-GB", "", "en-GB")).toEqual({
      lang: "en-GB",
      voiceId: "",
    });
    expect(selectContentVoice([us, gb], "en", "en-GB", "", "en-GB")).toEqual({
      lang: "en-GB",
      voiceId: "gb",
    });
  });
  it("switches language with the words and prefers available local voices", () => {
    expect(selectContentVoice([us, gb, itLocal], "en", "it-IT", "it")).toEqual({
      lang: "en-GB",
      voiceId: "gb",
    });
    expect(selectContentVoice([us, itLocal], "it", "en-US", "us")).toEqual({
      lang: "it-IT",
      voiceId: "it",
    });
  });
  it("never falls back to another language, including before voices load", () => {
    expect(selectContentVoice([gb], "it", "en-GB", "gb")).toEqual({
      lang: "it",
      voiceId: "",
    });
    expect(selectContentVoice([], "fr", "it-IT", "it")).toEqual({
      lang: "fr",
      voiceId: "",
    });
    expect(selectContentVoice([itLocal, gb], "it", "it", "")).toEqual({
      lang: "it-IT",
      voiceId: "it",
    });
  });
  it("preserves a selected regional variant and communicates its disappearance", () => {
    expect(selectContentVoice([gb, us], "en", "en-US", "us")).toEqual({
      lang: "en-US",
      voiceId: "us",
    });
    expect(selectContentVoice([gb], "en", "en-US", "us")).toEqual({
      lang: "en-US",
      voiceId: "us",
    });
    expect(selectContentVoice([gb], "en", "en-AU", "")).toEqual({
      lang: "en-AU",
      voiceId: "",
    });
  });
  it("replaces a missing voice only within the same variant", () => {
    expect(
      selectContentVoice([gb, us], "en", "en-GB", "missing", "en-GB"),
    ).toEqual({ lang: "en-GB", voiceId: "gb" });
    expect(selectContentVoice([gb, us], "en", "en-GB", "missing")).toEqual({
      lang: "en-GB",
      voiceId: "gb",
    });
    expect(selectContentVoice([us], "en", "en-GB", "gb")).toEqual({
      lang: "en-GB",
      voiceId: "gb",
    });
    expect(selectContentVoice([us], "en", "en-GB", "gb", "en-GB")).toEqual({
      lang: "en-GB",
      voiceId: "gb",
    });
  });
  it("canonicalizes base languages from actual voice locales", () => {
    expect(languageOf("EN_us")).toBe("en");
    expect(languageOf("fr-FR")).toBe("fr");
  });
});
