import { createSynthesizer } from "./synthesis.mjs";
import { createTtsServer } from "./http.mjs";
const apiKey = process.env.GOOGLE_TTS_API_KEY;
if (!apiKey?.trim())
  throw new Error("Configura GOOGLE_TTS_API_KEY sul backend.");
const origins = (
  process.env.ALLOWED_ORIGINS ?? "https://rickymusu-bit.github.io"
)
  .split(",")
  .map((value) => new URL(value.trim()).origin);
const server = createTtsServer({
  synthesize: createSynthesizer({ apiKey }),
  origins,
});
server.listen(Number(process.env.PORT ?? 8787), "0.0.0.0", () =>
  console.log("Backend TTS pronto."),
);
