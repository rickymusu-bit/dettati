import { resolve, join } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { loadCatalogTools, generateCatalog, readManifest } from "./audio-catalog.mjs";
import { createSynthesizer, validateRequest } from "./tts/synthesis.mjs";
import { billableCharacters } from "../shared/tts-request.ts";

// Fixed maintenance material: never added to the public dictation catalog.
const phrases = {
  "en-GB": "In the morning, I open the window and listen to the birds.",
  "fr-FR": "Le matin, j’ouvre la fenêtre et j’écoute le chant des oiseaux.",
  "de-DE": "Am Morgen öffne ich das Fenster und höre den Vögeln zu.",
};
const rates = [0.5, 0.6, 0.7, 0.8, 0.9, 1];
const tools = await loadCatalogTools();
const directory = resolve("artifacts/rhythm-benchmark");
const entries = tools.voices.flatMap((voice) => rates.map((rate) => ({
  voice, rate, text: phrases[voice.lang], key: JSON.stringify([voice.id, phrases[voice.lang], "benchmark", rate]),
})));
const characters = entries.reduce((sum, entry) => sum + billableCharacters([entry.text]), 0);
const plan = {
  languages: Object.keys(phrases), voices: tools.voices.length, rates,
  recordings: entries.length, estimatedBillableCharacters: characters,
  estimatedUsdBeforeFreeTier: Number((characters * 16 / 1_000_000).toFixed(4)),
  phrases, status: "comparison-only-not-approved",
};
if (process.argv.includes("--dry-run")) {
  console.log(JSON.stringify(plan, null, 2));
} else {
  if (characters > 15000) throw new Error("Benchmark oltre il budget del campione.");
  const synthesize = createSynthesizer({ apiKey: process.env.GOOGLE_TTS_API_KEY });
  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  // Retain the original PCM: each listening track is encoded to MP3 only once.
  const result = await generateCatalog({ ...tools, entries, directory, format: "wav", signal: controller.signal,
    synthesize: (request, signal) => synthesize(validateRequest(request), signal) });
  const index = await readManifest(directory);
  const tracks = [];
  for (const voice of tools.voices) {
    const parts = [], cues = [];
    let frames = 0;
    for (const rate of rates) {
      const entry = entries.find((entry) => entry.voice.id === voice.id && entry.rate === rate);
      const bytes = await readFile(join(directory, index.clips[entry.key]));
      const pcm = tools.decodeWav(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      if (pcm.sampleRate !== 24000) throw new Error("Frequenza del benchmark non valida.");
      const start = frames / 24000;
      parts.push(Buffer.from(pcm.samples.buffer, pcm.samples.byteOffset, pcm.samples.byteLength));
      frames += pcm.samples.length;
      cues.push({ rate, start, end: frames / 24000, file: index.clips[entry.key] });
      if (rate !== 1) { parts.push(Buffer.alloc(24000 * 2)); frames += 24000; }
    }
    const file = `${voice.id}.mp3`;
    const encoded = spawnSync("ffmpeg", ["-nostdin", "-v", "error", "-threads", "1", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", "pipe:0", "-map_metadata", "-1", "-codec:a", "libmp3lame", "-b:a", "48k", "-y", join(directory, file)], {
      input: Buffer.concat(parts), timeout: 60000, maxBuffer: 1000000,
    });
    if (encoded.status !== 0) throw new Error("Codifica del confronto non riuscita.");
    tracks.push({ voice: voice.id, name: voice.name, language: voice.lang, phrase: phrases[voice.lang], file, duration: frames / 24000, cues });
  }
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "benchmark.json"), JSON.stringify({ ...plan, result, tracks }, null, 2) + "\n");
  console.log(JSON.stringify({ ...plan, result, tracks: tracks.map(({ voice, duration, file }) => ({ voice, duration, file })) }, null, 2));
}
