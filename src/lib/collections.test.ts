import { describe, expect, it, vi } from "vitest";
import {
  collectionLevels,
  collectionLanguages,
  collectionWords,
  effectiveWordCount,
  selectDictationWords,
  themes,
} from "./collections";

describe("thematic collections", () => {
  for (const language of collectionLanguages) {
    it.each(
      themes.filter((t) =>
        ["calendar", "weather", "home", "colors"].includes(t.id),
      ),
    )(
      `${language}: $id grows from common words to a larger vocabulary`,
      (theme) => {
        const easy = collectionWords(language, theme.id, "easy");
        const medium = collectionWords(language, theme.id, "medium");
        const hard = collectionWords(language, theme.id, "hard");
        expect(easy).toHaveLength(10);
        const middleCount = theme.id === "calendar" ? 22 : 20;
        expect(medium).toHaveLength(middleCount);
        expect(hard).toHaveLength(30);
        expect(medium.slice(0, 10)).toEqual(easy);
        expect(hard.slice(0, middleCount)).toEqual(medium);
        expect(new Set(hard).size).toBe(30);
        expect(
          hard.every((word) => word.trim() === word && word.length > 0),
        ).toBe(true);
      },
    );
  }
  it("returns independent editable copies and preserves spelling and accents", () => {
    const words = collectionWords("it", "weather", "hard");
    expect(words).toContain("siccità");
    words.pop();
    expect(collectionWords("it", "weather", "hard")).toHaveLength(30);
    expect(collectionWords("de", "home", "hard")).toContain("Schlüssel");
  });
  it("keeps complete calendar groups together and labels their actual sizes", () => {
    expect(collectionWords("it", "calendar", "easy")).toEqual([
      "lunedì",
      "martedì",
      "mercoledì",
      "giovedì",
      "venerdì",
      "sabato",
      "domenica",
      "ieri",
      "oggi",
      "domani",
    ]);
    expect(collectionWords("it", "calendar", "medium").slice(10)).toEqual([
      "gennaio",
      "febbraio",
      "marzo",
      "aprile",
      "maggio",
      "giugno",
      "luglio",
      "agosto",
      "settembre",
      "ottobre",
      "novembre",
      "dicembre",
    ]);
    expect(collectionWords("it", "calendar", "hard").slice(22)).toEqual([
      "mattina",
      "mezzogiorno",
      "pomeriggio",
      "sera",
      "notte",
      "alba",
      "tramonto",
      "mezzanotte",
    ]);
    expect(collectionLevels("calendar").map((level) => level.count)).toEqual([
      10, 22, 30,
    ]);
    expect(collectionWords("fr", "calendar", "easy")).toContain("aujourd'hui");
    expect(collectionWords("en", "calendar", "medium")).toContain("December");
  });
});
describe("session word count", () => {
  it("selects the requested count without changing the source pool", () => {
    const words = ["uno", "due", "tre", "quattro"];
    const chosen = selectDictationWords(words, 2);
    expect(chosen).toHaveLength(2);
    expect(chosen.every((word) => words.includes(word))).toBe(true);
    expect(words).toEqual(["uno", "due", "tre", "quattro"]);
  });
  it("samples after shuffling the full pool, once, preserving intentional duplicates", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      expect(selectDictationWords(["uno", "due", "tre", "quattro"], 2)).toEqual(
        ["due", "tre"],
      );
      expect(random).toHaveBeenCalledTimes(3);
      expect(selectDictationWords(["città", "città"], 0)).toEqual([
        "città",
        "città",
      ]);
    } finally {
      random.mockRestore();
    }
  });
  it("uses all words for zero and caps requests after removals", () => {
    expect(effectiveWordCount(30, 0)).toBe(30);
    expect(effectiveWordCount(3, 10)).toBe(3);
    expect(effectiveWordCount(0, 5)).toBe(0);
    expect(selectDictationWords([], 5)).toEqual([]);
  });
});
