import nspell from "nspell";
import { inspectWords } from "./spelling-core";
const dictionaries = new Map<string, Promise<ReturnType<typeof nspell>>>();
function dictionary(locale: string) {
  if (!["en-GB", "fr-FR", "es-ES", "de-DE"].includes(locale))
    throw new Error("Dizionario non disponibile.");
  let pending = dictionaries.get(locale);
  if (!pending) {
    pending = Promise.all(
      ["aff", "dic"].map(async (extension) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 30000);
        try {
          const response = await fetch(
            `${import.meta.env.BASE_URL}vendor/spelling/${locale}/index.${extension}`,
            {
              cache: "force-cache",
              credentials: "omit",
              signal: controller.signal,
            },
          );
          if (!response.ok) throw new Error("Dizionario non disponibile.");
          return await response.text();
        } finally {
          clearTimeout(timer);
        }
      }),
    ).then(([aff, dic]) => nspell(aff, dic));
    dictionaries.set(locale, pending);
    pending.catch(() => dictionaries.delete(locale));
  }
  return pending;
}
self.onmessage = async (
  event: MessageEvent<{ id: number; locale: string; words: string[] }>,
) => {
  const { id, locale, words } = event.data;
  try {
    self.postMessage({
      id,
      issues: inspectWords(await dictionary(locale), words),
    });
  } catch {
    self.postMessage({
      id,
      error: "Controllo ortografico non disponibile. Riprova.",
    });
  }
};
