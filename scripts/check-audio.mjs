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
{
  const verified = new Map();
  const entries = catalogEntries(tools);
  for (const entry of entries) {
    const file = index.clips[entry.key];
    if (entry.units) {
      assert(
        index.marks?.[entry.key]?.length === entry.units.length,
        `Timepoint mancanti: ${entry.key}`,
      );
      const marks = index.marks[entry.key];
      assert(
        marks[0] === 0 &&
          marks.every(
            (m, i) => Number.isFinite(m) && m >= 0 && (!i || m > marks[i - 1]),
          ),
        "Timepoint non validi",
      );
    }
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
    `Catalogo audio verificato: ${entries.length} registrazioni, ${tools.voices.length} voci.`,
  );
}
