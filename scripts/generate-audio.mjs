import { resolve } from "node:path";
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
        charactersToSynthesize: missing.reduce(
          (sum, entry) => sum + entry.text.length,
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
        if (
          process.env.AZURE_SPEECH_TIER !== "F0" ||
          !process.env.AZURE_SPEECH_KEY ||
          !/^[a-z0-9-]{2,32}$/u.test(process.env.AZURE_SPEECH_REGION ?? "")
        )
          throw new Error(
            "Configura AZURE_SPEECH_TIER=F0, AZURE_SPEECH_KEY e AZURE_SPEECH_REGION nei segreti dell'ambiente. Non inviare la chiave in chat.",
          );
        synthesize = createSynthesizer({
          key: process.env.AZURE_SPEECH_KEY,
          region: process.env.AZURE_SPEECH_REGION,
        });
      }
      return synthesize(validateRequest(request), signal);
    },
    progress: ({ generated, reused, total }) =>
      console.log(`Audio pronti: ${generated + reused}/${total}.`),
  });
  console.log(`Generati: ${result.generated}; riutilizzati: ${result.reused}.`);
}
