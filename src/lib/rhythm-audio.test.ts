// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { composePhases } from "./three-phase";
import { rhythmPreset } from "./rhythm";
import { RecordedSpeechEngine } from "./recorded-speech";
import { StaticAudioCatalog } from "./static-audio";
import { recordingKey, predefinedSegments } from "./predefined-material";
import { encodeWav } from "./prepared-audio";
import voices from "../../shared/tts-voices.json";
import configuration from "../../shared/dictation-settings.json";
import { library, rhythmicGroups } from "./library";
import { dictationParts } from "./punctuation";
import { prepareAudio } from "./prepared-audio";
import type { RenderSpeech } from "./audio-speech";
const signal = () => new AbortController().signal;
const pcm = (seconds: number) => ({ sampleRate: 8000, samples: new Int16Array(seconds * 8000).fill(1200) });
afterEach(() => vi.unstubAllGlobals());
it("renders each distinct list item once even through the injected-engine fallback", async () => {
  const render = vi.fn<RenderSpeech>(async () => pcm(1));
  for (const preset of ["beginner", "intermediate", "advanced"] as const) {
    const clip = await prepareAudio(render, ["one two", "one two"], { voice: voices[0], rate: 1, writePause: 8, repeatPause: 0, repetitions: 1, rhythm: rhythmPreset(preset) }, signal(), () => {});
    expect(clip.cues.filter(cue => cue.kind === "speech").every(cue => Math.abs(cue.end - cue.start - 1) < 0.0001)).toBe(true);
  }
  expect(render).toHaveBeenCalledTimes(3);
  expect(render.mock.calls.map(call => call[2])).toEqual([0.6, 0.75, 0.9]);
});
it.each(voices)("loads the full reading and its own timepoints at the dictation rate for $id", async voice => {
  const text = library.find(text => text.language === voice.lang)!;
  const opposite = voices.find(item => item.lang === voice.lang && item.id !== voice.id)!;
  const clips: Record<string, string> = {}, marks: Record<string, number[]> = {};
  const files = ["b", "c", "d"].map(letter => letter.repeat(64) + ".wav");
  const fragment = "e".repeat(64) + ".wav";
  const durations = [3, 2, 1.5];
  const bytes = new Map<string, ArrayBuffer>();
  bytes.set(fragment, await encodeWav([pcm(0.5).samples], 8000).arrayBuffer());
  for (const [i, preset] of (["beginner", "intermediate", "advanced"] as const).entries()) {
    const rhythm = rhythmPreset(preset);
    const key = recordingKey(voice.id, text.text, rhythm.pronunciation);
    clips[key] = files[i]; marks[key] = text.units.map((_, unit) => durations[i] * unit / text.units.length);
    bytes.set(files[i], await encodeWav([pcm(durations[i]).samples], 8000).arrayBuffer());
    for (const group of rhythmicGroups(text, rhythm.grouping)) for (const part of dictationParts(group, voice.lang))
      clips[recordingKey(part.kind === "punctuation" ? opposite.id : voice.id, part.text, rhythm.pronunciation)] = fragment;
  }
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const file = [...bytes.keys()].find(file => url.endsWith(file));
    if (!file) throw new Error("Unexpected recording: " + url);
    return new Response(bytes.get(file));
  }));
  const engine = new RecordedSpeechEngine(new StaticAudioCatalog({ version: 1, clips, marks }));
  for (const [i, preset] of (["beginner", "intermediate", "advanced"] as const).entries()) {
    const rhythm = rhythmPreset(preset);
    const clip = await engine.prepare(rhythmicGroups(text, rhythm.grouping), { voice, textId: text.id, rate: 1, writePause: 8, repeatPause: 0, repetitions: 1, rhythm }, signal(), () => {});
    for (const role of ["intro", "review"] as const)
      expect(clip.cues.filter(cue => cue.role === role && cue.kind === "speech").reduce((seconds, cue) => seconds + cue.end - cue.start, 0)).toBeCloseTo(durations[i], 4);
  }
});
it("applies administrator phase switches, repetitions and duration limits to the actual stream", () => {
  const settings = { ...configuration, initialReading: false, finalReading: false, signals: false, repetitions: 2, repeatPause: 1 };
  const clip = composePhases(["one"], { speech: new Map([["one", pcm(1)]]) }, "en-GB", signal(), rhythmPreset("advanced"), settings);
  expect(clip.stages?.map((stage) => stage.role)).toEqual(["group"]);
  expect(clip.cues.filter((cue) => cue.kind === "speech")).toHaveLength(2);
  expect(clip.duration).toBe(7);
  expect(() => composePhases(["one"], { speech: new Map([["one", pcm(60)]]) }, "en-GB", signal(), rhythmPreset("advanced"), { ...settings, maximumMinutes: 1 })).toThrow();
});
it("gives four words twelve seconds of writing regardless of pronunciation duration", () => {
  const groups = ["one two three four."];
  const settings = rhythmPreset("intermediate");
  for (const duration of [1, 3]) {
    const clip = composePhases(groups, {
      speech: new Map([["one two three four", pcm(duration)]]),
      punctuation: new Map([["full stop", pcm(1)]]), full: pcm(2), marks: [0],
    }, "en-GB", signal(), settings);
    const waiting = clip.cues.filter((cue) => cue.role === "group" && cue.kind === "silence").map((cue) => cue.end - cue.start);
    expect(waiting.some((duration) => Math.abs(duration - 12) < 1 / 8000)).toBe(true);
    for (const cue of clip.cues.filter((cue) => cue.role !== "group" && cue.kind === "speech")) expect(cue.end - cue.start).toBeCloseTo(2, 5);
    expect(clip.playbackRate).toBe(1);
  }
});
it("changes silence without changing speech and counts actual words in list expressions", () => {
  const speech = new Map([["one two", pcm(1)]]);
  for (const pause of [1, 3.5, 8]) {
    const clip = composePhases(["one two"], { speech }, "en-GB", signal(), { ...rhythmPreset("beginner"), writePause: pause });
    for (const cue of clip.cues.filter((cue) => cue.kind === "speech")) expect(cue.end - cue.start).toBeCloseTo(1, 5);
    expect(clip.cues.some((cue) => cue.role === "group" && cue.kind === "silence" && Math.abs(cue.end - cue.start - pause * 2) < 1 / 8000)).toBe(true);
  }
  expect(() => composePhases(["one two"], { speech }, "en-GB", signal(), { ...rhythmPreset("beginner"), writePause: NaN })).toThrow("non valide");
});
it("includes both full readings in the twenty minute limit and never truncates", () => {
  expect(() => composePhases(["one"], { speech: new Map([["one", pcm(1)]]), full: pcm(600), marks: [0] }, "en-GB", signal(), rhythmPreset("advanced"))).toThrow("20 minuti");
});
it.each(voices)("reuses each dictation clip for both readings without extra downloads for $id", async (voice) => {
  const text = predefinedSegments(voice.lang)[0];
  const files = { natural: "a".repeat(64) + ".wav", slow: "b".repeat(64) + ".wav", moderate: "c".repeat(64) + ".wav", brisk: "d".repeat(64) + ".wav" };
  const lengths = { natural: 1, slow: 3, moderate: 2, brisk: 1.5 };
  const bytes = Object.fromEntries(await Promise.all(Object.entries(lengths).map(async ([id, length]) => [id, await encodeWav([pcm(length).samples], 8000).arrayBuffer()])));
  const fetcher = vi.fn(async (url: string) => new Response(bytes[Object.keys(files).find((id) => url.endsWith(files[id as keyof typeof files]))!]));
  vi.stubGlobal("fetch", fetcher);
  const engine = new RecordedSpeechEngine(new StaticAudioCatalog({ version: 1, clips: Object.fromEntries(Object.entries(files).map(([id, file]) => [recordingKey(voice.id, text, id as keyof typeof files), file])) }));
  for (const preset of ["beginner", "intermediate", "advanced"] as const) {
    const rhythm = rhythmPreset(preset);
    const clip = await engine.prepare([text], { voice, rate: 1, writePause: 8, repeatPause: 0, repetitions: 1, rhythm }, signal(), () => {});
    const speech = clip.cues.filter((cue) => cue.kind === "speech");
    const dictation = speech.filter((cue) => cue.role === "group");
    expect(dictation).toHaveLength(1);
    expect(dictation[0].end - dictation[0].start).toBeCloseTo(lengths[rhythm.pronunciation], 5);
    const readingDuration = lengths[rhythm.pronunciation];
    expect(speech.filter((cue) => cue.role !== "group").every((cue) => Math.abs(cue.end - cue.start - readingDuration) < 0.0001)).toBe(true);
    expect(clip.playbackRate).toBe(1);
  }
  expect(fetcher).toHaveBeenCalledTimes(3);
});
