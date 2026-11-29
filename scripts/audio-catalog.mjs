import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { maximumSsmlBytes, speechRequestBytes } from "../shared/tts-request.ts";

export const emptyManifest = () => ({ version: 1, clips: {} });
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
export async function validRecording(directory, file, decodeWav) {
  if (typeof file !== "string" || !/^[a-f0-9]{64}\.wav$/u.test(file))
    return false;
  try {
    const bytes = await readFile(join(directory, file));
    if (`${digest(bytes)}.wav` !== file) return false;
    decodeWav(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
    return true;
  } catch {
    return false;
  }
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
export function catalogEntries({ voices, predefinedSegments, recordingKey }) {
  return voices.flatMap((voice) =>
    predefinedSegments(voice.lang).map((text) => ({
      voice,
      text,
      key: recordingKey(voice.id, text),
    })),
  );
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
}) {
  await mkdir(directory, { recursive: true });
  const previous = await readManifest(directory);
  const index = emptyManifest();
  const verified = new Map();
  const missing = [];
  for (const entry of entries) {
    const file = previous.clips[entry.key];
    if (!verified.has(file))
      verified.set(file, await validRecording(directory, file, decodeWav));
    if (verified.get(file)) index.clips[entry.key] = file;
    else missing.push(entry);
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
    const batch = [];
    while (
      missing.length &&
      missing[0].voice.id === voice.id &&
      batch.length < 100 &&
      speechRequestBytes([
        ...batch.map((entry) => entry.text),
        missing[0].text,
      ]) <= maximumSsmlBytes
    ) {
      const entry = missing.shift();
      batch.push(entry);
    }
    if (!batch.length) throw new Error("Segmento predefinito troppo lungo.");
    if (calls++) await delay();
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const result = await synthesize(
      { voice: voice.id, rate: 1, segments: batch.map((entry) => entry.text) },
      signal,
    );
    const chunks = decodeSynthesisResult(result, batch.length);
    for (const [i, entry] of batch.entries()) {
      const bytes = Buffer.from(
        await encodeWav(
          [chunks[i].samples],
          chunks[i].sampleRate,
        ).arrayBuffer(),
      );
      const file = `${digest(bytes)}.wav`;
      // Identical PCM can back several entries; never rewrite the same content.
      if (!written.has(file)) {
        await writeFile(join(directory, file), bytes);
        written.add(file);
      }
      index.clips[entry.key] = file;
      generated++;
    }
    await save();
    progress({ generated, reused, total: entries.length });
  }
  return { generated, reused, total: entries.length };
}
