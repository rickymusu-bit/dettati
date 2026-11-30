import policy from "../content/editorial-policy.json";
export { policy as editorialPolicy };
interface Candidate {
  id: string;
  genre: string;
  form: string;
  selectionReview?: {
    continuousProse: boolean;
    contemporaryLanguage: boolean;
    unusualProperNames: boolean;
    directSpeech: string;
    notes: string;
  };
}
/** Semantic suitability requires a recorded source review, not a genre-only guess. */
export function validateEditorialSelection(texts: readonly Candidate[]) {
  for (const text of texts) {
    const review = text.selectionReview;
    if (
      /poesi|teatr|versi|dramma|copione/iu.test(`${text.genre} ${text.form}`) ||
      !review ||
      policy.requiredReview.some((field) => !(field in review)) ||
      review.continuousProse !== true ||
      review.contemporaryLanguage !== true ||
      review.unusualProperNames !== false ||
      !["none", "brief-simple"].includes(review.directSpeech) ||
      !review.notes.trim()
    )
      throw new Error(
        `Revisione editoriale non conforme: ${text.id}. Leggere docs/selezione-testi.md.`,
      );
  }
}
