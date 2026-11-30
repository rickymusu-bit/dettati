import { loadCatalogTools } from "./audio-catalog.mjs";
import { readFile } from "node:fs/promises";
import { paths, parseFiles, validate } from "../admin/model.mjs";
const files = Object.fromEntries(await Promise.all(Object.values(paths).map(async (path) => [path, await readFile(path, "utf8")])));
const errors = validate(parseFiles(files));
if (errors.length) throw new Error(errors.join("\n"));
const { library } = await loadCatalogTools();
console.log(
  `Selezione editoriale verificata: ${library.length} testi in prosa contemporanea.`,
);
