import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
const root = resolve(".");
const json = async (path) =>
  JSON.parse(await readFile(resolve(root, path), "utf8"));
const art = await json("src/content/art.json"),
  thumbnails = await json("src/content/thumbnails.json");
const texts = await json("src/content/library.json");
const labels = {
  "en-GB": "Lingua: Inglese",
  fr: "Lingua: Francese",
  "de-DE": "Lingua: Tedesco",
  words: "Modalità: Lista di parole",
  text: "Modalità: Testo",
  mix: "Mischia le liste",
  weather: "Meteorologia",
  colors: "Colori e forme",
  home: "Casa",
  calendar: "Tempo e calendario",
  orthography: "Ortografia e grammatica",
  ...Object.fromEntries(
    (await json("src/content/themes.json")).map((t) => [t.id, t.name]),
  ),
  ...Object.fromEntries(
    texts.map((t) => [`text:${t.id}`, `${t.author} — ${t.title}`]),
  ),
};
createServer(async (request, response) => {
  try {
    if (request.method !== "GET") {
      response.writeHead(405).end();
      return;
    }
    const path = new URL(request.url, "http://localhost").pathname;
    if (path === "/data") {
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify({ art, thumbnails, labels }));
      return;
    }
    const file =
      path === "/"
        ? "tools/thumbnail-editor.html"
        : art.find((a) => `/${a.file}` === path)?.file;
    if (!file) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader(
      "Content-Type",
      path === "/" ? "text/html; charset=utf-8" : "image/webp",
    );
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.end(
      await readFile(resolve(root, path === "/" ? file : `public/${file}`)),
    );
  } catch {
    response.writeHead(500).end("Impossibile caricare il file.");
  }
}).listen(4174, "127.0.0.1", () =>
  console.log("Editor di manutenzione: http://127.0.0.1:4174 (solo locale)."),
);
