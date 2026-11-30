import type { WordTopic } from "./word-wizard";
/** Homophones are dictated in unambiguous grammatical/semantic contexts. */
const data: Record<string, [string, string, string[]][]> = {
  en: [
    [
      "silent",
      "Lettere mute",
      [
        "The knight wears armour.",
        "knee",
        "thumb",
        "island",
        "autumn",
        "listen",
      ],
    ],
    [
      "homophones",
      "Omofoni in contesto",
      [
        "I can see the sea.",
        "Their dog is over there.",
        "Write with your right hand.",
      ],
    ],
    [
      "doubles",
      "Consonanti doppie",
      ["rabbit", "summer", "letter", "accommodation", "necessary"],
    ],
    [
      "verbs",
      "Verbi irregolari",
      ["went", "bought", "thought", "written", "swam"],
    ],
    [
      "plurals",
      "Plurali irregolari",
      ["children", "mice", "teeth", "feet", "women"],
    ],
    [
      "ough",
      "Terminazioni -ough",
      ["though", "We walked through the gate.", "thought", "rough", "cough"],
    ],
    [
      "british",
      "Grafia britannica",
      ["colour", "centre", "travelling", "neighbour", "theatre"],
    ],
  ],
  fr: [
    ["accents", "Accenti", ["école", "élève", "forêt", "hôpital", "français"]],
    [
      "diaeresis",
      "Dieresi e cediglia",
      ["maïs", "Noël", "naïf", "garçon", "leçon"],
    ],
    ["silent", "Finali mute", ["petit", "grand", "temps", "doigt", "beaucoup"]],
    [
      "homophones",
      "Omofoni in contesto",
      [
        "Il est à la maison.",
        "Elle a un chat.",
        "Ils sont dans son jardin.",
        "Où vas-tu ?",
      ],
    ],
    ["nasals", "Vocali nasali", ["pain", "vent", "bon", "enfant", "matin"]],
    [
      "doubles",
      "Consonanti doppie",
      ["appeler", "ballon", "pomme", "belle", "adresse"],
    ],
    [
      "plurals",
      "Plurali irregolari",
      ["chevaux", "yeux", "journaux", "travaux", "bijoux"],
    ],
  ],
  es: [
    [
      "accents",
      "Accenti grafici",
      ["árbol", "canción", "lápiz", "música", "difícil"],
    ],
    ["bv", "B e v", ["beber", "vivir", "ventana", "biblioteca", "volver"]],
    ["gj", "G e j", ["gente", "girar", "jardín", "jirafa", "viaje"]],
    ["h", "H muta", ["hoy", "hacer", "hielo", "hablar", "almohada"]],
    ["rr", "R e rr", ["perro", "carro", "rosa", "alrededor", "sonrisa"]],
    ["czs", "C, z e s", ["cielo", "zapato", "sopa", "cereza", "azúcar"]],
    [
      "hiatus",
      "Dittonghi e iati",
      ["ciudad", "aire", "puerta", "país", "río", "poeta"],
    ],
    [
      "context",
      "Omofoni in contesto",
      [
        "Voy a ver el mar.",
        "Tiene que haber una solución.",
        "La vaca come hierba.",
      ],
    ],
  ],
  de: [
    [
      "nouns",
      "Maiuscole dei sostantivi",
      ["Das Kind liest ein Buch.", "Die Sonne scheint."],
    ],
    ["umlaut", "Umlaut", ["Mädchen", "Häuser", "schön", "Brüder", "Äpfel"]],
    ["s", "S, ss e ß", ["Straße", "Fuß", "Wasser", "heißen", "lesen"]],
    ["ieei", "Ie ed ei", ["Liebe", "Brief", "spielen", "Reise", "klein"]],
    ["chsch", "Ch e sch", ["Buch", "Milch", "Schule", "Fisch", "sprechen"]],
    [
      "compounds",
      "Parole composte",
      ["Haustür", "Schulhof", "Sonnenblume", "Zahnbürste", "Bahnhof"],
    ],
    [
      "doubles",
      "Consonanti doppie",
      ["Sonne", "Mutter", "kommen", "offen", "Schiff"],
    ],
  ],
};
export function orthographyTopics(lang: string): WordTopic[] {
  return (data[lang] ?? []).map(([id, name, words]) => ({
    id: `orthography.${id}`,
    theme: "orthography",
    name,
    words,
  }));
}
export function transcriptionHint(themeIds: readonly string[]) {
  return themeIds.includes("numbers")
    ? "Scrivi i numeri in lettere, compresi i decimali."
    : "";
}
