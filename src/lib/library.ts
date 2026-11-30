import data from "../content/library.json";
import type { Difficulty } from "./difficulty";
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
const punctuation: Record<string, Record<string, string>> = {
  en: {
    ".": "full stop",
    ",": "comma",
    ";": "semicolon",
    ":": "colon",
    "?": "question mark",
    "!": "exclamation mark",
    "—": "dash",
    '"': "quotation marks",
    "(": "open bracket",
    ")": "close bracket",
  },
  fr: {
    ".": "point",
    ",": "virgule",
    ";": "point-virgule",
    ":": "deux-points",
    "?": "point d’interrogation",
    "!": "point d’exclamation",
    "—": "tiret",
    "«": "ouvrez les guillemets",
    "»": "fermez les guillemets",
    '"': "guillemets",
    "(": "ouvrez la parenthèse",
    ")": "fermez la parenthèse",
  },
  es: {
    ".": "punto",
    ",": "coma",
    ";": "punto y coma",
    ":": "dos puntos",
    "?": "cierre de interrogación",
    "¿": "apertura de interrogación",
    "!": "cierre de exclamación",
    "¡": "apertura de exclamación",
    "—": "raya",
    '"': "comillas",
    "(": "abrir paréntesis",
    ")": "cerrar paréntesis",
  },
  de: {
    ".": "Punkt",
    ",": "Komma",
    ";": "Semikolon",
    ":": "Doppelpunkt",
    "?": "Fragezeichen",
    "!": "Ausrufezeichen",
    "—": "Gedankenstrich",
    "»": "Anführungszeichen",
    "«": "Anführungszeichen",
    "„": "Anführungszeichen",
    "“": "Anführungszeichen",
    '"': "Anführungszeichen",
    "(": "Klammer auf",
    ")": "Klammer zu",
  },
};
export function punctuated(text: string, locale: string) {
  const names = punctuation[locale.split("-")[0]];
  return text
    .replace(/[.,;:?!¿¡—"«»„“()]/gu, (c) => ` ${names[c] ?? c} `)
    .replace(/\s+/gu, " ")
    .trim();
}
export function catalogTextSegments(locale: string): string[] {
  return library
    .filter((t) => t.language === locale)
    .flatMap((t) => [
      t.text,
      ...Object.values(t.groups)
        .flat()
        .flatMap((g) => [g, punctuated(g, locale)]),
    ]);
}
