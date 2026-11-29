/** Audio matching preserves case and accents, but treats equivalent Unicode/apostrophes alike. */
export function wordKey(text: string) {
  return text.normalize("NFC").replace(/[‘’ʼ]/gu, "'").trim();
}
