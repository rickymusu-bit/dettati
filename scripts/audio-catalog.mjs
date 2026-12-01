import { wordKey } from "../shared/word-key.ts";
import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import {
  mkdir,
  readFile,
  rename,
  writeFile,
  mkdtemp,
  rm,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { maximumSsmlBytes, speechRequestBytes } from "../shared/tts-request.ts";

export const emptyManifest = () => ({
  version: 1,
  clips: {},
  marks: {},
  durations: {},
  roles: {},
});
export async function readManifest(directory) {
  try {
    const index = JSON.parse(
      await readFile(join(directory, "manifest.json"), "utf8"),
    );
    if (
      index.version !== 1 ||
      !index.clips ||
      typeof index.clips !== "object" ||
      Array.isArray(index.clips)
    )
      throw new Error("Manifest audio non valido.");
    return index;
  } catch (error) {
    if (error.code === "ENOENT") return emptyManifest();
    throw error;
  }
}
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const execute = promisify(execFile);
export async function validRecording(directory, file, decodeWav) {
  if (typeof file !== "string" || !/^[a-f0-9]{64}\.(?:wav|mp3)$/u.test(file))
    return false;
  try {
    const bytes = await readFile(join(directory, file));
    if (`${digest(bytes)}.${file.split(".").pop()}` !== file) return false;
    if (file.endsWith(".mp3")) {
      const probe = await execute(
        "ffprobe",
        [
          "-v",
          "error",
          "-show_entries",
          "stream=sample_rate,channels",
          "-of",
          "json",
          join(directory, file),
        ],
        { encoding: "utf8", timeout: 60000, maxBuffer: 1000000 },
      );
      const streams = JSON.parse(probe.stdout || "{}").streams;
      await execute(
        "ffmpeg",
        [
          "-nostdin",
          "-v",
          "error",
          "-threads",
          "1",
          "-i",
          join(directory, file),
          "-f",
          "null",
          "-",
        ],
        { encoding: "utf8", timeout: 60000, maxBuffer: 1000000 },
      );
      return (
        streams?.length === 1 &&
        streams[0].sample_rate === "24000" &&
        streams[0].channels === 1
      );
    }
    decodeWav(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
    return true;
  } catch {
    return false;
  }
}
/** Bounded decoding; every distinct content-addressed file receives the same checks. */
export async function verifyRecordings(directory, files, decodeWav, { concurrency = 4, progress = () => {} } = {}) {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4)
    throw new Error("Parallelismo audio non valido.");
  const pending = [...new Set(files)], verified = new Map();
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, async () => {
    while (next < pending.length) {
      const file = pending[next++];
      verified.set(file, await validRecording(directory, file, decodeWav));
      progress(verified.size, pending.length);
    }
  }));
  return verified;
}
export async function loadCatalogTools() {
  // Bundle the app's actual TS catalog, without a second vocabulary or a dev server.
  const { build } = await import("vite");
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: "silent",
    build: {
      ssr: "scripts/catalog-entry.ts",
      write: false,
      minify: false,
      rollupOptions: { output: { format: "es" } },
    },
  });
  const module = result.output.find(
    (item) => item.type === "chunk" && item.isEntry,
  );
  const tools = await import(
    `data:text/javascript;base64,${Buffer.from(module.code).toString("base64")}`
  );
  const voices = JSON.parse(
    await readFile(
      new URL("../shared/tts-voices.json", import.meta.url),
      "utf8",
    ),
  );
  return { ...tools, voices };
}
export function catalogEntries({
  voices,
  predefinedSegments,
  recordingKey,
  library = [],
  rateFor,
  predefinedListSegments,
  readingFor,
  dictationPronunciations = ["slow", "moderate", "brisk"],
}, { rhythm = false } = {}) {
  return voices.flatMap((voice) => {
    const full = new Map(
      library
        .filter((t) => t.language === voice.lang)
        .map((t) => [recordingKey(voice.id, t.text), t]),
    );
    const natural = predefinedSegments(voice.lang, rhythm).map((text) => ({
      voice,
      text,
      key: recordingKey(voice.id, text),
      ...(full.has(recordingKey(voice.id, text))
        ? {
            units: full.get(recordingKey(voice.id, text)).units,
            textId: full.get(recordingKey(voice.id, text)).id,
          }
        : {}),
    }));
    if (!rhythm) return natural;
    const listWords = new Set(predefinedListSegments(voice.lang).map(wordKey));
    return [
      ...natural,
      ...dictationPronunciations.flatMap((pronunciation) => natural
        .filter((entry) => !entry.units)
        .map((entry) => ({ ...entry, pronunciation, rate: rateFor(voice.id, pronunciation), key: recordingKey(voice.id, entry.text, pronunciation) }))),
      ...[...new Set(dictationPronunciations.map((p) => readingFor(p, voice.id)))].filter((p) => p !== "natural").flatMap((pronunciation) => natural
        .filter((entry) => entry.units || listWords.has(wordKey(entry.text)))
        .map((entry) => ({ ...entry, pronunciation, rate: rateFor(voice.id, pronunciation), key: recordingKey(voice.id, entry.text, pronunciation) }))),
    ];
  });
}
async function encodeMp3(bytes) {
  const directory = await mkdtemp(join(tmpdir(), "dettati-mp3-"));
  try {
    const input = join(directory, "input.wav"),
      output = join(directory, "output.mp3");
    await writeFile(input, bytes);
    const encoded = spawnSync(
      "ffmpeg",
      [
        "-nostdin",
        "-v",
        "error",
        "-threads",
        "1",
        "-i",
        input,
        "-map_metadata",
        "-1",
        "-ac",
        "1",
        "-ar",
        "24000",
        "-codec:a",
        "libmp3lame",
        "-threads",
        "1",
        "-b:a",
        "48k",
        "-y",
        output,
      ],
      { stdio: ["ignore", "pipe", "pipe"], timeout: 60000, maxBuffer: 1000000 },
    );
    if (encoded.status !== 0) throw new Error("Conversione MP3 non riuscita.");
    return await readFile(output);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** Resumable offline generation. No user material, runtime request or paid resource creation. */
export async function generateCatalog({
  directory,
  entries,
  synthesize,
  decodeSynthesisResult,
  encodeWav,
  decodeWav,
  signal = new AbortController().signal,
  delay = () => new Promise((resolve) => setTimeout(resolve, 3100)),
  progress = () => {},
  format = "wav",
}) {
  await mkdir(directory, { recursive: true });
  const previous = await readManifest(directory);
  const index = emptyManifest();
  const verified = new Map();
  const missing = [];
  for (const entry of entries) {
    if (entry.units && wordKey(entry.units.join(" ")) !== wordKey(entry.text))
      throw new Error("La lettura integrale non ricompone il testo originale.");
    const file = previous.clips[entry.key];
    if (!verified.has(file))
      verified.set(file, await validRecording(directory, file, decodeWav));
    if (
      verified.get(file) &&
      (!entry.units ||
        previous.marks?.[entry.key]?.length === entry.units.length)
    ) {
      index.clips[entry.key] = file;
      if (previous.marks?.[entry.key])
        index.marks[entry.key] = previous.marks[entry.key];
      if (previous.durations?.[entry.key])
        index.durations[entry.key] = previous.durations[entry.key];
      if (previous.roles?.[entry.key])
        index.roles[entry.key] = previous.roles[entry.key];
    } else missing.push(entry);
  }
  const save = async () => {
    const temporary = join(directory, "manifest.json.tmp");
    await writeFile(temporary, `${JSON.stringify(index, null, 2)}\n`);
    await rename(temporary, join(directory, "manifest.json"));
  };
  let generated = 0;
  let calls = 0;
  const reused = entries.length - missing.length;
  const written = new Set(
    [...verified].filter(([, valid]) => valid).map(([file]) => file),
  );
  // Persist reusable entries before the first request, including on later failure.
  await save();
  while (missing.length) {
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const voice = missing[0].voice;
    const rate = missing[0].rate ?? 1;
    const batch = [];
    while (
      missing.length &&
      missing[0].voice.id === voice.id &&
      (missing[0].rate ?? 1) === rate &&
      !missing[0].units &&
      batch.length < 100 &&
      speechRequestBytes([
        ...batch.map((entry) => entry.text),
        missing[0].text,
      ]) <= maximumSsmlBytes
    ) {
      const entry = missing.shift();
      batch.push(entry);
    }
    const full = missing[0]?.units ? missing.shift() : undefined;
    if (!batch.length && full) batch.push(full);
    // A full reading must be a dedicated request, never appended to a word batch.
    else if (full) missing.unshift(full);
    const continuous = batch.length === 1 && Boolean(batch[0].units);
    if (!batch.length) throw new Error("Segmento predefinito troppo lungo.");
    if (calls++) await delay();
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const result = await synthesize(
      {
        voice: voice.id,
        rate,
        segments: continuous
          ? batch[0].units
          : batch.map((entry) => entry.text),
        ...(continuous ? { continuous: true } : {}),
      },
      signal,
    );
    const chunks = continuous
      ? [decodeWav(Uint8Array.from(Buffer.from(result.audio, "base64")).buffer)]
      : decodeSynthesisResult(result, batch.length);
    if (continuous) {
      if (result.boundaries.length !== batch[0].units.length)
        throw new Error("Riferimenti della lettura integrale mancanti.");
      index.marks[batch[0].key] = result.boundaries.map((b) => b.start);
    }
    for (const [i, entry] of batch.entries()) {
      let bytes = Buffer.from(
        await encodeWav(
          [chunks[i].samples],
          chunks[i].sampleRate,
        ).arrayBuffer(),
      );
      index.durations[entry.key] =
        chunks[i].samples.length / chunks[i].sampleRate;
      index.roles[entry.key] = {
        role: continuous ? "full" : "clip",
        ...(entry.textId ? { textId: entry.textId } : {}),
        ...(entry.pronunciation ? { pronunciation: entry.pronunciation, rate } : {}),
      };
      if (format === "mp3") bytes = await encodeMp3(bytes);
      const file = `${digest(bytes)}.${format}`;
      // Identical PCM can back several entries; never rewrite the same content.
      if (!written.has(file)) {
        await writeFile(join(directory, file), bytes);
        written.add(file);
      }
      if (!(await validRecording(directory, file, decodeWav)))
        throw new Error("Audio convertito non valido.");
      index.clips[entry.key] = file;
      generated++;
    }
    await save();
    progress({ generated, reused, total: entries.length });
  }
  return { generated, reused, total: entries.length };
}
