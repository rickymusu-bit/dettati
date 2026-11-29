import assert from "node:assert/strict";
let deliver;
globalThis.self = { postMessage: (message) => deliver(message) };
await import("../public/speech-worker.js");
const material = {
  "en-GB": "Today is Monday.",
  "fr-FR": "Demain, mercredi.",
  "es-ES": "Mañana es miércoles.",
  "de-DE": "Die Straße ist weiß.",
};
for (const [lang, text] of Object.entries(material)) {
  const result = await new Promise((resolve) => {
    deliver = resolve;
    self.onmessage({ data: { id: lang, lang, text, rate: 0.75 } });
  });
  assert(!result.error, result.error);
  const samples = new Int16Array(result.samples);
  assert(
    samples.length > 1000 && samples.some((sample) => sample !== 0),
    `Audio vuoto per ${lang}`,
  );
  assert.equal(result.sampleRate, 22050);
}
console.log(
  "Sintesi locale verificata con il motore reale nelle quattro lingue.",
);
