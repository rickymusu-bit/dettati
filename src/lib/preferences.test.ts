import { afterEach, describe, expect, it, vi } from "vitest";
import {
  defaults,
  loadPreferences,
  preferencesKey,
  savePreferences,
} from "./preferences";

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});
describe("preferences", () => {
  it("round-trips only settings", () => {
    savePreferences({
      ...defaults,
      lang: "en-GB",
      voiceId: "local-uk",
      rate: 1.2,
    });
    expect(loadPreferences()).toMatchObject({
      lang: "en-GB",
      voiceId: "local-uk",
      rate: 1.2,
    });
    expect(
      Object.keys(JSON.parse(localStorage.getItem(preferencesKey)!)),
    ).toEqual(Object.keys(defaults));
  });
  it("recovers from corrupt and out-of-range preferences", () => {
    localStorage.setItem(preferencesKey, "{broken");
    expect(loadPreferences()).toEqual(defaults);
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({
        rate: 100,
        repetitions: 2.5,
        writePause: -2,
        random: "true",
      }),
    );
    expect(loadPreferences()).toEqual(defaults);
  });
  it("works when localStorage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadPreferences()).toEqual(defaults);
    expect(() => savePreferences(defaults)).not.toThrow();
  });
  it("validates collection settings and word limits while migrating older preferences", () => {
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({
        lang: "it-IT",
        collectionId: "unknown",
        collectionLanguage: "xx",
        vocabularyLevel: "impossible",
        wordCount: -1,
      }),
    );
    expect(loadPreferences()).toMatchObject({
      lang: "it-IT",
      collectionId: "weather",
      collectionLanguage: "it",
      vocabularyLevel: "easy",
      wordCount: 0,
    });
    savePreferences({
      ...defaults,
      collectionId: "home",
      collectionLanguage: "fr",
      vocabularyLevel: "hard",
      wordCount: 7,
    });
    expect(loadPreferences()).toMatchObject({
      collectionId: "home",
      collectionLanguage: "fr",
      vocabularyLevel: "hard",
      wordCount: 7,
    });
  });
  it("migrates old custom preferences without restoring custom input", () => {
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ collectionId: "custom", lang: "en-US", voiceId: "us" }),
    );
    expect(loadPreferences().contentLanguage).toBe("en");
    savePreferences({ ...defaults, contentLanguage: "fr", lang: "it-IT" });
    expect(loadPreferences().contentLanguage).toBe("fr");
  });
});

it.each([false, true])(
  "discards the obsolete reading-order preference (%s)",
  (random) => {
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ ...defaults, random }),
    );
    const loaded = loadPreferences();
    expect(loaded).not.toHaveProperty("random");
    savePreferences(loaded);
    expect(
      JSON.parse(localStorage.getItem(preferencesKey)!),
    ).not.toHaveProperty("random");
  },
);

it("migrates old precise settings as overrides while adding the beginner preset and text defaults", () => {
  localStorage.setItem(
    preferencesKey,
    JSON.stringify({
      rate: 1.2,
      repetitions: 1,
      repeatPause: 9,
      writePause: 17,
      wordCount: 7,
      lang: "de-DE",
      voiceId: "old",
    }),
  );
  expect(loadPreferences()).toMatchObject({
    difficulty: "beginner",
    grouping: "beginner",
    rate: 1.2,
    repetitions: 1,
    repeatPause: 9,
    writePause: 17,
    wordCount: 7,
    lang: "de-DE",
    voiceId: "old",
    initialReading: true,
    finalReading: true,
    fullReadingRate: 1,
  });
});
