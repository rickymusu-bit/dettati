import { speechBatches } from "../../shared/tts-request";
import { wordKey } from "../../shared/word-key";
import { canonicalSegment } from "./predefined-material";

export const maximumNewCharacters = 5000;
export interface GenerationAnalysis {
  pending: string[];
  characters: number;
  limit: number;
  requests: string[][];
  error: string;
}
export function analyzeGeneration(
  segments: readonly string[],
  locale: string,
  cached: (text: string) => boolean = () => false,
): GenerationAnalysis {
  const pending = [...new Set(segments.map(wordKey))].filter(
    (text) => !canonicalSegment(text, locale) && !cached(text),
  );
  const characters = pending.reduce(
    (count, text) => count + Array.from(text).length,
    0,
  );
  let error =
    characters > maximumNewCharacters
      ? "Superato il limite di 5.000 caratteri da generare."
      : "";
  if (segments.length > 1000)
    error = "Il dettato supera 1.000 segmenti. Riduci le parole o il testo.";
  let requests: string[][] = [];
  if (!error)
    try {
      requests = speechBatches(pending);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "Testo troppo lungo.";
    }
  return { pending, characters, limit: maximumNewCharacters, requests, error };
}
