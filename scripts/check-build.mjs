import { readFile, readdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const directory = resolve("dist");
const html = await readFile(resolve(directory, "index.html"), "utf8");
const deployment = JSON.parse(await readFile(resolve(directory, "version.json"), "utf8"));
assert(typeof deployment.version === "string" && /^[a-zA-Z0-9._-]{1,160}$/.test(deployment.version));
assert(
  !/\.(?:tsx?|jsx)(?:["?])/u.test(html),
  "La pagina pubblicata deve caricare JavaScript compilato, non sorgenti TSX.",
);
const assets = [
  ...html.matchAll(/(?:src|href)="(\/dettati\/assets\/[^"?#]+)"/gu),
  ...html.matchAll(/import\("(\/dettati\/assets\/[^"?#]+)"\)/gu),
].map((match) => match[1]);
assert(html.includes('script type="module">'), "Il controllo versione deve precedere il download dell’app.");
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
const voices = JSON.parse(
  await readFile(resolve("shared/tts-voices.json"), "utf8"),
);
for (const key of Object.keys(audio.clips))
  assert(
    voices.some((v) => v.id === JSON.parse(key)[0]),
    "La distribuzione contiene una voce rimossa.",
  );
const publishedRecordings = (await readdir(resolve(directory, "audio"))).filter(
  (file) => /\.(?:mp3|wav)$/u.test(file),
);
assert(
  publishedRecordings.every((file) => recordings.has(file)),
  "La distribuzione contiene audio non referenziati.",
);
for (const file of recordings) {
  assert(typeof file === "string" && /^[a-f0-9]{64}\.(?:wav|mp3)$/u.test(file));
  assert(
    (await stat(resolve(directory, "audio", file))).size > 44,
    `Registrazione non pubblicata: ${file}`,
  );
}
console.log(
  `File audio statici inclusi nella build Pages: ${recordings.size}.`,
);

for (const file of ["dettati.png", "d.png"]) {
  assert((await stat(resolve(directory, "brand", file))).size > 0);
}
assert(!html.includes("VITE_TTS"));
assert(html.includes("content=\"connect-src 'self'\""));
console.log("Loghi e connessioni della build verificati.");

for (const file of await readdir(resolve(directory, "assets"))) {
  if (!file.endsWith(".js")) continue;
  const code = await readFile(resolve(directory, "assets", file), "utf8");
  assert(
    !/texttospeech\.googleapis\.com|VITE_TTS_URL|TTS_BACKEND_URL|speechSynthesis|spelling-worker|nspell/u.test(
      code,
    ),
    "La build pubblica non deve contenere sintesi online o dizionari.",
  );
}

async function sizeOf(path) {
  const info = await stat(path);
  if (info.isFile()) return info.size;
  const entries = await readdir(path);
  return (
    await Promise.all(entries.map((e) => sizeOf(resolve(path, e))))
  ).reduce((a, b) => a + b, 0);
}
assert(
  (await sizeOf(directory)) < 750 * 1024 * 1024,
  "La build supera 750 MiB.",
);
assert(
  (await sizeOf(resolve(directory, "art"))) < 150 * 1024 * 1024,
  "Le nuove immagini superano il budget.",
);

const mp3s = (await readdir(resolve(directory, "audio"))).filter((f) =>
  f.endsWith(".mp3"),
);
const newAudioSize = (
  await Promise.all(mp3s.map((f) => sizeOf(resolve(directory, "audio", f))))
).reduce((a, b) => a + b, 0);
assert(
  newAudioSize + (await sizeOf(resolve(directory, "art"))) < 150 * 1024 * 1024,
  "I nuovi asset del campione superano 150 MiB.",
);
console.log(
  `Nuovi asset del campione: ${((newAudioSize + (await sizeOf(resolve(directory, "art")))) / 1048576).toFixed(1)} MiB.`,
);

for (const path of ["tools", "scripts", "vendor"])
  assert(
    !(await readdir(directory)).includes(path),
    `Strumento di manutenzione pubblicato: ${path}`,
  );
