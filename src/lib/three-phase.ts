import type { AudioCue, PreparedAudio } from "./prepared-audio";
import { encodeWav } from "./wav";
import type { SpeechSamples } from "./audio-speech";
import { wordCount } from "./library";
import { dictationParts } from "./punctuation";
import { wordKey as key } from "../../shared/word-key";
import { loadRhythm, type RhythmSettings } from "./rhythm";
import configuration from "../../shared/dictation-settings.json";
export const stageNames = {
  intro: "Prima lettura",
  group: "Dettato",
  review: "Rilettura finale",
};
export interface PhaseMaterial {
  readings?: Map<string, SpeechSamples>;
  speech: Map<string, SpeechSamples>;
  punctuation?: Map<string, SpeechSamples>;
  full?: SpeechSamples;
  marks?: number[];
}
/** A single native stream, always at its recorded speed. No playback timers or DSP. */
export function composePhases(
  groups: readonly string[],
  material: PhaseMaterial,
  locale: string,
  signal: AbortSignal,
  rhythm?: RhythmSettings,
  options = configuration,
): PreparedAudio {
  const validated = rhythm && loadRhythm(rhythm);
  if (rhythm && validated && (Object.keys(validated) as (keyof RhythmSettings)[]).some((key) => validated[key] !== rhythm[key]))
    throw new Error("Impostazioni del ritmo non valide.");
  const writePause = rhythm?.writePause ?? 8;
  if (!groups.length || groups.length > 1000)
    throw new Error("Seleziona un contenuto più breve.");
  const rate =
    material.full?.sampleRate ??
    material.speech.values().next().value?.sampleRate ??
    24000;
  if (!Number.isInteger(rate) || rate < 8000 || rate > 96000)
    throw new Error("Formato audio non valido.");
  const parts: Int16Array<ArrayBuffer>[] = [],
    cues: AudioCue[] = [];
  const steps: NonNullable<PreparedAudio["steps"]> = [],
    stages: NonNullable<PreparedAudio["stages"]> = [];
  let frames = 0,
    step = 0;
  const get = (text: string, punctuation = false, natural = false) => {
    const pcm = (punctuation ? material.punctuation : natural ? material.readings ?? material.speech : material.speech)?.get(
      key(text),
    );
    if (!pcm || pcm.sampleRate !== rate || !pcm.samples.length)
      throw new Error("Audio predefinito non disponibile.");
    return pcm.samples;
  };
  const append = (
    samples: Int16Array<ArrayBuffer>,
    role: NonNullable<AudioCue["role"]>,
    index: number,
    kind: NonNullable<AudioCue["kind"]>,
  ) => {
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    if ((frames + samples.length) / rate > options.maximumMinutes * 60)
      throw new Error(
        `Il dettato supera ${options.maximumMinutes} minuti. Seleziona meno parole o un testo più breve.`,
      );
    if (!samples.length) return;
    const start = frames / rate;
    frames += samples.length;
    parts.push(samples);
    cues.push({
      start,
      end: frames / rate,
      index,
      reading: 1,
      waitKind: "write",
      phase:
        kind === "speech" || kind === "punctuation" ? "speaking" : "waiting",
      kind,
      role,
      step,
    });
  };
  const silence = (
    seconds: number,
    role: NonNullable<AudioCue["role"]>,
    index = 0,
  ) =>
    append(new Int16Array(Math.round(seconds * rate)), role, index, "silence");
  const tone = (end: boolean, role: NonNullable<AudioCue["role"]>) => {
    if (!options.signals) return;
    const samples = Int16Array.from(
      { length: Math.round(rate * 0.3) },
      (_, i) => {
        const t = i / rate,
          envelope = Math.min(1, t / 0.025, (0.3 - t) / 0.05);
        return Math.round(
          4500 * envelope * Math.sin(2 * Math.PI * (end ? 440 : 660) * t),
        );
      },
    );
    append(samples, role, 0, "signal");
  };
  const roles = (["intro", "group", "review"] as const).filter((role) => role === "group" || (role === "intro" ? options.initialReading : options.finalReading));
  for (const role of roles) {
    const stageStart = frames / rate;
    step = steps.length;
    steps.push({ start: stageStart, role, index: 0 });
    tone(false, role);
    if (role !== "group" && material.full) {
      const start = frames / rate,
        pcm = material.full;
      const marks = material.marks;
      if (
        !marks ||
        marks.length !== groups.length ||
        marks[0] !== 0 ||
        marks.some(
          (m, i) =>
            !Number.isFinite(m) ||
            m < 0 ||
            (i > 0 && m <= marks[i - 1]) ||
            m >= pcm.samples.length / rate,
        )
      )
        throw new Error("Riferimenti audio non validi.");
      append(pcm.samples, role, 0, "speech");
      cues.pop();
      for (let i = 0; i < groups.length; i++)
        cues.push({
          start: start + marks[i],
          end: start + (marks[i + 1] ?? pcm.samples.length / rate),
          index: i,
          reading: 1,
          waitKind: "write",
          phase: "speaking",
          kind: "speech",
          role,
          step,
        });
    } else {
      for (const [index, text] of groups.entries()) {
        if (role === "group" && index > 0) {
          step = steps.length;
          steps.push({ start: frames / rate, role, index });
        }
        const repetitions = role === "group" ? options.repetitions : 1;
        for (let repetition = 0; repetition < repetitions; repetition++) {
        if (repetition) silence(options.repeatPause, role, index);
        if (role === "group" && material.full) {
          for (const part of dictationParts(text, locale)) {
            if (part.kind === "punctuation" && !options.spokenPunctuation) continue;
            if (part.kind === "punctuation") silence(options.punctuationPause, role, index);
            append(
              get(part.text, part.kind === "punctuation"),
              role,
              index,
              part.kind,
            );
            if (part.kind === "punctuation") silence(options.punctuationPause, role, index);
          }
        } else append(get(text, false, role !== "group"), role, index, "speech");
        if (role === "group")
          silence(writePause * (rhythm || material.full ? wordCount(text) : 1), role, index);
        else if (index < groups.length - 1) silence(options.listReadingPause, role, index);
        }
      }
    }
    tone(true, role);
    if (role !== roles.at(-1)) silence(options.stagePause, role, groups.length - 1);
    stages.push({ role, start: stageStart, end: frames / rate });
  }
  return {
    blob: encodeWav(parts, rate),
    cues,
    steps,
    stages,
    total: groups.length,
    duration: frames / rate,
    playbackRate: 1,
  };
}
