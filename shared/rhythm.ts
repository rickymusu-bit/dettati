import data from "./rhythm-voices.json";
import voices from "./tts-voices.json";

export const pronunciations = ["slow", "moderate", "natural"] as const;
export type Pronunciation = (typeof pronunciations)[number];
export interface VoiceRhythmProfile {
  slow: number; moderate: number; natural: number;
  review: null | { reviewer: string; date: string; report: string; slow: number; moderate: number; natural: number };
}
export const rhythmProfiles = data as Record<string, VoiceRhythmProfile>;
export function rateFor(voice: string, pronunciation: Pronunciation): number {
  const rate = rhythmProfiles[voice]?.[pronunciation];
  if (!Number.isFinite(rate) || rate < 0.5 || rate > 1.5 || pronunciation === "natural" && rate !== 1)
    throw new Error("Variante di pronuncia non disponibile.");
  return rate;
}
export function reviewedRhythm(voice: string): boolean {
  const profile = rhythmProfiles[voice], review = profile?.review;
  return Boolean(review?.reviewer && /^\d{4}-\d{2}-\d{2}$/.test(review.date) && review.report &&
    pronunciations.every((id) => review[id] === profile[id]));
}
export const rhythmApproved = voices.every((voice) => reviewedRhythm(voice.id));
