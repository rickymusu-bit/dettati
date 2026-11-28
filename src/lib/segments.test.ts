import { describe, expect, it, vi } from "vitest";
import {
  fallbackSentences,
  parseWords,
  segmentText,
  shuffle,
} from "./segments";

describe("word lists", () => {
  it("preserves case, accents, duplicates and phrases, ignoring empty entries", () => {
    expect(parseWords(" città,Perché,\n\r\n città , New York,École,")).toEqual([
      "città",
      "Perché",
      "città",
      "New York",
      "École",
    ]);
  });
  it("handles blank lists", () => expect(parseWords(" ,\r\n , ")).toEqual([]));
});
describe("text segmentation", () => {
  it.each(["it-IT", "en-GB", "fr-FR", "de-DE", "ja-JP"])(
    "preserves content and punctuation for %s",
    (lang) => {
      const text =
        "Il dott. Rossi scrive: «Ciao!» La città è bella. Perché? こんにちは。世界！";
      expect(segmentText(text, lang).join("").replace(/\s/gu, "")).toBe(
        text.replace(/\s/gu, ""),
      );
    },
  );
  it("merges common titles and initials", () => {
    expect(segmentText("Dr. Rossi is here. Hello!", "en-GB")[0]).toBe(
      "Dr. Rossi is here.",
    );
    expect(
      fallbackSentences("Il dott. Rossi è qui. A. B. Verdi arriva!"),
    ).toEqual(["Il dott. Rossi è qui.", "A. B. Verdi arriva!"]);
  });
  it("has a fallback without Intl.Segmenter, including decimal numbers", () => {
    const native = Intl.Segmenter;
    vi.stubGlobal("Intl", { ...Intl, Segmenter: undefined });
    expect(segmentText("Costo: 3.14 euro. Fine!", "it-IT")).toEqual([
      "Costo: 3.14 euro.",
      "Fine!",
    ]);
    vi.unstubAllGlobals();
    expect(Intl.Segmenter).toBe(native);
  });
  it("shortens long sentences without dropping content", () => {
    const text = "Una parola con accento città, ".repeat(30) + "fine.";
    const segments = segmentText(text, "it");
    expect(segments.length).toBeGreaterThan(1);
    expect(segments.every((segment) => segment.length <= 180)).toBe(true);
    expect(segments.join(" ")).toBe(text);
  });
  it("supports empty text and invalid locales", () => {
    expect(segmentText(" \n ", "it")).toEqual([]);
    expect(segmentText("Ciao. Come stai?", "invalid_locale")).toEqual([
      "Ciao.",
      "Come stai?",
    ]);
  });
  it("does not create a separate spoken turn for punctuation", () => {
    expect(
      segmentText("Ciao! ... Fine.", "it").every((segment) =>
        /[\p{L}\p{N}]/u.test(segment),
      ),
    ).toBe(true);
  });
});
describe("shuffle", () => {
  it("uses Fisher–Yates on a copy, preserving every duplicate", () => {
    const original = ["a", "b", "a", "c"];
    const random = vi.fn(() => 0);
    const result = shuffle(original, random);
    expect(result).toEqual(["b", "a", "c", "a"]);
    expect(original).toEqual(["a", "b", "a", "c"]);
    expect([...result].sort()).toEqual([...original].sort());
    expect(random).toHaveBeenCalledTimes(3);
    expect(shuffle([])).toEqual([]);
  });
});
