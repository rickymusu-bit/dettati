import { readFile, readdir, unlink, stat } from "node:fs/promises";
import assert from "node:assert/strict";
const directory = new URL("../public/audio/", import.meta.url);
const index = JSON.parse(
  await readFile(new URL("manifest.json", directory), "utf8"),
);
assert(
  index.version === 1 && index.clips && Object.keys(index.clips).length > 0,
  "Catalogo non valido.",
);
const used = new Set(Object.values(index.clips));
for (const file of used) {
  assert(/^[a-f0-9]{64}\.(wav|mp3)$/u.test(file));
  assert((await stat(new URL(file, directory))).size > 44);
}
let removed = 0;
for (const file of await readdir(directory))
  if (/^[a-f0-9]{64}\.(wav|mp3)$/u.test(file) && !used.has(file)) {
    await unlink(new URL(file, directory));
    removed++;
  }
console.log(
  `Rimossi ${removed} audio non più utilizzati. La cronologia Git non viene modificata.`,
);
