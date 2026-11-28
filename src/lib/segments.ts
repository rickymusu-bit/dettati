export type Mode = "list" | "text";

// Keep spelling, case and intentional repetitions exactly as entered.
export function parseWords(text: string): string[] {
  return text
    .split(/[,\r\n]+/u)
    .map((word) => word.trim())
    .filter(Boolean);
}

const abbreviation =
  /(?:\b(?:sig|sigg|sig\.ra|dott|dott\.ssa|prof|prof\.ssa|ecc|es|pag|art|mr|mrs|ms|dr|prof|sr|sra|srta|mme|mlle|m|st|etc|e\.g|i\.e|z\.b|bzw|ca)|\b\p{L})\.$/iu;

/** Conservative fallback: merge likely abbreviations instead of reading fragments. */
export function fallbackSentences(text: string): string[] {
  const parts =
    text.match(
      /[^.!?。！？]+(?:[.!?。！？]+["'»”’）)]*|$)\s*|[.!?。！？]+\s*/gu,
    ) ?? [];
  const sentences: string[] = [];
  let pending = "";
  let offset = 0;
  for (const part of parts) {
    pending += part;
    offset += part.length;
    // A full stop between digits is a decimal, not a sentence boundary.
    const next = text.slice(offset);
    if (
      abbreviation.test(pending.trim()) ||
      (/\d\.$/u.test(pending) && /^\d/u.test(next))
    )
      continue;
    if (pending.trim()) sentences.push(pending.trim());
    pending = "";
  }
  if (pending.trim()) sentences.push(pending.trim());
  return sentences;
}

// Split long sentences at whitespace, without dropping punctuation or characters.
function shortSegments(sentence: string, max = 180): string[] {
  const result: string[] = [];
  let rest = sentence.trim();
  while (rest.length > max) {
    const boundary = rest.lastIndexOf(" ", max);
    if (boundary < 1) break; // Do not cut a word or a writing system without spaces.
    result.push(rest.slice(0, boundary));
    rest = rest.slice(boundary).trimStart();
  }
  if (rest) result.push(rest);
  return result;
}

export function segmentText(text: string, locale: string): string[] {
  if (!text.trim()) return [];
  let sentences: string[];
  if (typeof Intl.Segmenter === "function") {
    try {
      sentences = Array.from(
        new Intl.Segmenter(locale, { granularity: "sentence" }).segment(text),
        (item) => item.segment.trim(),
      ).filter(Boolean);
    } catch {
      sentences = fallbackSentences(text);
    }
  } else {
    sentences = fallbackSentences(text);
  }
  // Intl implementations can split titles such as “Dr. Rossi”. Merge those too.
  const merged: string[] = [];
  for (const sentence of sentences) {
    const previous = merged.at(-1);
    if (
      previous &&
      (abbreviation.test(previous) || !/[\p{L}\p{N}]/u.test(sentence))
    )
      merged[merged.length - 1] += ` ${sentence}`;
    else merged.push(sentence);
  }
  // Leading punctuation belongs to the first spoken phrase, not a separate turn.
  if (merged.length > 1 && !/[\p{L}\p{N}]/u.test(merged[0]))
    merged.splice(0, 2, `${merged[0]} ${merged[1]}`);
  return merged.flatMap((sentence) => shortSegments(sentence));
}

/** Fisher–Yates, returning a copy. Call once at session creation. */
export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
