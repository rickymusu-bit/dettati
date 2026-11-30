import { groupBoundaries } from "./prepared-text";
// @vitest-environment node
import { it, expect } from "vitest";
import {
  library,
  filterLibrary,
  facetValues,
  facetNames,
  wordCount,
  punctuated,
  type Facet,
} from "./library";
import art from "../content/art.json";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { difficulties } from "./difficulty";
import { wizardLanguages, wizardTopics } from "./word-wizard";
import { themes } from "./collections";
const normal = (s: string) => s.replace(/\s+/gu, " ").trim();
it("ships five independently sourced works per locale, including contemporary open texts", () => {
  expect(new Set(library.map((t) => t.id)).size).toBe(20);
  for (const locale of ["en-GB", "fr-FR", "es-ES", "de-DE"]) {
    const texts = library.filter((t) => t.language === locale);
    expect(texts).toHaveLength(5);
    expect(
      texts.some(
        (t) => t.epoch === "Contemporanea" && t.license === "CC BY-SA 4.0",
      ),
    ).toBe(true);
    expect(
      texts.filter((t) =>
        t.audience.some((a) => ["Primaria", "Medie"].includes(a)),
      ).length,
    ).toBeGreaterThanOrEqual(3);
  }
  for (const t of library) {
    expect(t.wordCount).toBe(wordCount(t.text));
    expect(t.wordCount).toBeGreaterThanOrEqual(10);
    expect(t.source).toMatch(/^https:\/\//);
    expect(t.source).toContain("oldid=");
    expect(t.sourceSha256).toMatch(/^[a-f0-9]{64}$/u);
    expect(t.rights.length).toBeGreaterThan(50);
    expect(t.edition).toBeTruthy();
    expect(t.licenseUrl).toContain("creativecommons.org");
    expect(art.some((a) => a.id === t.art)).toBe(true);
    for (const d of difficulties) {
      expect(groupBoundaries(t, t.groups[d.id]).at(-1)).toBe(t.units.length);
      expect(normal(t.groups[d.id].join(" "))).toBe(normal(t.text));
    }
    expect(normal(t.units.join(" "))).toBe(normal(t.text));
  }
});
it("implements AND between facets, OR within facets, accent-insensitive title/author search and clearing", () => {
  const locale = "en-GB";
  expect(filterLibrary(locale, "STÉVENSON", {}).map((t) => t.id)).toEqual([
    "en-happy-thought",
  ]);
  expect(
    filterLibrary(locale, "", { genre: ["Poesia", "Saggio"] }).length,
  ).toBe(2);
  expect(
    filterLibrary(locale, "", {
      genre: ["Poesia", "Saggio"],
      tags: ["Scienza"],
    }).map((t) => t.id),
  ).toEqual(["en-hedgehog-spines"]);
  expect(filterLibrary(locale, "missing", {})).toEqual([]);
  expect(filterLibrary(locale, "", {})).toHaveLength(5);
  for (const facet of Object.keys(facetNames) as Facet[]) {
    const t = library[0];
    for (const value of facetValues(t, facet))
      expect(filterLibrary(locale, "", { [facet]: [value] })).toContain(t);
  }
});
it("validates real local art provenance and hashes", () => {
  for (const a of art) {
    expect(a.source).toContain("commons.wikimedia.org/wiki/");
    expect(a.source).toContain("oldid=");
    expect(
      a.artist && a.year && a.collection && a.photographer && a.changes,
    ).toBeTruthy();
    expect(a.licenseUrl).toContain("publicdomain");
    const b = readFileSync(`public/${a.file}`);
    expect(createHash("sha256").update(b).digest("hex")).toBe(a.sha256);
  }
});
it("covers 25 themes and language-specific orthography, with seasons only in the calendar", () => {
  expect(themes.filter((t) => t.id !== "orthography")).toHaveLength(25);
  for (const lang of wizardLanguages) {
    const topics = wizardTopics(
      lang.id,
      themes.map((t) => t.id),
    );
    for (const t of themes)
      expect(
        topics.filter((x) => x.theme === t.id).length,
      ).toBeGreaterThanOrEqual(2);
    const calendar = topics.find((t) => t.id === "calendar.seasons")!;
    const weather = topics
      .filter((t) => t.theme === "weather")
      .flatMap((t) => t.words);
    expect(calendar.words.some((w) => weather.includes(w))).toBe(false);
    const orthography = topics.filter((t) => t.theme === "orthography");
    expect(orthography.length).toBeGreaterThanOrEqual(7);
    expect(
      orthography.some((t) => t.words.some((w) => /[.!?]$/u.test(w))),
    ).toBe(true);
  }
});
it("speaks punctuation in the material language without changing the written solution", () => {
  expect(punctuated("Bonjour, Paul !", "fr-FR")).toBe(
    "Bonjour virgule Paul point d’exclamation",
  );
  expect(punctuated("¿Qué?", "es-ES")).toContain("apertura de interrogación");
  expect(punctuated("Hallo!", "de-DE")).toContain("Ausrufezeichen");
  expect(punctuated("don't.", "en-GB")).toBe("don't full stop");
});

it("distributes the unmodified LGPL module separately, with its matching source map and license", () => {
  expect(readFileSync("public/vendor/soundtouch.js", "utf8")).toBe(
    readFileSync("node_modules/soundtouchjs/dist/soundtouch.js", "utf8"),
  );
  const map = JSON.parse(
    readFileSync("public/vendor/soundtouch.js.map", "utf8"),
  );
  expect(map.sourcesContent.length).toBeGreaterThan(5);
  expect(map.sourcesContent.every((s: string) => s.length > 0)).toBe(true);
  expect(
    readFileSync("public/vendor/soundtouch-LICENSE.txt", "utf8"),
  ).toContain("GNU LESSER GENERAL PUBLIC LICENSE");
});

it("counts written words without treating isolated punctuation as extra writing time", () => {
  expect(wordCount("« Hello, — my friend! »")).toBe(3);
  expect(wordCount("l’année mother-in-law 1872")).toBe(3);
  for (const t of library) {
    expect([1, 2, 3, 4, 5]).toContain(t.difficulty);
    expect(["A1", "A2", "B1", "B2", "C1", "C2"]).toContain(t.cefr);
    expect(
      t.audience.every((a) =>
        ["Primaria", "Medie", "Superiori", "Adulti"].includes(a),
      ),
    ).toBe(true);
    expect(t.genre && t.epoch && t.origin && t.location && t.form).toBeTruthy();
  }
});
