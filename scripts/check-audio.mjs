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
const includeRhythm = process.argv.includes("--rhythm") || tools.rhythmApproved;
if (includeRhythm) assert(tools.rhythmApproved, "Le varianti richiedono prima una revisione percettiva documentata per tutte le voci.");
{
  const verified = new Map();
  const entries = catalogEntries(tools, { rhythm: includeRhythm });
  for (const text of tools.library)
    for (const grouping of ["short", "medium", "long"])
      assert(tools.groupBoundaries(text, tools.rhythmicGroups(text, grouping)).at(-1) === text.units.length);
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
