export interface TempoPipe {
  tempo: number;
  pitch: number;
  stretch: {
    setParameters: (
      sampleRate: number,
      sequence: number,
      seek: number,
      overlap: number,
    ) => void;
  };
}
export interface SoundTouchModule {
  SoundTouch: new () => TempoPipe;
  SimpleFilter: new (
    source: {
      extract: (
        target: Float32Array,
        count: number,
        position: number,
      ) => number;
    },
    pipe: TempoPipe,
  ) => { extract: (output: Float32Array, count: number) => number };
}
/** Offline, pitch-preserving DSP. Padding drains the overlap buffer, not the speech. */
export function stretchSamples(
  samples: Int16Array<ArrayBuffer>,
  sampleRate: number,
  rate: number,
  module: SoundTouchModule,
): Int16Array<ArrayBuffer> {
  if (!Number.isFinite(rate) || rate < 0.5 || rate > 1.5 || !samples.length)
    throw new Error("Audio o velocità non validi.");
  if (rate === 1) return samples.slice();
  const pipe = new module.SoundTouch();
  pipe.tempo = rate;
  pipe.pitch = 1;
  pipe.stretch.setParameters(sampleRate, 0, 0, 8);
  const source = {
    extract(target: Float32Array, count: number, position: number) {
      const n = Math.max(
        0,
        Math.min(count, samples.length + sampleRate - position),
      );
      for (let i = 0; i < n; i++) {
        const v =
          position + i < samples.length ? samples[position + i] / 32768 : 0;
        target[2 * i] = target[2 * i + 1] = v;
      }
      return n;
    },
  };
  const filter = new module.SimpleFilter(source, pipe);
  const output = new Int16Array(Math.ceil(samples.length / rate));
  const block = new Float32Array(8192);
  let written = 0;
  while (written < output.length) {
    const n = filter.extract(block, Math.min(4096, output.length - written));
    if (!n) throw new Error("Impossibile regolare la velocità audio.");
    for (let i = 0; i < n; i++)
      output[written + i] = Math.max(
        -32768,
        Math.min(32767, Math.round((block[i * 2] + block[i * 2 + 1]) * 16384)),
      );
    written += n;
  }
  return output;
}
