import type { Mode } from "./segments";

export interface Preferences {
  mode: Mode;
  lang: string;
  voiceId: string;
  rate: number;
  repetitions: number;
  repeatPause: number;
  writePause: number;
  random: boolean;
}
export const defaults: Preferences = {
  mode: "list",
  lang: "",
  voiceId: "",
  rate: 0.75,
  repetitions: 2,
  repeatPause: 2,
  writePause: 8,
  random: false,
};
export const preferencesKey = "dettati.preferences.v1";

function bounded(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  integer = false,
): number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max &&
    (!integer || Number.isInteger(value))
    ? value
    : fallback;
}
export function loadPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(preferencesKey) ?? "null");
    if (!stored || typeof stored !== "object") return { ...defaults };
    return {
      mode: stored.mode === "text" ? "text" : "list",
      lang: typeof stored.lang === "string" ? stored.lang : "",
      voiceId: typeof stored.voiceId === "string" ? stored.voiceId : "",
      rate: bounded(stored.rate, 0.5, 1.5, defaults.rate),
      repetitions: bounded(
        stored.repetitions,
        1,
        3,
        defaults.repetitions,
        true,
      ),
      repeatPause: bounded(stored.repeatPause, 0, 30, defaults.repeatPause),
      writePause: bounded(stored.writePause, 0, 120, defaults.writePause),
      random: stored.random === true,
    };
  } catch {
    return { ...defaults };
  }
}
export function savePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(preferences));
  } catch {
    /* Private browsing or a full storage must not block the dictation. */
  }
}
