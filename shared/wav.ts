export interface SpeechSamples {
  samples: Int16Array<ArrayBuffer>;
  sampleRate: number;
}
export function decodeWav(buffer: ArrayBuffer): SpeechSamples {
  const view = new DataView(buffer);
  const ascii = (offset: number) =>
    String.fromCharCode(...new Uint8Array(buffer, offset, 4));
  if (buffer.byteLength < 44 || ascii(0) !== "RIFF" || ascii(8) !== "WAVE")
    throw new Error("Audio ricevuto non valido.");
  let sampleRate = 0;
  let samples: Int16Array<ArrayBuffer> | undefined;
  for (let offset = 12; offset + 8 <= buffer.byteLength; ) {
    const name = ascii(offset);
    const length = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (start + length > buffer.byteLength)
      throw new Error("Audio ricevuto incompleto.");
    if (name === "fmt ") {
      if (
        length < 16 ||
        view.getUint16(start, true) !== 1 ||
        view.getUint16(start + 2, true) !== 1 ||
        view.getUint16(start + 14, true) !== 16
      )
        throw new Error("Formato audio non supportato.");
      sampleRate = view.getUint32(start + 4, true);
    } else if (name === "data") {
      if (length % 2) throw new Error("Audio ricevuto non valido.");
      samples = new Int16Array(length / 2);
      for (let i = 0; i < samples.length; i++)
        samples[i] = view.getInt16(start + i * 2, true);
    }
    offset = start + length + (length % 2);
  }
  if (!samples?.length || sampleRate < 8000 || sampleRate > 96000)
    throw new Error("Audio ricevuto non valido.");
  return { samples, sampleRate };
}
