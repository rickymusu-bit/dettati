// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, expect, it, vi } from "vitest";
import { verifyCatalogRecordings } from "./audio-validation-cache.mjs";
import { checkAudioCatalog } from "./check-audio.mjs";
import { decodeWav } from "../src/lib/wav";
import { encodeWav } from "../src/lib/prepared-audio";

const directories = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true });
});
async function setup() {
  const directory = await mkdtemp(join(tmpdir(), "dettati-audio-cache-"));
  directories.push(directory);
  const options = { cacheFile: join(directory, "cache/verified.json"), fingerprint: "validator-1", report: vi.fn() };
  const decode = vi.fn(decodeWav);
  async function add(value) {
    const bytes = Buffer.from(await encodeWav([new Int16Array(800).fill(value)], 8000).arrayBuffer());
    const file = createHash("sha256").update(bytes).digest("hex") + ".wav";
    await writeFile(join(directory, file), bytes);
    return file;
  }
  return { directory, options, decode, add };
}
it("decodes only newly added recordings while checking the entire growing catalog", async () => {
  const { directory, options, decode, add } = await setup();
  const first = await add(12);
  expect(await verifyCatalogRecordings(directory, [first], decode, options)).toEqual(new Map([[first, true]]));
  expect(decode).toHaveBeenCalledTimes(1);
  decode.mockClear();
  expect(await verifyCatalogRecordings(directory, [first], decode, options)).toEqual(new Map([[first, true]]));
  expect(decode).not.toHaveBeenCalled();
  const added = await add(34);
  expect(await verifyCatalogRecordings(directory, [first, added, first], decode, options)).toEqual(new Map([[first, true], [added, true]]));
  expect(decode).toHaveBeenCalledTimes(1);
  expect(JSON.parse(await readFile(options.cacheFile, "utf8")).files).toEqual([first, added].sort());
});
it("rejects corruption, deletion and undecodable new content even with a warm cache", async () => {
  const { directory, options, decode, add } = await setup();
  const first = await add(12), second = await add(34);
  await verifyCatalogRecordings(directory, [first, second], decode, options);
  await writeFile(join(directory, first), "corrupt bytes under the old filename");
  await rm(join(directory, second));
  const bytes = Buffer.from("not a WAV"), invalid = createHash("sha256").update(bytes).digest("hex") + ".wav";
  await writeFile(join(directory, invalid), bytes);
  const result = await verifyCatalogRecordings(directory, [first, second, invalid], decode, options);
  expect([...result.values()]).toEqual([false, false, false]);
  expect(JSON.parse(await readFile(options.cacheFile, "utf8")).files).toEqual([]);
});
it("falls back to decoding everything after verifier changes or cache damage, and allows explicit full checks", async () => {
  const { directory, options, decode, add } = await setup();
  const file = await add(12);
  await verifyCatalogRecordings(directory, [file], decode, options);
  decode.mockClear();
  await verifyCatalogRecordings(directory, [file], decode, { ...options, fingerprint: "validator-2" });
  expect(decode).toHaveBeenCalledTimes(1);
  await writeFile(options.cacheFile, "broken JSON");
  decode.mockClear();
  await verifyCatalogRecordings(directory, [file], decode, options);
  expect(decode).toHaveBeenCalledTimes(1);
  decode.mockClear();
  await verifyCatalogRecordings(directory, [file], decode, { cacheFile: null });
  expect(decode).toHaveBeenCalledTimes(1);
});
it("still rejects missing catalog entries and bad full-reading marks when decoding has been cached", async () => {
  const { directory, options, decode, add } = await setup();
  const file = await add(12), key = JSON.stringify(["voice", "One two."]);
  const tools = {
    voices: [{ id: "voice", lang: "en-GB" }],
    library: [{ language: "en-GB", text: "One two.", units: ["One", "two."] }],
    predefinedSegments: () => ["One two."], recordingKey: (_voice, text) => JSON.stringify(["voice", text]),
    rhythmicGroups: text => text.units, groupBoundaries: () => [0, 2], decodeWav: decode,
  };
  const index = { version: 1, clips: { [key]: file }, marks: { [key]: [0, 0.05] } };
  const writeIndex = () => writeFile(join(directory, "manifest.json"), JSON.stringify(index));
  await writeIndex();
  await checkAudioCatalog({ directory, tools, cacheFile: options.cacheFile });
  decode.mockClear();
  await checkAudioCatalog({ directory, tools, cacheFile: options.cacheFile });
  expect(decode).not.toHaveBeenCalled();
  index.marks[key] = [0]; await writeIndex();
  await expect(checkAudioCatalog({ directory, tools, cacheFile: options.cacheFile })).rejects.toThrow("Timepoint mancanti");
  index.marks[key] = [0, -1]; await writeIndex();
  await expect(checkAudioCatalog({ directory, tools, cacheFile: options.cacheFile })).rejects.toThrow("Timepoint non validi");
  delete index.clips[key]; await writeIndex();
  await expect(checkAudioCatalog({ directory, tools, cacheFile: options.cacheFile })).rejects.toThrow("Audio predefinito mancante");
});
