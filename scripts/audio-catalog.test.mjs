// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { generateCatalog, readManifest, verifyRecordings } from "./audio-catalog.mjs";
import { encodeWav } from "../src/lib/prepared-audio";
import { decodeWav } from "../src/lib/wav";
import { decodeSynthesisResult } from "../src/lib/speech-result";

const directories = [];
afterEach(async () => {
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});
async function setup(count = 2) {
  const directory = await mkdtemp(join(tmpdir(), "dettati-audio-"));
  directories.push(directory);
  const entries = Array.from({ length: count }, (_, i) => ({
    voice: { id: "voice", lang: "en-GB" },
    text: `word ${i}`,
    key: JSON.stringify(["voice", `word ${i}`]),
  }));
  const synthesize = vi.fn(async ({ segments }) => {
    const bytes = await encodeWav(
      [new Int16Array(segments.length * 8000).fill(1234)],
      8000,
    ).arrayBuffer();
    return {
      audio: Buffer.from(bytes).toString("base64"),
      boundaries: segments.map((_, i) => ({ start: i, end: i + 1 })),
    };
  });
  return {
    directory,
    entries,
    synthesize,
    encodeWav,
    decodeWav,
    decodeSynthesisResult,
    delay: vi.fn(),
  };
}
it(
  "writes content-addressed WAVs and does not synthesize them again on a later run",
  { timeout: 15000 },
  async () => {
    const options = await setup();
    expect(await generateCatalog(options)).toEqual({
      generated: 2,
      reused: 0,
      total: 2,
    });
    const index = await readManifest(options.directory);
    for (const file of Object.values(index.clips)) {
      const bytes = await readFile(join(options.directory, file));
      expect(`${createHash("sha256").update(bytes).digest("hex")}.wav`).toBe(
        file,
      );
      expect(
        decodeWav(
          bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength,
          ),
        ).samples.length,
      ).toBe(8000);
    }
    options.synthesize.mockClear();
    expect(await generateCatalog(options)).toEqual({
      generated: 0,
      reused: 2,
      total: 2,
    });
    expect(options.synthesize).not.toHaveBeenCalled();
  },
);
it(
  "generates only added or corrupt recordings and retains valid entries",
  { timeout: 15000 },
  async () => {
    const options = await setup();
    await generateCatalog({ ...options, entries: options.entries.slice(0, 1) });
    options.synthesize.mockClear();
    expect(await generateCatalog(options)).toEqual({
      generated: 1,
      reused: 1,
      total: 2,
    });
    expect(options.synthesize.mock.calls[0][0]).toEqual({
      voice: "voice",
      rate: 1,
      segments: ["word 1"],
    });
    const index = await readManifest(options.directory);
    await writeFile(
      join(options.directory, index.clips[options.entries[0].key]),
      "corrupt",
    );
    options.synthesize.mockClear();
    // The fake source gives the same PCM to both words, so both share the damaged content hash.
    expect((await generateCatalog(options)).generated).toBe(2);
  },
);
it("does not decode prevalidated recordings twice during generation, but still rejects changed bytes", async () => {
  const options = await setup();
  await generateCatalog(options);
  const index = await readManifest(options.directory);
  const knownValid = new Set(Object.values(index.clips));
  const decode = vi.fn(decodeWav);
  options.synthesize.mockClear();
  expect((await generateCatalog({ ...options, decodeWav: decode, knownValid })).reused).toBe(2);
  expect(decode).not.toHaveBeenCalled();
  expect(options.synthesize).not.toHaveBeenCalled();
  await writeFile(join(options.directory, [...knownValid][0]), "corrupt bytes");
  expect((await generateCatalog({ ...options, decodeWav: decode, knownValid })).generated).toBe(2);
  expect(options.synthesize).toHaveBeenCalledOnce();
});
it(
  "saves completed batches and resumes after a failed request, with request pacing",
  { timeout: 15000 },
  async () => {
    const options = await setup(101);
    const original = options.synthesize.getMockImplementation();
    options.synthesize
      .mockImplementationOnce(original)
      .mockRejectedValueOnce(new Error("quota"));
    await expect(generateCatalog(options)).rejects.toThrow("quota");
    expect(
      Object.keys((await readManifest(options.directory)).clips),
    ).toHaveLength(100);
    expect(options.delay).toHaveBeenCalledOnce();
    options.synthesize.mockReset().mockImplementation(original);
    expect(await generateCatalog(options)).toEqual({
      generated: 1,
      reused: 100,
      total: 101,
    });
    expect(options.synthesize.mock.calls[0][0].segments).toEqual(["word 100"]);
  },
);

it("synthesizes a continuous reading without splitting it, stores marks, and reuses its MP3", async () => {
  const options = await setup(1);
  options.entries[0].units = ["A natural", "continuous reading."];
  options.entries[0].text = "A natural continuous reading.";
  const result = await generateCatalog({ ...options, format: "mp3" });
  expect(result.generated).toBe(1);
  expect(options.synthesize.mock.calls[0][0]).toMatchObject({
    continuous: true,
    segments: options.entries[0].units,
  });
  const index = await readManifest(options.directory);
  expect(index.marks[options.entries[0].key]).toEqual([0, 1]);
  expect(index.clips[options.entries[0].key]).toMatch(/\.mp3$/u);
  expect(index.durations[options.entries[0].key]).toBe(2);
  options.synthesize.mockClear();
  expect((await generateCatalog({ ...options, format: "mp3" })).reused).toBe(1);
  expect(options.synthesize).not.toHaveBeenCalled();
}, 15000);
it("regenerates a full recording whose editorial marks are missing, without discarding reusable word clips", async () => {
  const options = await setup(2);
  await generateCatalog(options);
  options.synthesize.mockClear();
  options.entries[1].units = ["word", "1"];
  const result = await generateCatalog(options);
  expect(result).toMatchObject({ generated: 1, reused: 1 });
  expect(options.synthesize.mock.calls[0][0].continuous).toBe(true);
});
it("keeps parallel verification strict for real MP3/WAV, missing files, bad hashes and undecodable content", async () => {
  const wav = await setup(1), mp3 = await setup(1);
  await generateCatalog(wav);
  await generateCatalog({ ...mp3, format: "mp3" });
  const wavFile = Object.values((await readManifest(wav.directory)).clips)[0];
  const mp3File = Object.values((await readManifest(mp3.directory)).clips)[0];
  const bytes = await readFile(join(mp3.directory, mp3File));
  await writeFile(join(wav.directory, mp3File), bytes);
  const damaged = Buffer.from("not a decodable audio file");
  const corrupt = `${createHash("sha256").update(damaged).digest("hex")}.mp3`;
  await writeFile(join(wav.directory, corrupt), damaged);
  const hashMismatch = "0".repeat(64) + ".mp3";
  await writeFile(join(wav.directory, hashMismatch), bytes);
  const missing = "1".repeat(64) + ".wav";
  const files = [wavFile, mp3File, corrupt, hashMismatch, missing, "../escape.mp3", mp3File];
  const expected = new Map([[wavFile, true], [mp3File, true], [corrupt, false], [hashMismatch, false], [missing, false], ["../escape.mp3", false]]);
  for (const concurrency of [1, 4]) {
    const checked = await verifyRecordings(wav.directory, files, decodeWav, { concurrency });
    expect(checked).toEqual(expected);
  }
}, 15000);
