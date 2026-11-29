import { createSynthesizer } from "./synthesis.mjs";
import { createTtsServer } from "./http.mjs";
const key = process.env.AZURE_SPEECH_KEY;
const region = process.env.AZURE_SPEECH_REGION;
if (process.env.AZURE_SPEECH_TIER !== "F0")
  throw new Error(
    "Configura una risorsa Azure Speech F0 e imposta AZURE_SPEECH_TIER=F0. Non viene attivato alcun piano a pagamento.",
  );
if (!key || !region || !/^[a-z0-9-]{2,32}$/u.test(region))
  throw new Error(
    "Configura AZURE_SPEECH_KEY e AZURE_SPEECH_REGION sul backend.",
  );
const origins = (
  process.env.ALLOWED_ORIGINS ?? "https://rickymusu-bit.github.io"
)
  .split(",")
  .map((value) => new URL(value.trim()).origin);
const server = createTtsServer({
  synthesize: createSynthesizer({ key, region }),
  origins,
});
server.listen(Number(process.env.PORT ?? 8787), "0.0.0.0", () =>
  console.log("Backend TTS pronto."),
);
