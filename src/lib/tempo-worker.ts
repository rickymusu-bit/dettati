import { stretchSamples, type SoundTouchModule } from "./tempo-core";
self.onmessage = async ({
  data,
}: {
  data: {
    id: number;
    samples: ArrayBuffer;
    sampleRate: number;
    rate: number;
    moduleUrl: string;
  };
}) => {
  try {
    const module = (await import(
      /* @vite-ignore */ data.moduleUrl
    )) as SoundTouchModule;
    const samples = stretchSamples(
      new Int16Array(data.samples),
      data.sampleRate,
      data.rate,
      module,
    );
    self.postMessage(
      { id: data.id, samples: samples.buffer },
      { transfer: [samples.buffer] },
    );
  } catch {
    self.postMessage({
      id: data.id,
      error: "Impossibile regolare la velocità audio. Riprova.",
    });
  }
};
