// @vitest-environment node
import { expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { catalogEntries, generateCatalog, loadCatalogTools, readManifest } from "./audio-catalog.mjs";
import { encodeWav } from "../src/lib/prepared-audio";
import { decodeWav } from "../src/lib/wav";
import { decodeSynthesisResult } from "../src/lib/speech-result";
import { verifyRhythmReviews } from "./check-rhythm-review.mjs";
it("blocks unreviewed or undocumented mass generation before any synthesis", async () => {
  await expect(verifyRhythmReviews({ rhythmApproved: false })).rejects.toThrow("Prima della generazione");
  const tools = { rhythmApproved: true, voices: [{ id: "voice" }], rhythmProfiles: { voice: { review: { report: "docs/nonexistent-rhythm-review.md" } } } };
  await expect(verifyRhythmReviews(tools)).rejects.toThrow();
  tools.rhythmProfiles.voice.review.report = "/tmp/review.md";
  await expect(verifyRhythmReviews(tools)).rejects.toThrow("nel repository");
});
it("covers all public voices, dictation groups and complete readings at each selected rate", async () => {
  const tools = await loadCatalogTools();
  const entries = catalogEntries(tools, { rhythm: true });
  expect(new Set(entries.map((entry) => entry.key)).size).toBe(entries.length);
  for (const voice of tools.voices) {
    const local = entries.filter((entry) => entry.voice.id === voice.id);
    for (const pronunciation of ["slow", "moderate", "brisk", "reading-slow", "reading-moderate", "natural"])
      expect(local.some((entry) => (entry.pronunciation ?? "natural") === pronunciation)).toBe(true);
    for (const text of tools.library.filter((text) => text.language === voice.lang)) {
      const full = local.filter((entry) => entry.text === text.text);
      expect(full).toHaveLength(3);
      for (const reading of full) expect(reading.units).toEqual(text.units);
    }
  }
  const keyed = new Map(entries.map((entry) => [entry.key, entry]));
  for (const entry of catalogEntries(tools)) expect(keyed.get(entry.key)).toEqual(entry);
});
it("separates synthesis batches by rate and resumes each variant independently", async () => {
  const directory = await mkdtemp(join(tmpdir(), "rhythm-catalog-"));
  try {
    const entries = [0.75, 0.9, 1].map((rate) => ({ voice: { id: "voice" }, text: "Monday", key: `voice:Monday:${rate}`, rate }));
    const synthesize = vi.fn(async (request) => {
      const samples = new Int16Array(Math.round(8000 / request.rate)).fill(Math.round(100 * request.rate));
      return { audio: Buffer.from(await encodeWav([samples], 8000).arrayBuffer()).toString("base64"), boundaries: [{ start: 0, end: samples.length / 8000 }] };
    });
    const options = { directory, entries, synthesize, encodeWav, decodeWav, decodeSynthesisResult, delay: async () => {} };
    expect((await generateCatalog(options)).generated).toBe(3);
    expect(synthesize.mock.calls.map(([request]) => request.rate)).toEqual([0.75, 0.9, 1]);
    expect(new Set(Object.values((await readManifest(directory)).clips)).size).toBe(3);
    synthesize.mockClear();
    expect((await generateCatalog(options)).reused).toBe(3);
    expect(synthesize).not.toHaveBeenCalled();
  } finally { await rm(directory, { recursive: true, force: true }); }
});
