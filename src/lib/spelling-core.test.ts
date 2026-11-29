// @vitest-environment node
import { expect, it } from "vitest";
import nspell from "nspell";
import {
  inspectWords,
  replaceSpelling,
  tokens,
  wordsToCheck,
} from "./spelling-core";
it.each([
  ["dictionary-en-gb", "colour", "coluor"],
  ["dictionary-fr", "bibliothèque", "bibliothèquexx"],
  ["dictionary-es", "corazón", "corazónxx"],
  ["dictionary-de", "Schule", "Schulexx"],
])(
  "checks the real %s dictionary locally",
  { timeout: 30000 },
  async (name, correct, wrong) => {
    const dictionary = (await import(name)).default;
    const checker = nspell(dictionary);
    expect(inspectWords(checker, [correct])).toEqual([]);
    const issues = inspectWords(checker, [wrong]);
    expect(issues[0].word).toBe(wrong);
    expect(issues[0].suggestions.length).toBeLessThanOrEqual(3);
  },
);
it("checks only unknown lexical tokens and skips numbers and punctuation", () => {
  expect(
    wordsToCheck(["Monday red 12345! novelword novelword"], "en-GB"),
  ).toEqual(["novelword"]);
  expect(
    tokens("l’école isn't closed", "fr-FR").map((token) => token.word),
  ).toContain("l’école");
});
it("corrects complete repeated words without changing substrings, spelling case or other punctuation", () => {
  expect(
    replaceSpelling("teh, otherteh; teh! Teh", "en-GB", "teh", "the"),
  ).toBe("the, otherteh; the! Teh");
  expect(
    replaceSpelling("l’école et l'école", "fr-FR", "l'école", "école"),
  ).toBe("école et école");
});
