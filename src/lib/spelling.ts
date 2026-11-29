import type { SpellingIssue } from "./spelling-core";
export interface SpellChecker {
  check(
    locale: string,
    words: readonly string[],
    signal: AbortSignal,
  ): SpellingIssue[] | Promise<SpellingIssue[]>;
  dispose?(): void;
}
export function createSpellChecker(): SpellChecker {
  let worker: Worker | undefined;
  let sequence = 0;
  const pending = new Map<
    number,
    { finish: (issues: SpellingIssue[]) => void; fail: (error: Error) => void }
  >();
  const stop = () => {
    worker?.terminate();
    worker = undefined;
    for (const task of [...pending.values()])
      task.fail(new Error("Controllo ortografico non disponibile. Riprova."));
  };
  return {
    check(locale, words, signal) {
      if (signal.aborted)
        return Promise.reject(new DOMException("Annullato", "AbortError"));
      if (!worker) {
        worker = new Worker(new URL("./spelling-worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onmessage = (
          event: MessageEvent<{
            id: number;
            issues?: SpellingIssue[];
            error?: string;
          }>,
        ) => {
          const task = pending.get(event.data.id);
          if (event.data.error) task?.fail(new Error(event.data.error));
          else if (Array.isArray(event.data.issues))
            task?.finish(event.data.issues);
          else
            task?.fail(
              new Error("Controllo ortografico non disponibile. Riprova."),
            );
        };
        worker.onerror = stop;
      }
      const activeWorker = worker;
      return new Promise<SpellingIssue[]>((resolve, reject) => {
        const id = ++sequence;
        const cleanup = () => {
          pending.delete(id);
          signal.removeEventListener("abort", abort);
        };
        const abort = () => {
          cleanup();
          reject(new DOMException("Annullato", "AbortError"));
        };
        pending.set(id, {
          finish: (issues) => {
            cleanup();
            resolve(issues);
          },
          fail: (error) => {
            cleanup();
            reject(error);
          },
        });
        signal.addEventListener("abort", abort, { once: true });
        try {
          activeWorker.postMessage({ id, locale, words });
        } catch {
          pending
            .get(id)
            ?.fail(
              new Error("Controllo ortografico non disponibile. Riprova."),
            );
        }
      });
    },
    dispose: stop,
  };
}
