import type { SpeechSamples } from "./audio-speech";
/** One worker per preparation; cancellation terminates all pending DSP immediately. */
export class TempoWorker {
  private worker?: Worker;
  private sequence = 0;
  private pending = new Map<
    number,
    {
      resolve: (value: SpeechSamples) => void;
      reject: (reason: Error) => void;
      sampleRate: number;
    }
  >();
  constructor(private signal: AbortSignal) {
    signal.addEventListener("abort", this.dispose, { once: true });
  }
  async stretch(pcm: SpeechSamples, rate: number): Promise<SpeechSamples> {
    if (this.signal.aborted) throw new DOMException("Annullato", "AbortError");
    if (rate === 1) return pcm;
    if (!this.worker) {
      this.worker = new Worker(new URL("./tempo-worker.ts", import.meta.url), {
        type: "module",
      });
      this.worker.onmessage = ({ data }) => {
        const p = this.pending.get(data.id);
        if (!p) return;
        this.pending.delete(data.id);
        if (data.error) p.reject(new Error(data.error));
        else
          p.resolve({
            sampleRate: p.sampleRate,
            samples: new Int16Array(data.samples),
          });
      };
      this.worker.onerror = () => this.dispose();
    }
    const id = ++this.sequence;
    const samples = pcm.samples.slice();
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, sampleRate: pcm.sampleRate });
      this.worker!.postMessage(
        {
          id,
          samples: samples.buffer,
          sampleRate: pcm.sampleRate,
          rate,
          moduleUrl: new URL(
            `${import.meta.env.BASE_URL}vendor/soundtouch.js`,
            location.href,
          ).href,
        },
        [samples.buffer],
      );
    });
  }
  dispose = () => {
    this.worker?.terminate();
    this.worker = undefined;
    this.signal.removeEventListener("abort", this.dispose);
    for (const p of this.pending.values())
      p.reject(
        this.signal.aborted
          ? new DOMException("Annullato", "AbortError")
          : new Error("Impossibile preparare l’audio. Riprova."),
      );
    this.pending.clear();
  };
}
