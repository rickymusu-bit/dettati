import assert from "node:assert/strict";
import { resolve } from "node:path";
import {
  catalogEntries,
  loadCatalogTools,
  readManifest,
  validRecording,
} from "./audio-catalog.mjs";

const tools = await loadCatalogTools();
const directory = resolve("public/audio");
const index = await readManifest(directory);
if (!Object.keys(index.clips).length && !process.argv.includes("--complete")) {
  console.log(
    "Audio predefiniti non ancora generati: eseguire il workflow Generate predefined audio con il segreto GOOGLE_TTS_API_KEY.",
  );
} else {
  const verified = new Map();
  const entries = catalogEntries(tools);
  for (const entry of entries) {
    const file = index.clips[entry.key];
    if (!verified.has(file))
      verified.set(
        file,
        await validRecording(directory, file, tools.decodeWav),
      );
    assert(
      verified.get(file),
      `Audio predefinito mancante o corrotto: ${entry.key}`,
    );
  }
  console.log(
    `Catalogo audio verificato: ${entries.length} registrazioni, otto voci.`,
  );
}
