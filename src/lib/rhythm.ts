import { rhythmApproved, type DictationPronunciation } from "../../shared/rhythm";
import settings from "../../shared/dictation-settings.json";
export { type DictationPronunciation as Pronunciation } from "../../shared/rhythm";
export const rhythmPresets = {
  beginner: { label: "Principiante", description: "Pronuncia lenta e più tempo per scrivere", pronunciation: "slow", writePause: 5, grouping: "short" },
  intermediate: { label: "Intermedio", description: "Pronuncia moderata e pause più brevi", pronunciation: "moderate", writePause: 3, grouping: "medium" },
  advanced: { label: "Avanzato", description: "Pronuncia scorrevole e ritmo sostenuto", pronunciation: "brisk", writePause: 2, grouping: "long" },
} as const;
export type RhythmPreset = keyof typeof rhythmPresets;
export type RhythmGrouping = "short" | "medium" | "long";
export interface RhythmSettings {
  preset: RhythmPreset;
  pronunciation: DictationPronunciation;
  writePause: number;
  grouping: RhythmGrouping;
}
export function rhythmPreset(preset: RhythmPreset): RhythmSettings {
  const { pronunciation } = rhythmPresets[preset];
  const { writePause, grouping } = settings.presets[preset];
  return { preset, pronunciation, writePause, grouping: grouping as RhythmGrouping };
}
export function loadRhythm(value: unknown): RhythmSettings {
  if (!value || typeof value !== "object") return rhythmPreset("beginner");
  const stored = value as Partial<RhythmSettings>;
  const preset = stored.preset && Object.hasOwn(rhythmPresets, stored.preset) ? stored.preset : "beginner";
  const fallback = rhythmPreset(preset);
  const legacyPronunciation = (value as { pronunciation?: unknown }).pronunciation;
  return {
    preset,
    pronunciation: legacyPronunciation === "natural" ? "brisk" : ["slow", "moderate", "brisk"].includes(stored.pronunciation ?? "") ? stored.pronunciation! : fallback.pronunciation,
    grouping: ["short", "medium", "long"].includes(stored.grouping ?? "") ? stored.grouping! : fallback.grouping,
    writePause: typeof stored.writePause === "number" && Number.isFinite(stored.writePause) && stored.writePause >= 1 && stored.writePause <= 8 && Number.isInteger(stored.writePause * 2) ? stored.writePause : fallback.writePause,
  };
}
export function customizedRhythm(value: RhythmSettings, text: boolean): boolean {
  const preset = rhythmPreset(value.preset);
  return value.pronunciation !== preset.pronunciation || value.writePause !== preset.writePause || text && value.grouping !== preset.grouping;
}
/** Preview is opt-in and is never enabled by a production build environment flag. */
export const rhythmAvailable = rhythmApproved || import.meta.env.DEV && import.meta.env.VITE_RHYTHM_PREVIEW === "1";
