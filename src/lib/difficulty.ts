/** These IDs identify legacy editorial groupings, not playback speed. */
export const difficulties = [
  { id: "beginner" },
  { id: "intermediate" },
  { id: "advanced" },
  { id: "expert" },
] as const;
export type Difficulty = (typeof difficulties)[number]["id"];
export const fixedPlayback = {
  difficulty: "beginner" as const,
  grouping: "beginner" as const,
  rate: 1,
  repetitions: 1,
  repeatPause: 0,
  writePause: 8,
  initialReading: true,
  finalReading: true,
  fullReadingRate: 1,
  spokenPunctuation: true,
};
