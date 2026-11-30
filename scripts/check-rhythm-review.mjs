import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

/** A named approval must point to an actual repository review before paid batches. */
export async function verifyRhythmReviews(tools) {
  if (!tools.rhythmApproved)
    throw new Error("Prima della generazione completa: rivedi i campioni di ogni voce e registra gli esiti in shared/rhythm-voices.json.");
  const root = resolve(".");
  for (const voice of tools.voices) {
    const path = resolve(root, tools.rhythmProfiles[voice.id].review.report);
    if (!path.startsWith(root + "/")) throw new Error("Il verbale della revisione deve essere nel repository.");
    const report = await readFile(path, "utf8");
    if (!report.trim()) throw new Error(`Verbale della revisione vuoto: ${voice.id}`);
  }
}
