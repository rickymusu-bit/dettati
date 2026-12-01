import assert from "node:assert/strict";
import { verifyRhythmReviews } from "./check-rhythm-review.mjs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  catalogEntries,
  loadCatalogTools,
  readManifest,
} from "./audio-catalog.mjs";
import { verifyCatalogRecordings } from "./audio-validation-cache.mjs";

export async function checkAudioCatalog({
  tools,
  directory = resolve("public/audio"),
  cacheFile = process.env.AUDIO_VALIDATION_CACHE,
  rhythm = false,
} = {}) {
  tools ??= await loadCatalogTools();
  const index = await readManifest(directory);
  const includeRhythm = rhythm || tools.rhythmApproved;
  if (includeRhythm) await verifyRhythmReviews(tools);
  const entries = catalogEntries(tools, { rhythm: includeRhythm });
  for (const text of tools.library)
    for (const grouping of ["short", "medium", "long"])
      assert(tools.groupBoundaries(text, tools.rhythmicGroups(text, grouping)).at(-1) === text.units.length);
  for (const entry of entries) {
    const file = index.clips[entry.key];
    assert(typeof file === "string" && /^[a-f0-9]{64}\.(?:mp3|wav)$/u.test(file), `Audio predefinito mancante o corrotto: ${entry.key}`);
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
  }
  const verified = await verifyCatalogRecordings(directory, entries.map((entry) => index.clips[entry.key]), tools.decodeWav, {
    cacheFile,
    progress: (done, total) => { if (done % 1000 === 0 || done === total) console.log(`Audio verificati: ${done}/${total}.`); },
  });
  for (const entry of entries) {
    assert(
      verified.get(index.clips[entry.key]),
      `Audio predefinito mancante o corrotto: ${entry.key}`,
    );
  }
  console.log(
    `Catalogo audio verificato: ${entries.length} registrazioni, ${tools.voices.length} voci.`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await checkAudioCatalog({ rhythm: process.argv.includes("--rhythm") });
