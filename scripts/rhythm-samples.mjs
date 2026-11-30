import { resolve, join } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { loadCatalogTools, catalogEntries, generateCatalog, readManifest } from "./audio-catalog.mjs";
import { createSynthesizer, validateRequest } from "./tts/synthesis.mjs";
import { billableCharacters, speechBatches } from "../shared/tts-request.ts";

const tools = await loadCatalogTools();
const output = resolve("artifacts/rhythm-samples");
const all = catalogEntries(tools, { rhythm: true });
const entries = all.filter((entry) => {
  const localeEntries = tools.predefinedSegments(entry.voice.lang, true);
  const singles = localeEntries.filter((text) => !/\s/.test(text)).slice(0, 3);
  const text = tools.library.find((text) => text.language === entry.voice.lang);
  const groups = text ? tools.rhythmicGroups(text, "short") : [];
  return !entry.units && [tools.previewText[entry.voice.lang.split("-")[0]], ...singles, groups[0], groups.at(-1)].some((text) => text && tools.recordingKey(entry.voice.id, text) === tools.recordingKey(entry.voice.id, entry.text));
});
const characters = tools.voices.reduce((total, voice) => total + tools.pronunciations.reduce((sum, pronunciation) => sum + speechBatches(entries.filter((entry) => entry.voice.id === voice.id && (entry.pronunciation ?? "natural") === pronunciation).map((entry) => entry.text)).reduce((n, batch) => n + billableCharacters(batch), 0), 0), 0);
const profileFingerprint = createHash("sha256").update(JSON.stringify(tools.voices.map(({ id }) => ({ id, rates: tools.pronunciations.map((p) => tools.rateFor(id, p)) })))).digest("hex");
const plan = {
  status: "pending-perceptual-review",
  profileFingerprint,
  voices: tools.voices.length,
  recordings: entries.length,
  estimatedBillableCharacters: characters,
  estimatedUsdBeforeFreeTier: Number((characters * 16 / 1_000_000).toFixed(4)),
  estimatedMp3MiB: Number((entries.reduce((n, e) => n + e.text.length / (12 * (e.rate ?? 1)), 0) * 6000 / 1048576).toFixed(2)),
  pricing: "Neural2 $16/million characters: verify current pricing and billing; estimate before any free allowance.",
};
if (process.argv.includes("--dry-run")) {
  console.log(JSON.stringify(plan, null, 2));
} else {
  if (!characters || characters > 15000) throw new Error("Campione fuori budget: verificare il piano prima della sintesi.");
  // This check runs before touching the output manifest or making a request.
  const synthesize = createSynthesizer({ apiKey: process.env.GOOGLE_TTS_API_KEY });
  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  const result = await generateCatalog({ ...tools, entries, directory: output, format: "mp3", signal: controller.signal,
    synthesize: (request, signal) => synthesize(validateRequest(request), signal) });
  const manifest = await readManifest(output);
  const samples = entries.map((entry) => ({ voice: entry.voice.id, language: entry.voice.lang, text: entry.text, pronunciation: entry.pronunciation ?? "natural", rate: entry.rate ?? 1, file: manifest.clips[entry.key], duration: manifest.durations[entry.key] }));
  const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  await mkdir(output, { recursive: true });
  await writeFile(join(output, "report.json"), JSON.stringify({ ...plan, result, samples, review: null }, null, 2) + "\n");
  await writeFile(join(output, "review.html"), `<!doctype html><html lang="it"><meta charset="utf-8"><title>Confronto del ritmo — revisione</title><style>body{font:16px system-ui;max-width:65rem;margin:2rem auto;padding:1rem}article{border-top:1px solid #aaa;padding:1rem}audio{display:block;max-width:100%}</style><h1>Campioni di pronuncia</h1><p>Confrontare timbro, prosodia, intelligibilità e accenti. Questa pagina è uno strumento di revisione; nessuna variante è approvata automaticamente.</p>${samples.map((s) => `<article><h2>${escape(s.voice)} · ${escape(s.pronunciation)} · ${s.rate}</h2><p>${escape(s.text)}</p><audio controls preload="none" src="${escape(s.file)}"></audio><p>Durata: ${s.duration.toFixed(2)} s</p></article>`).join("")}</html>`);
  console.log(JSON.stringify({ ...plan, result, output }, null, 2));
}
