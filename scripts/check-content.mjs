import { loadCatalogTools } from "./audio-catalog.mjs";
const { library } = await loadCatalogTools();
console.log(
  `Selezione editoriale verificata: ${library.length} testi in prosa contemporanea.`,
);
