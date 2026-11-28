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

const cssAsset = assets.find((asset) => asset.endsWith(".css"));
const css = await readFile(
  resolve(directory, cssAsset.slice("/dettati/".length)),
  "utf8",
);
const fonts = [
  ...css.matchAll(/url\(["']?(\/dettati\/fonts\/[^)"']+\.woff2)["']?\)/gu),
].map((match) => match[1]);
assert.equal(
  fonts.length,
  2,
  "La build deve includere OpenDyslexic normale e grassetto.",
);
for (const font of fonts) {
  const data = await readFile(
    resolve(directory, font.slice("/dettati/".length)),
  );
  assert.equal(
    data.subarray(0, 4).toString(),
    "wOF2",
    `Font WOFF2 mancante o non valido: ${font}`,
  );
}
const license = await readFile(resolve(directory, "fonts/OFL.txt"), "utf8");
assert(
  license.includes("SIL OPEN FONT LICENSE"),
  "Manca la licenza dei font distribuiti.",
);
console.log("Font OpenDyslexic e licenza verificati nella build Pages.");
