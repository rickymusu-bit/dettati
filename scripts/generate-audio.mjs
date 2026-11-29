import { resolve } from "node:path";
import { billableCharacters, speechBatches } from "../shared/tts-request.ts";
import {
  catalogEntries,
  generateCatalog,
  loadCatalogTools,
  readManifest,
  validRecording,
} from "./audio-catalog.mjs";
import { createSynthesizer, validateRequest } from "../server/synthesis.mjs";

const tools = await loadCatalogTools();
const directory = resolve("public/audio");
const entries = catalogEntries(tools);
if (process.argv.includes("--dry-run")) {
  const index = await readManifest(directory);
  const missing = [];
  for (const entry of entries)
    if (
      !(await validRecording(
        directory,
        index.clips[entry.key],
        tools.decodeWav,
      ))
    )
      missing.push(entry);
  console.log(
    JSON.stringify(
      {
        recordings: entries.length,
        missing: missing.length,
        textCharactersToSynthesize: missing.reduce(
          (sum, entry) => sum + entry.text.length,
          0,
        ),
        estimatedBillableCharacters: tools.voices.reduce(
          (sum, voice) =>
            sum +
            speechBatches(
              missing
                .filter((entry) => entry.voice.id === voice.id)
                .map((entry) => entry.text),
            ).reduce((total, batch) => total + billableCharacters(batch), 0),
          0,
        ),
      },
      null,
      2,
    ),
  );
} else {
  let synthesize;
  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  const result = await generateCatalog({
    ...tools,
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
