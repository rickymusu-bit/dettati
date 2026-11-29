import { afterEach, expect, it, vi } from "vitest";
import { createSpellChecker } from "./spelling";
class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage?: (event: MessageEvent) => void;
  onerror?: () => void;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() {
    FakeWorker.instances.push(this);
  }
}
afterEach(() => {
  vi.unstubAllGlobals();
  FakeWorker.instances = [];
});
it("loads the worker lazily, passes only local word lists and discards aborted results", async () => {
  vi.stubGlobal("Worker", FakeWorker);
  const checker = createSpellChecker();
  expect(FakeWorker.instances).toHaveLength(0);
  const controller = new AbortController();
  const first = Promise.resolve(
    checker.check("en-GB", ["teh"], controller.signal),
  );
  const worker = FakeWorker.instances[0];
  expect(worker.postMessage).toHaveBeenCalledWith({
    id: 1,
    locale: "en-GB",
    words: ["teh"],
  });
  controller.abort();
  await expect(first).rejects.toMatchObject({ name: "AbortError" });
  worker.onmessage?.({
    data: { id: 1, issues: [{ word: "teh", suggestions: ["the"] }] },
  } as MessageEvent);
  const second = Promise.resolve(
    checker.check("fr-FR", ["ecole"], new AbortController().signal),
  );
  worker.onmessage?.({ data: { id: 2, issues: [] } } as MessageEvent);
  await expect(second).resolves.toEqual([]);
  checker.dispose?.();
  expect(worker.terminate).toHaveBeenCalledOnce();
});
it("rejects pending checks when the worker fails and permits a fresh worker on retry", async () => {
  vi.stubGlobal("Worker", FakeWorker);
  const checker = createSpellChecker();
  const job = Promise.resolve(
    checker.check("en-GB", ["teh"], new AbortController().signal),
  );
  FakeWorker.instances[0].onerror?.();
  await expect(job).rejects.toThrow("non disponibile");
  const retry = Promise.resolve(
    checker.check("en-GB", ["teh"], new AbortController().signal),
  );
  expect(FakeWorker.instances).toHaveLength(2);
  FakeWorker.instances[1].onmessage?.({
    data: { id: 2, issues: [] },
  } as MessageEvent);
  await expect(retry).resolves.toEqual([]);
  checker.dispose?.();
});
