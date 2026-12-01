import data from "./rhythm-voices.json";
import voices from "./tts-voices.json";
import settings from "./dictation-settings.json";

export const dictationPronunciations = ["slow", "moderate", "brisk"] as const;
export const readingPronunciations = ["reading-slow", "reading-moderate", "reading-brisk"] as const;
export const pronunciations = [...dictationPronunciations, ...readingPronunciations, "natural"] as const;
export const readingOffset = settings.readingOffset;
export type Pronunciation = (typeof pronunciations)[number];
export type DictationPronunciation = (typeof dictationPronunciations)[number];
export function readingFor(pronunciation: DictationPronunciation, voice = voices[0].id): (typeof readingPronunciations)[number] | "natural" {
  return rateFor(voice, `reading-${pronunciation}`) === 1 ? "natural" : `reading-${pronunciation}`;
}
export interface VoiceRhythmProfile {
  slow: number; moderate: number; brisk: number; natural: number;
  review: null | { reviewer: string; date: string; report: string; slow: number; moderate: number; brisk: number; natural: number; readingOffset: number };
}
export const rhythmProfiles = data as Record<string, VoiceRhythmProfile>;
export function rateFor(voice: string, pronunciation: Pronunciation): number {
  if (pronunciation.startsWith("reading-"))
    return Math.round((rateFor(voice, pronunciation.slice(8) as DictationPronunciation) + readingOffset) * 10000) / 10000;
  const rate = rhythmProfiles[voice]?.[pronunciation as keyof Pick<VoiceRhythmProfile, "slow" | "moderate" | "brisk" | "natural">];
  if (!Number.isFinite(rate) || rate < 0.5 || rate > 1.5 || pronunciation === "natural" && rate !== 1)
    throw new Error("Variante di pronuncia non disponibile.");
  return rate;
}
export function reviewedRhythm(voice: string): boolean {
  const profile = rhythmProfiles[voice], review = profile?.review;
  return Boolean(review?.reviewer && /^\d{4}-\d{2}-\d{2}$/.test(review.date) && review.report &&
    review.readingOffset === readingOffset &&
    [...dictationPronunciations, "natural" as const].every((id) => review[id] === profile[id]));
}
export const rhythmApproved = voices.every((voice) => reviewedRhythm(voice.id));
