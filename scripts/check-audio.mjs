import assert from "node:assert/strict";
import { verifyRhythmReviews } from "./check-rhythm-review.mjs";
import { resolve } from "node:path";
import {
  catalogEntries,
  loadCatalogTools,
  readManifest,
  verifyRecordings,
} from "./audio-catalog.mjs";

const tools = await loadCatalogTools();
const directory = resolve("public/audio");
const index = await readManifest(directory);
const includeRhythm = process.argv.includes("--rhythm") || tools.rhythmApproved;
if (includeRhythm) await verifyRhythmReviews(tools);
{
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
  const verified = await verifyRecordings(directory, entries.map((entry) => index.clips[entry.key]), tools.decodeWav, {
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
