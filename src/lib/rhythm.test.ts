import { expect, it } from "vitest";
import { customizedRhythm, loadRhythm, rhythmPreset } from "./rhythm";
import { reviewedRhythm, rateFor, rhythmProfiles, pronunciations, readingFor, readingOffset } from "../../shared/rhythm";
import { library, rhythmicGroups, groupBoundaries } from "./library";
import { recordingKey } from "./predefined-material";
import voices from "../../shared/tts-voices.json";

it("uses beginner for new or legacy preferences and validates independent customization", () => {
  expect(loadRhythm(undefined)).toEqual(rhythmPreset("beginner"));
  expect(loadRhythm({ preset: "intermediate", writePause: 3.5, pronunciation: "natural", grouping: "short" })).toEqual({ preset: "intermediate", writePause: 3.5, pronunciation: "brisk", grouping: "short" });
  for (const writePause of [0, 8.5, NaN, Infinity, 2.25, "3"])
    expect(loadRhythm({ preset: "advanced", writePause }).writePause).toBe(2);
  expect(loadRhythm({ preset: "__proto__", grouping: "missing" })).toEqual(rhythmPreset("beginner"));
  expect(customizedRhythm(rhythmPreset("beginner"), true)).toBe(false);
  expect(customizedRhythm({ ...rhythmPreset("beginner"), grouping: "long" }, false)).toBe(false);
  expect(customizedRhythm({ ...rhythmPreset("beginner"), writePause: 4 }, false)).toBe(true);
});
it("preserves the exact text and natural timepoint boundaries for every grouping", () => {
  for (const text of library) {
    const lengths = [];
    for (const grouping of ["short", "medium", "long"] as const) {
      const groups = rhythmicGroups(text, grouping);
      expect(groups.join(" ")).toBe(text.text);
      expect(groupBoundaries(text, groups).at(-1)).toBe(text.units.length);
      lengths.push(groups.length);
    }
    expect(lengths[0]).toBeGreaterThanOrEqual(lengths[1]);
    expect(lengths[1]).toBeGreaterThanOrEqual(lengths[2]);
  }
});
it("keeps natural recording keys compatible and isolates calibrated variants for all voices", () => {
  for (const voice of voices) {
    expect(recordingKey(voice.id, "Monday")).toBe(JSON.stringify([voice.id, "Monday"]));
    const keys = pronunciations.map((p) => recordingKey(voice.id, "Monday", p));
    expect(new Set(keys).size).toBe(6);
    expect(["slow", "moderate", "brisk"].map((p) => rateFor(voice.id, p as "slow"))).toEqual([0.6, 0.75, 0.9]);
    expect(["slow", "moderate", "brisk"].map((p) => rateFor(voice.id, readingFor(p as "slow")))).toEqual([0.7, 0.85, 1]);
    expect(rateFor(voice.id, "natural")).toBe(1);
    expect(rhythmProfiles[voice.id]).toBeTruthy();
  }
  expect(() => rateFor("unknown", "slow")).toThrow();
});
it("requires a documented review matching the current per-voice calibration", () => {
  const profile = rhythmProfiles[voices[0].id];
  const previous = { ...profile };
  try {
    profile.review = null;
    expect(reviewedRhythm(voices[0].id)).toBe(false);
    profile.review = { reviewer: "Reviewer", date: "2026-11-30", report: "docs/ritmo.md", slow: profile.slow, moderate: profile.moderate, brisk: profile.brisk, natural: profile.natural, readingOffset };
    expect(reviewedRhythm(voices[0].id)).toBe(true);
    profile.slow = 0.8;
    expect(reviewedRhythm(voices[0].id)).toBe(false);
  } finally { Object.assign(profile, previous); }
});
