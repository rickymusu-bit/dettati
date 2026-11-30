import { resolve } from "node:path";
import {
  billableCharacters,
  speechBatches,
  buildContinuousSsml,
} from "../shared/tts-request.ts";
import {
  catalogEntries,
  generateCatalog,
  loadCatalogTools,
  readManifest,
  validRecording,
} from "./audio-catalog.mjs";
import { createSynthesizer, validateRequest } from "./tts/synthesis.mjs";

const tools = await loadCatalogTools();
const rhythm = process.argv.includes("--rhythm") || tools.rhythmApproved;
const dryRun = process.argv.includes("--dry-run");
if (rhythm && !dryRun && !tools.rhythmApproved)
  throw new Error("Prima della generazione completa: rivedi i campioni di ogni voce e registra gli esiti in shared/rhythm-voices.json.");
const directory = resolve("public/audio");
const entries = catalogEntries(tools, { rhythm });
const index = await readManifest(directory);
const missing = [];
const verified = new Map();
for (const entry of entries)
  {
  const file = index.clips[entry.key];
  if (!verified.has(file)) verified.set(file, await validRecording(directory, file, tools.decodeWav));
  if (
    (entry.units && index.marks?.[entry.key]?.length !== entry.units.length) ||
    !verified.get(file)
  )
    missing.push(entry);
  }
const full = missing.filter((e) => e.units);
const estimated =
  tools.voices.reduce(
    (sum, voice) =>
      sum +
      [1, ...new Set(missing.filter((e) => e.voice.id === voice.id).map((e) => e.rate ?? 1))].filter((rate, i, rates) => rates.indexOf(rate) === i).reduce((total, rate) => total + speechBatches(
        missing
          .filter((e) => e.voice.id === voice.id && !e.units && (e.rate ?? 1) === rate)
          .map((e) => e.text),
      ).reduce((n, b) => n + billableCharacters(b), 0), 0),
    0,
  ) +
  full.reduce(
    (sum, e) =>
      sum +
      Array.from(
        buildContinuousSsml(e.units).replace(/<mark name="s\d+"\/>/gu, ""),
      ).length,
    0,
  );
if (dryRun) {
  console.log(
    JSON.stringify(
      {
        recordings: entries.length,
        rhythm,
        reviewed: tools.rhythmApproved,
        variants: rhythm ? ["natural", "slow", "moderate"] : ["natural"],
        missing: missing.length,
        textCharactersToSynthesize: missing.reduce(
          (sum, entry) => sum + entry.text.length,
          0,
        ),
        voices: tools.voices.length,
        fullReadings: full.length,
        estimatedBillableCharacters: estimated,
        estimatedMp3MiB: Math.ceil(
          ((missing.reduce((n, e) => n + e.text.length / (e.rate ?? 1), 0) / 12) * 6000) /
            1048576,
        ),
        estimatedUsdBeforeFreeTier: ((estimated * 16) / 1_000_000).toFixed(2),
        pricing:
          "Neural2: $16 / million characters; estimate before any free allowance. Verify billing console before generation.",
        initialNewAssetsLimitMiB: 150,
      },
      null,
      2,
    ),
  );
} else {
  const estimatedMiB = Math.ceil(
    ((missing.reduce((n, e) => n + e.text.length / (e.rate ?? 1), 0) / 12) * 6000) / 1048576,
  );
  if (estimated > 900000 || estimatedMiB > 150)
    throw new Error(
      "Il batch supera il budget del campione. Suddividi il catalogo e rivedi il piano prima di generare.",
    );
  let synthesize;
  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  const result = await generateCatalog({
    ...tools,
    format: "mp3",
    entries,
    directory,
    signal: controller.signal,
    synthesize: async (request, signal) => {
      if (!synthesize) {
        synthesize = createSynthesizer({
          apiKey: process.env.GOOGLE_TTS_API_KEY,
        });
      }
      return synthesize(validateRequest(request), signal);
    },
    progress: ({ generated, reused, total }) =>
      console.log(`Audio pronti: ${generated + reused}/${total}.`),
  });
  console.log(`Generati: ${result.generated}; riutilizzati: ${result.reused}.`);
}
