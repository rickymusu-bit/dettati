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

for (const asset of [
  "speech-worker.js",
  "vendor/espeak/espeak-ng.js",
  "vendor/espeak/espeak-ng.data",
  "vendor/espeak/COPYING",
  "vendor/espeak/SOURCE.txt",
]) {
  assert(
    (await stat(resolve(directory, asset))).size > 0,
    `Risorsa audio mancante: ${asset}`,
  );
}
console.log(
  "Worker audio locale, dati vocali e licenza inclusi nella build Pages.",
);
