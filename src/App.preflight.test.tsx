import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./App";
import type { SpellChecker } from "./lib/spelling";
import type { SpellingIssue } from "./lib/spelling-core";
import { prepareAudio } from "./lib/prepared-audio";
import { analyzeGeneration } from "./lib/generation-analysis";
import { defaults, preferencesKey } from "./lib/preferences";
const NativeURL = URL;
const voice = { id: "test", name: "Test", lang: "en-GB", local: true };
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
function engine() {
  const render = vi.fn(async () => ({
    samples: new Int16Array(8000),
    sampleRate: 8000,
  }));
  return {
    supported: true,
    voices: () => [
      voice,
      { ...voice, id: "fr", lang: "fr-FR" },
      { ...voice, id: "es", lang: "es-ES" },
      { ...voice, id: "de", lang: "de-DE" },
    ],
    subscribeVoices: () => () => {},
    speak: vi.fn(),
    cancel: vi.fn(),
    render,
    analyze: (segments: readonly string[], selected: typeof voice) =>
      analyzeGeneration(segments, selected.lang),
    prepare: vi.fn((segments, settings, signal, progress) =>
      prepareAudio(render, segments, settings, signal, progress),
    ),
  };
}
function custom(value: string) {
  click("Inglese");
  click("Lista di parole");
  click("Crea la tua lista");
  fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
    target: { value },
  });
  click("Conferma la lista");
}
beforeEach(() => {
  vi.spyOn(window.history, "go").mockImplementation(() => {});
  vi.stubGlobal(
    "URL",
    class extends NativeURL {
      static createObjectURL = vi.fn(() => "blob:dictation");
      static revokeObjectURL = vi.fn();
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("blocks all synthesis until every reported spelling is corrected or explicitly kept", async () => {
  const speech = engine();
  const checker: SpellChecker = {
    check: (_locale, words) =>
      words
        .filter((word) => ["teh", "Xylorix"].includes(word))
        .map((word) => ({ word, suggestions: word === "teh" ? ["the"] : [] })),
  };
  render(<App engine={speech} spellChecker={checker} />);
  custom("teh,teh,Xylorix");
  const start = () =>
    screen.getByRole("button", {
      name: "Prepara il dettato",
    }) as HTMLButtonElement;
  expect(start().disabled).toBe(true);
  expect(speech.prepare).not.toHaveBeenCalled();
  click("Correggi teh in the");
  expect(start().disabled).toBe(true);
  click("Mantieni questa parola: Xylorix");
  expect(start().disabled).toBe(false);
  await act(async () => click("Prepara il dettato"));
  expect(speech.prepare).toHaveBeenCalledOnce();
  expect(speech.prepare.mock.calls[0][0]).toEqual(["the", "the", "Xylorix"]);
  expect(localStorage.getItem(preferencesKey)).not.toContain("Xylorix");
});
it("checks full personalized text before generation and corrects all whole-word occurrences", () => {
  const speech = engine();
  const checker: SpellChecker = {
    check: (_locale, words) =>
      words.includes("teh") ? [{ word: "teh", suggestions: ["the"] }] : [],
  };
  render(<App engine={speech} spellChecker={checker} />);
  click("Inglese");
  click("Testo");
  fireEvent.change(screen.getByLabelText("Il testo da dettare"), {
    target: { value: "teh cat. teh dog." },
  });
  expect(
    (
      screen.getByRole("button", {
        name: "Prepara il dettato",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  click("Correggi teh in the");
  expect(
    (screen.getByLabelText("Il testo da dettare") as HTMLTextAreaElement).value,
  ).toBe("the cat. the dog.");
  expect(speech.prepare).not.toHaveBeenCalled();
});
it("blocks loading and failed dictionary checks, retries, and ignores stale responses after editing", async () => {
  const speech = engine();
  let complete!: (issues: SpellingIssue[]) => void;
  const check = vi
    .fn<SpellChecker["check"]>()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    )
    .mockRejectedValueOnce(new Error("offline"))
    .mockReturnValue([]);
  render(<App engine={speech} spellChecker={{ check }} />);
  custom("novelword");
  expect(screen.getByText("Controllo ortografico…")).toBeTruthy();
  expect(speech.prepare).not.toHaveBeenCalled();
  click("Indietro");
  fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
    target: { value: "differentword" },
  });
  click("Conferma la lista");
  await waitFor(() =>
    expect(
      screen.getByText("Controllo ortografico non disponibile. Riprova."),
    ).toBeTruthy(),
  );
  await act(async () => complete([{ word: "novelword", suggestions: [] }]));
  expect(screen.queryByText("novelword")).toBeNull();
  click("Riprova il controllo");
  expect(
    (
      screen.getByRole("button", {
        name: "Prepara il dettato",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false);
  expect(speech.prepare).not.toHaveBeenCalled();
});
it("counts only the stable selected subset, keeps known words free and does not reroll on speed changes", () => {
  const speech = engine();
  const check = vi.fn(() => []);
  localStorage.setItem(
    preferencesKey,
    JSON.stringify({ ...defaults, random: false }),
  );
  render(<App engine={speech} spellChecker={{ check }} />);
  const words = Array.from(
    { length: 100 },
    (_, i) => String(i).padStart(3, "0") + "x".repeat(47),
  );
  words[99] += "x";
  custom(["Monday", ...words].join(","));
  expect(
    screen.getByText("Superato il limite di 5.000 caratteri da generare."),
  ).toBeTruthy();
  expect(check).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Tutte le parole della lista" }),
  );
  fireEvent.change(screen.getByLabelText("Numero di parole"), {
    target: { value: "1" },
  });
  expect(screen.getByText("Caratteri da generare: 0/5.000")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Casuale" }));
  const before = screen.getByText(/Caratteri da generare:/).textContent;
  const random = vi.spyOn(Math, "random");
  click("Difficile");
  click("Facile");
  expect(screen.getByText(/Caratteri da generare:/).textContent).toBe(before);
  expect(random).not.toHaveBeenCalled();
});

it("keeps explicit confirmations separate by draft language", () => {
  const speech = engine();
  const checker: SpellChecker = {
    check: (_locale, words) => words.map((word) => ({ word, suggestions: [] })),
  };
  render(<App engine={speech} spellChecker={checker} />);
  custom("Xylorix");
  click("Mantieni questa parola: Xylorix");
  expect(
    (
      screen.getByRole("button", {
        name: "Prepara il dettato",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false);
  click("Torna alle modalità");
  click("Cambia lingua");
  click("Francese");
  click("Lista di parole");
  click("Crea la tua lista");
  fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
    target: { value: "Xylorix" },
  });
  click("Conferma la lista");
  expect(
    screen.getByRole("button", { name: "Mantieni questa parola: Xylorix" }),
  ).toBeTruthy();
  expect(
    (
      screen.getByRole("button", {
        name: "Prepara il dettato",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});
