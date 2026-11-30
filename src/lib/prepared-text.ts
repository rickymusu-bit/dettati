import { encodeWav, type AudioCue, type PreparedAudio } from "./prepared-audio";
import { punctuated, wordCount, type LibraryText } from "./library";
import type { SessionSettings } from "./session";
import type { SpeechSamples } from "./audio-speech";
export interface TextMaterial {
  full: SpeechSamples;
  marks: number[];
  groups: Map<string, SpeechSamples>;
}
export function textPauseSeconds(
  groups: readonly string[],
  settings: SessionSettings,
) {
  return groups.reduce(
    (sum, g) =>
      sum +
      settings.writePause * wordCount(g) +
      Math.max(0, settings.repetitions - 1) * settings.repeatPause,
    0,
  );
}
export function textDuration(
  groups: readonly string[],
  material: TextMaterial,
  settings: SessionSettings,
) {
  const fullSeconds =
    Math.ceil(material.full.samples.length / (settings.fullReadingRate ?? 1)) /
    material.full.sampleRate;
  const fullCount =
    Number(settings.initialReading !== false) +
    Number(settings.finalReading !== false);
  return (
    textPauseSeconds(groups, settings) +
    fullCount * fullSeconds +
    groups.reduce((sum, g) => {
      const pcm = material.groups.get(
        settings.spokenPunctuation ? punctuated(g, settings.voice.lang) : g,
      );
      if (!pcm) throw new Error("Audio predefinito non disponibile.");
      return (
        sum +
        (settings.repetitions * Math.ceil(pcm.samples.length / settings.rate)) /
          pcm.sampleRate
      );
    }, 0)
  );
}
export function groupBoundaries(text: LibraryText, groups: readonly string[]) {
  const boundaries = [0];
  let unit = 0;
  for (const group of groups) {
    let consumed = "";
    while (unit < text.units.length && consumed.length < group.length)
      consumed += (consumed ? " " : "") + text.units[unit++];
    if (consumed !== group)
      throw new Error("Gruppi non allineati al testo originale.");
    boundaries.push(unit);
  }
  if (unit !== text.units.length) throw new Error("Testo incompleto.");
  return boundaries;
}
/** Exactly one native stream: full reading, repeated groups, full review. */
export async function prepareTextAudio(
  text: LibraryText,
  groups: readonly string[],
  material: TextMaterial,
  settings: SessionSettings,
  signal: AbortSignal,
  stretch: (pcm: SpeechSamples, rate: number) => Promise<SpeechSamples>,
): Promise<PreparedAudio> {
  if (groups.length > 1000 || textDuration(groups, material, settings) > 1200)
    throw new Error(
      "Il dettato supera 20 minuti. Riduci le pause o scegli un testo più breve.",
    );
  const rate = material.full.sampleRate;
  const parts: Int16Array<ArrayBuffer>[] = [];
  const cues: AudioCue[] = [];
  const steps: NonNullable<PreparedAudio["steps"]> = [];
  let frames = 0;
  const add = (
    pcm: SpeechSamples,
    role: AudioCue["role"],
    index: number,
    reading: number,
    step: number,
    phase: AudioCue["phase"] = "speaking",
    waitKind: AudioCue["waitKind"] = "write",
  ) => {
    if (pcm.sampleRate !== rate || !pcm.samples.length)
      throw new Error("Audio non valido.");
    const start = frames / rate;
    frames += pcm.samples.length;
    if (frames / rate > 1200)
      throw new Error(
        "Il dettato supera 20 minuti. Riduci le pause o scegli un testo più breve.",
      );
    parts.push(pcm.samples);
    cues.push({
      start,
      end: frames / rate,
      role,
      index,
      reading,
      step,
      phase,
      waitKind,
    });
  };
  const full = async (role: "intro" | "review") => {
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const pcm = await stretch(material.full, settings.fullReadingRate ?? 1);
    const factor = material.full.samples.length / pcm.samples.length;
    const offset = frames / rate;
    const step = steps.length;
    steps.push({ start: offset, role, index: 0 });
    // All selected boundaries originate in the finest editorial units.
    const boundaries = groupBoundaries(text, groups);
    for (let i = 0; i < groups.length; i++) {
      const start = material.marks[boundaries[i]] / factor;
      const end =
        i === groups.length - 1
          ? pcm.samples.length / rate
          : material.marks[boundaries[i + 1]] / factor;
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
        throw new Error("Riferimenti audio non validi.");
      cues.push({
        phase: "speaking",
        start: offset + start,
        end: offset + end,
        index: i,
        reading: 1,
        waitKind: "write",
        role,
        step,
      });
    }
    frames += pcm.samples.length;
    if (frames / rate > 1200)
      throw new Error(
        "Il dettato supera 20 minuti. Riduci le pause o scegli un testo più breve.",
      );
    parts.push(pcm.samples);
  };
  if (settings.initialReading !== false) await full("intro");
  for (const [index, group] of groups.entries()) {
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const raw = material.groups.get(
      settings.spokenPunctuation ? punctuated(group, text.language) : group,
    );
    if (!raw) throw new Error("Audio predefinito non disponibile.");
    const pcm = await stretch(raw, settings.rate);
    const step = steps.length;
    steps.push({ start: frames / rate, role: "group", index });
    for (let reading = 1; reading <= settings.repetitions; reading++) {
      add(pcm, "group", index, reading, step);
      const kind = reading < settings.repetitions ? "repeat" : "write";
      const seconds =
        kind === "repeat"
          ? settings.repeatPause
          : settings.writePause * wordCount(group);
      if (frames / rate + seconds > 1200)
        throw new Error(
          "Il dettato supera 20 minuti. Riduci le pause o scegli un testo più breve.",
        );
      if (seconds > 0)
        add(
          {
            sampleRate: rate,
            samples: new Int16Array(Math.round(rate * seconds)),
          },
          "group",
          index,
          reading,
          step,
          "waiting",
          kind,
        );
    }
  }
  if (settings.finalReading !== false) await full("review");
  if (signal.aborted) throw new DOMException("Annullato", "AbortError");
  return {
    blob: encodeWav(parts, rate),
    duration: frames / rate,
    total: groups.length,
    cues,
    steps,
    playbackRate: 1,
  };
}
