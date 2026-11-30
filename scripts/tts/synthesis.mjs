import voices from "../../shared/tts-voices.json" with { type: "json" };
import {
  buildSsml,
  buildContinuousSsml,
  maximumSsmlBytes,
  separatorSeconds,
  speechRequestBytes,
} from "../../shared/tts-request.ts";
import { decodeWav } from "../../shared/wav.ts";
export { buildSsml } from "../../shared/tts-request.ts";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function validateRequest(input) {
  const voice = voices.find((item) => item.id === input?.voice);
  if (
    !voice ||
    !Number.isFinite(input?.rate) ||
    input.rate < 0.5 ||
    input.rate > 1.5
  )
    throw new ApiError(400, "Voce o velocità non valida.");
  if (
    !Array.isArray(input.segments) ||
    !input.segments.length ||
    input.segments.length > 100 ||
    input.segments.some((item) => typeof item !== "string" || !item.trim()) ||
    new TextEncoder().encode(
      input.continuous
        ? buildContinuousSsml(input.segments)
        : buildSsml(input.segments),
    ).length > maximumSsmlBytes
  )
    throw new ApiError(
      400,
      "Testo troppo lungo. Riduci le parole o dividi il brano.",
    );
  return {
    voice,
    rate: input.rate,
    segments: input.segments,
    ...(input.continuous ? { continuous: true } : {}),
  };
}
const unavailable = () =>
  new ApiError(503, "Servizio vocale non disponibile. Riprova più tardi.");

/** Maintenance adapter: only the manual catalog generator receives the API key. */
export function createSynthesizer({
  apiKey,
  fetcher = fetch,
  timeoutMs = 60_000,
}) {
  if (!apiKey?.trim())
    throw new Error(
      "Configura GOOGLE_TTS_API_KEY nei segreti della generazione.",
    );
  return async (request, signal) => {
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const timeout = AbortSignal.timeout(timeoutMs);
    const combined = AbortSignal.any([signal, timeout]);
    try {
      const response = await fetcher(
        "https://texttospeech.googleapis.com/v1beta1/text:synthesize",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
          },
          body: JSON.stringify({
            input: {
              ssml: request.continuous
                ? buildContinuousSsml(request.segments)
                : buildSsml(request.segments),
            },
            voice: { name: request.voice.id, languageCode: request.voice.lang },
            audioConfig: {
              audioEncoding: "LINEAR16",
              sampleRateHertz: 24000,
              speakingRate: request.rate,
            },
            enableTimePointing: ["SSML_MARK"],
          }),
          signal: combined,
        },
      );
      if (!response.ok) {
        if (response.status === 429)
          throw new ApiError(429, "Quota vocale raggiunta. Riprova più tardi.");
        throw unavailable();
      }
      const result = await response.json();
      if (
        typeof result?.audioContent !== "string" ||
        !result.audioContent.length ||
        result.audioContent.length > 60_000_000
      )
        throw unavailable();
      const bytes = Buffer.from(result.audioContent, "base64");
      const pcm = decodeWav(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ),
      );
      const duration = pcm.samples.length / pcm.sampleRate;
      const marks = new Map(
        (Array.isArray(result.timepoints) ? result.timepoints : []).map(
          (mark) => [mark.markName, mark.timeSeconds],
        ),
      );
      const boundaries = request.segments.map((_, i) => ({
        start: i === 0 ? 0 : marks.get(`s${i}`),
        end:
          i === request.segments.length - 1
            ? duration
            : marks.get(`s${i + 1}`) -
              (request.continuous ? 0 : separatorSeconds),
      }));
      if (
        boundaries.some(
          ({ start, end }) =>
            !Number.isFinite(start) ||
            !Number.isFinite(end) ||
            start < 0 ||
            end <= start ||
            end > duration,
        )
      )
        throw new ApiError(503, "Impossibile preparare il dettato. Riprova.");
      return { audio: result.audioContent, boundaries };
    } catch (error) {
      if (signal.aborted) throw new DOMException("Annullato", "AbortError");
      if (timeout.aborted)
        throw new ApiError(504, "Il servizio vocale non risponde. Riprova.");
      throw error instanceof ApiError ? error : unavailable();
    }
  };
}
