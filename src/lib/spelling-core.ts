import type NSpell from "nspell";
import { wordKey } from "../../shared/word-key";
import { predefinedWords } from "./predefined-material";

export interface SpellingIssue {
  word: string;
  suggestions: string[];
}
export function tokens(
  text: string,
  locale: string,
): { word: string; start: number; end: number }[] {
  if (typeof Intl.Segmenter === "function") {
    return [
      ...new Intl.Segmenter(locale, { granularity: "word" }).segment(text),
    ]
      .filter((part) => part.isWordLike && /\p{L}/u.test(part.segment))
      .map((part) => ({
        word: part.segment,
        start: part.index,
        end: part.index + part.segment.length,
      }));
  }
  return [...text.matchAll(/[\p{L}\p{M}]+(?:['’ʼ-][\p{L}\p{M}]+)*/gu)].map(
    (match) => ({
      word: match[0],
      start: match.index!,
      end: match.index! + match[0].length,
    }),
  );
}
export function wordsToCheck(segments: readonly string[], locale: string) {
  const known = predefinedWords(locale);
  return [
    ...new Set(
      segments.flatMap((text) =>
        tokens(text, locale).map((token) => wordKey(token.word)),
      ),
    ),
  ].filter((word) => !known.has(word));
}
export function inspectWords(
  checker: NSpell,
  words: readonly string[],
): SpellingIssue[] {
  return words
    .filter((word) => !checker.correct(word))
    .map((word) => ({
      word,
      suggestions:
        Array.from(word).length <= 32
          ? [...new Set(checker.suggest(word))].slice(0, 3)
          : [],
    }));
}
export function replaceSpelling(
  text: string,
  locale: string,
  word: string,
  replacement: string,
) {
  let result = text;
  for (const token of tokens(text, locale)
    .filter((item) => wordKey(item.word) === wordKey(word))
    .reverse())
    result =
      result.slice(0, token.start) + replacement + result.slice(token.end);
  return result;
}
