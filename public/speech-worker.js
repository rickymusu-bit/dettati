// SPDX-License-Identifier: GPL-3.0-only
// Standalone eSpeak NG adapter. Source and license: vendor/espeak/SOURCE.txt and COPYING.
import createModule from "./vendor/espeak/espeak-ng.js";
let runtime;
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      runtime ??= createModule({ print: () => {}, printErr: () => {} });
      const module = await runtime;
      const engine = new module.eSpeakNGWorker();
      try {
        const locales = {
          "en-GB": "en-gb",
          "fr-FR": "fr-fr",
          "es-ES": "es",
          "de-DE": "de",
        };
        const locale = locales[data.lang];
        if (!locale) throw new Error("Lingua non supportata.");
        engine.set_voice("", locale);
        engine.set_rate(Math.round(175 * data.rate));
        const chunks = [];
        engine.synthesize(data.text, (samples) => {
          if (samples.length) chunks.push(samples);
          return false;
        });
        const samples = new Int16Array(
          chunks.reduce((total, chunk) => total + chunk.length, 0),
        );
        let offset = 0;
        for (const chunk of chunks) {
          samples.set(chunk, offset);
          offset += chunk.length;
        }
        self.postMessage(
          {
            id: data.id,
            samples: samples.buffer,
            sampleRate: engine.get_samplerate(),
          },
          [samples.buffer],
        );
      } finally {
        module.destroy(engine);
      }
    } catch (error) {
      self.postMessage({ id: data.id, error: String(error) });
    }
  });
};
