import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const directory = resolve("dist");
const html = await readFile(resolve(directory, "index.html"), "utf8");
assert(
  !/\.(?:tsx?|jsx)(?:["?])/u.test(html),
  "La pagina pubblicata deve caricare JavaScript compilato, non sorgenti TSX.",
);
const assets = [
  ...html.matchAll(/(?:src|href)="(\/dettati\/assets\/[^"?#]+)"/gu),
].map((match) => match[1]);
assert(
  assets.some((asset) => asset.endsWith(".js")),
  "Manca il modulo JavaScript della build Vite.",
);
assert(
  assets.some((asset) => asset.endsWith(".css")),
  "Manca il foglio di stile della build Vite.",
);
for (const asset of assets) {
  const file = resolve(directory, asset.slice("/dettati/".length));
  assert(file.startsWith(`${directory}/`));
  assert((await stat(file)).isFile(), `Risorsa compilata mancante: ${asset}`);
}
console.log(
  `Build Pages verificata: ${assets.length} risorse compilate sotto /dettati/.`,
);

const audio = JSON.parse(
  await readFile(resolve(directory, "audio/manifest.json"), "utf8"),
);
const recordings = new Set(Object.values(audio.clips));
for (const file of recordings) {
  assert(typeof file === "string" && /^[a-f0-9]{64}\.wav$/u.test(file));
  assert(
    (await stat(resolve(directory, "audio", file))).size > 44,
    `Registrazione non pubblicata: ${file}`,
  );
}
console.log(
  `File audio statici inclusi nella build Pages: ${recordings.size}.`,
);
