// @vitest-environment node
import { expect, it } from "vitest";
import { analyzeGeneration } from "./generation-analysis";
const material = (count: number) => {
  const words = Array.from(
    { length: 100 },
    (_, i) => String(i).padStart(3, "0") + "x".repeat(47),
  );
  if (count < 5000) words[99] = words[99].slice(0, -1);
  if (count > 5000) words[99] += "x";
  return words;
};
it.each([4999, 5000, 5001])(
  "enforces the new-audio limit at %s Unicode characters",
  (count) => {
    const analysis = analyzeGeneration(material(count), "en-GB");
    expect(analysis.characters).toBe(count);
    expect(Boolean(analysis.error)).toBe(count > 5000);
    if (count <= 5000) expect(analysis.requests.length).toBeGreaterThan(1);
  },
);
it("checks all collections, cached PCM and duplicates rather than origin or selected collections", () => {
  const result = analyzeGeneration(
    ["Monday", "red", "bed", "sun", "newword", "newword", "cachedword"],
    "en-GB",
    (word) => word === "cachedword",
  );
  expect(result.pending).toEqual(["newword"]);
  expect(result.characters).toBe(7);
});
it("preserves case and accents and treats NFC and apostrophe variants as the same audio", () => {
  expect(
    analyzeGeneration(["aujourd’hui", "aujourd'hui"], "fr-FR").characters,
  ).toBe(0);
  expect(
    analyzeGeneration(["mañana", "man\u0303ana"], "es-ES").characters,
  ).toBe(0);
  expect(
    analyzeGeneration(["Monday", "monday", "US", "us"], "en-GB").pending,
  ).toEqual(["monday", "US", "us"]);
  expect(analyzeGeneration(["🧡🧡"], "en-GB").characters).toBe(2);
});
it("counts full new sentences, but not existing sentences or repeated segments", () => {
  const text = "Today is Monday.";
  const changed = "Today is Thursday.";
  expect(analyzeGeneration([text, changed, changed], "en-GB").characters).toBe(
    changed.length,
  );
});
it("retains the technical segment bound even when no new audio is needed", () => {
  const result = analyzeGeneration(Array(1001).fill("Monday"), "en-GB");
  expect(result.characters).toBe(0);
  expect(result.error).toContain("1.000 segmenti");
});
