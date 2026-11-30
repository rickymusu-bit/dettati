/** Only structural punctuation is announced. Apostrophes and word hyphens stay spoken. */
const names: Record<string, Record<string, string>> = {
  en: {
    ".": "full stop",
    ",": "comma",
    ";": "semicolon",
    ":": "colon",
    "?": "question mark",
    "!": "exclamation mark",
    "—": "dash",
    "–": "dash",
    "…": "ellipsis",
    '"': "quotation marks",
    "“": "open quotation marks",
    "”": "close quotation marks",
    "‘": "open quotation marks",
    "’": "close quotation marks",
    "'": "quotation marks",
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
    "–": "tiret",
    "…": "points de suspension",
    "«": "ouvrez les guillemets",
    "»": "fermez les guillemets",
    '"': "guillemets",
    "“": "ouvrez les guillemets",
    "”": "fermez les guillemets",
    "‘": "ouvrez les guillemets",
    "’": "fermez les guillemets",
    "'": "guillemets",
    "(": "ouvrez la parenthèse",
    ")": "fermez la parenthèse",
  },
  de: {
    ".": "Punkt",
    ",": "Komma",
    ";": "Semikolon",
    ":": "Doppelpunkt",
    "?": "Fragezeichen",
    "!": "Ausrufezeichen",
    "—": "Gedankenstrich",
    "–": "Gedankenstrich",
    "…": "Auslassungspunkte",
    "»": "Anführungszeichen",
    "«": "Anführungszeichen",
    "„": "Anführungszeichen",
    "“": "Anführungszeichen",
    "”": "Anführungszeichen",
    "‘": "Anführungszeichen",
    "’": "Anführungszeichen",
    '"': "Anführungszeichen",
    "'": "Anführungszeichen",
    "(": "Klammer auf",
    ")": "Klammer zu",
  },
};
export interface DictationPart {
  kind: "speech" | "punctuation";
  text: string;
}
export function dictationParts(text: string, locale: string): DictationPart[] {
  const language = locale.split("-")[0];
  const dictionary = names[language] ?? {};
  const result: DictationPart[] = [];
  let start = 0;
  const flush = (end: number) => {
    const value = text.slice(start, end).trim();
    if (value) result.push({ kind: "speech", text: value });
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (!dictionary[c]) continue;
    // German poetic elisions (sah’, wollt’) remain part of the word.
    if (
      (c === "'" || c === "’") &&
      /\p{L}/u.test(text[i - 1] ?? "") &&
      (/\p{L}/u.test(text[i + 1] ?? "") || language === "de")
    )
      continue;
    if (
      c === "." &&
      ((/\d/u.test(text[i - 1] ?? "") && /\d/u.test(text[i + 1] ?? "")) ||
        /\b(?:Mr|Mrs|Ms|Dr|St|Esq|Mme|Mlle|M)$/iu.test(text.slice(0, i)))
    )
      continue;
    flush(i);
    let name = dictionary[c];
    if (c === "." && text.slice(i, i + 3) === "...") {
      name = dictionary["…"];
      i += 2;
    }
    result.push({ kind: "punctuation", text: name });
    start = i + 1;
  }
  flush(text.length);
  return result;
}
