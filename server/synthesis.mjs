import * as sdk from "microsoft-cognitiveservices-speech-sdk";
import voices from "../shared/azure-voices.json" with { type: "json" };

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
    input.segments.some(
      (item) => typeof item !== "string" || !item.trim() || item.length > 2000,
    ) ||
    input.segments.reduce((sum, item) => sum + item.length, 0) > 6000
  )
    throw new ApiError(
      400,
      "Testo troppo lungo. Riduci le parole o dividi il brano.",
    );
  return { voice, rate: input.rate, segments: input.segments };
}
function xml(text) {
  return text.replace(
    /[<>&"']/g,
    (char) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[char],
  );
}
export function buildSsml({ voice, rate, segments }) {
  const relative = Math.round((rate - 1) * 100);
  const words = segments
    .map(
      (text, index) =>
        `<bookmark mark="s${index}"/>${xml(text)}<bookmark mark="e${index}"/><break time="100ms"/>`,
    )
    .join("");
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${voice.lang}"><voice name="${voice.id}"><prosody rate="${relative >= 0 ? "+" : ""}${relative}%">${words}</prosody></voice></speak>`;
}

/** One Azure call for a batch of distinct segments; client-side repetitions cost no extra characters. */
export function createSynthesizer({ key, region, speechSdk = sdk }) {
  return async (request, signal) => {
    if (signal.aborted) throw new DOMException("Annullato", "AbortError");
    const config = speechSdk.SpeechConfig.fromSubscription(key, region);
    config.speechSynthesisOutputFormat =
      speechSdk.SpeechSynthesisOutputFormat.Riff24Khz16BitMonoPcm;
    const synthesizer = new speechSdk.SpeechSynthesizer(config, null);
    const marks = new Map();
    synthesizer.bookmarkReached = (_, event) =>
      marks.set(event.text, event.audioOffset / 10_000_000);
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error, output) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        synthesizer.close();
        if (error) reject(error);
        else resolve(output);
      };
      const abort = () => finish(new DOMException("Annullato", "AbortError"));
      const timer = setTimeout(
        () =>
          finish(
            new ApiError(504, "Il servizio vocale non risponde. Riprova."),
          ),
        60_000,
      );
      signal.addEventListener("abort", abort, { once: true });
      try {
        synthesizer.speakSsmlAsync(
          buildSsml(request),
          (result) => {
            if (
              result.reason !==
                speechSdk.ResultReason.SynthesizingAudioCompleted ||
              !result.audioData?.byteLength
            ) {
              finish(
                new ApiError(
                  503,
                  "Servizio vocale non disponibile. Riprova più tardi.",
                ),
              );
              return;
            }
            const boundaries = request.segments.map((_, index) => ({
              start: marks.get(`s${index}`),
              end: marks.get(`e${index}`),
            }));
            if (
              boundaries.some(
                (item) =>
                  !Number.isFinite(item.start) ||
                  !Number.isFinite(item.end) ||
                  item.end <= item.start,
              )
            ) {
              finish(
                new ApiError(503, "Impossibile preparare il dettato. Riprova."),
              );
              return;
            }
            finish(null, {
              audio: Buffer.from(result.audioData).toString("base64"),
              boundaries,
            });
          },
          () =>
            finish(
              new ApiError(
                503,
                "Servizio vocale non disponibile. Riprova più tardi.",
              ),
            ),
        );
      } catch {
        finish(
          new ApiError(
            503,
            "Servizio vocale non disponibile. Riprova più tardi.",
          ),
        );
      }
    });
  };
}
