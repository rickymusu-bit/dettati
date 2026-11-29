import { decodeWav } from "./wav";

/** Shared by the runtime client and the one-off catalog generator. */
export function decodeSynthesisResult(
  result: { audio: string; boundaries: { start: number; end: number }[] },
  count: number,
) {
  if (
    typeof result?.audio !== "string" ||
    result.audio.length > 60_000_000 ||
    !Array.isArray(result.boundaries) ||
    result.boundaries.length !== count
  )
    throw new Error("Audio ricevuto non valido.");
  const binary = atob(result.audio);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const pcm = decodeWav(bytes.buffer);
  return result.boundaries.map((boundary) => {
    const { start, end } = boundary ?? {};
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start ||
      end > pcm.samples.length / pcm.sampleRate + 0.01
    )
      throw new Error("Tempi dell’audio non validi. Riprova.");
    const samples = pcm.samples.slice(
      Math.round(start * pcm.sampleRate),
      Math.min(pcm.samples.length, Math.round(end * pcm.sampleRate)),
    );
    if (!samples.length) throw new Error("Audio ricevuto vuoto. Riprova.");
    return { sampleRate: pcm.sampleRate, samples };
  });
}
