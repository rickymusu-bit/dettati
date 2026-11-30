export const maximumSsmlBytes = 5000;
export const separatorSeconds = 0.2;
function xml(text: string) {
  return text.replace(
    /[<>&"']/g,
    (char) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[char]!,
  );
}
/** Marks are between spoken segments, never consecutive or at the audio edges. */
export function buildSsml(segments: readonly string[]) {
  return `<speak>${segments.map((text, i) => `${i ? `<break time="200ms"/><mark name="s${i}"/>` : ""}${xml(text)}`).join("")}</speak>`;
}
export function speechRequestBytes(segments: readonly string[]) {
  return new TextEncoder().encode(buildSsml(segments)).length;
}
export function speechBatches(segments: readonly string[]) {
  const batches: string[][] = [];
  let batch: string[] = [];
  for (const text of segments) {
    if (speechRequestBytes([text]) > maximumSsmlBytes)
      throw new Error(
        "Un segmento è troppo lungo. Dividilo in più righe o frasi.",
      );
    if (
      batch.length &&
      (batch.length === 100 ||
        speechRequestBytes([...batch, text]) > maximumSsmlBytes)
    ) {
      batches.push(batch);
      batch = [];
    }
    batch.push(text);
  }
  if (batch.length) batches.push(batch);
  return batches;
}

/** Pricing counts SSML as well, except the mark elements. An estimate, not a billing meter. */
export function billableCharacters(segments: readonly string[]) {
  return Array.from(buildSsml(segments).replace(/<mark name="s\d+"\/>/gu, ""))
    .length;
}

/** Natural continuous reading: timepoints add no writing pauses or SSML breaks. */
export function buildContinuousSsml(units: readonly string[]) {
  return `<speak>${units.map((text, i) => `${i ? ` <mark name="s${i}"/>` : ""}${xml(text)}`).join("")}</speak>`;
}
