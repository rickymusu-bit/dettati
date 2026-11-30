import { dictationParts } from "./punctuation";
import data from "../content/library.json";
import type { Difficulty } from "./difficulty";
import rhythmGroups from "../content/rhythm-groups.json";
import type { RhythmGrouping } from "./rhythm";
export const library = data;
export type LibraryText = (typeof library)[number];
export const linguisticLevels = [
  "Molto facile",
  "Facile",
  "Media",
  "Difficile",
  "Molto difficile",
];
export const wordCount = (text: string) =>
  text
    .trim()
    .split(/\s+/u)
    .filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
export const lengthLabels = [
  "Molto breve",
  "Breve",
  "Medio",
  "Lungo",
  "Molto lungo",
];
export function lengthOf(text: LibraryText) {
  return lengthLabels[
    text.wordCount <= 30
      ? 0
      : text.wordCount <= 60
        ? 1
        : text.wordCount <= 120
          ? 2
          : text.wordCount <= 200
            ? 3
            : 4
  ];
}
export function textGroups(
  text: LibraryText,
  difficulty: Difficulty,
): string[] {
  return text.groups[difficulty];
}
export function rhythmicGroups(text: LibraryText, grouping: RhythmGrouping): string[] {
  const variants = rhythmGroups as Record<string, Record<RhythmGrouping, string[]>>;
  const groups = variants[text.id]?.[grouping];
  if (!groups) throw new Error("Sequenze del testo non disponibili.");
  groupBoundaries(text, groups);
  return groups;
}
export function groupBoundaries(text: LibraryText, groups: readonly string[]) {
  const boundaries = [0];
  let unit = 0;
  for (const group of groups) {
    let consumed = "";
    while (unit < text.units.length && consumed.length < group.length)
      consumed += (consumed ? " " : "") + text.units[unit++];
    if (consumed !== group)
      throw new Error("Gruppi non allineati al testo originale.");
    boundaries.push(unit);
  }
  if (unit !== text.units.length) throw new Error("Testo incompleto.");
  return boundaries;
}
export const facetNames = {
  audience: "Destinatari",
  difficulty: "Difficoltà linguistica",
  cefr: "QCER indicativo",
  length: "Lunghezza",
  genre: "Genere",
  tags: "Argomento",
  epoch: "Epoca",
  origin: "Provenienza",
  goals: "Obiettivo didattico",
  form: "Forma",
};
export type Facet = keyof typeof facetNames;
export type LibraryFilters = Partial<Record<Facet, string[]>>;
export function facetValues(text: LibraryText, facet: Facet): string[] {
  if (facet === "length") return [lengthOf(text)];
  if (facet === "difficulty") return [linguisticLevels[text.difficulty - 1]];
  const v = text[facet];
  return Array.isArray(v) ? v : [String(v)];
}
export function filterLibrary(
  language: string,
  query: string,
  filters: LibraryFilters,
) {
  const needle = query
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase();
  return library.filter(
    (t) =>
      t.language === language &&
      `${t.title} ${t.work} ${t.author}`
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLocaleLowerCase()
        .includes(needle) &&
      (Object.entries(filters) as [Facet, string[]][]).every(
        ([facet, values]) =>
          !values.length ||
          values.some((v) => facetValues(t, facet).includes(v)),
      ),
  );
}
export function catalogTextSegments(locale: string, includeRhythm = false): string[] {
  return library
    .filter((t) => t.language === locale)
    .flatMap((t) => [
      t.text,
      ...t.groups.beginner.flatMap((g) =>
        dictationParts(g, locale).map((p) => p.text),
      ),
      ...(includeRhythm ? (["short", "medium", "long"] as const).flatMap((grouping) =>
        rhythmicGroups(t, grouping).flatMap((g) => dictationParts(g, locale).map((p) => p.text))) : []),
    ]);
}
