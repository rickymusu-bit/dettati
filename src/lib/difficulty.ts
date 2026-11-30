/** Playback difficulty is independent of the language level of a work. */
export const difficulties = [
  {
    id: "beginner",
    name: "Principiante",
    rate: 0.75,
    repetitions: 3,
    repeatPause: 3,
    writePause: 12,
  },
  {
    id: "intermediate",
    name: "Intermedio",
    rate: 0.9,
    repetitions: 2,
    repeatPause: 2,
    writePause: 8,
  },
  {
    id: "advanced",
    name: "Avanzato",
    rate: 1,
    repetitions: 2,
    repeatPause: 1,
    writePause: 5,
  },
  {
    id: "expert",
    name: "Esperto",
    rate: 1.15,
    repetitions: 1,
    repeatPause: 0,
    writePause: 3,
  },
] as const;
export type Difficulty = (typeof difficulties)[number]["id"];
export const isDifficulty = (value: unknown): value is Difficulty =>
  difficulties.some((d) => d.id === value);
export function difficultyPreset(id: Difficulty) {
  const { rate, repetitions, repeatPause, writePause } = difficulties.find(
    (d) => d.id === id,
  )!;
  return {
    difficulty: id,
    rate,
    repetitions,
    repeatPause,
    writePause,
    grouping: id,
    initialReading: true,
    finalReading: true,
    fullReadingRate: 1,
    spokenPunctuation: false,
  };
}
