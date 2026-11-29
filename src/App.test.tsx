import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./App";
import { mockEngine, stubMedia } from "./test-support";
import { wizardLanguages } from "./lib/word-wizard";
import { predefinedTexts } from "./lib/predefined-material";
import { segmentText } from "./lib/segments";
import type { PreparedAudio } from "./lib/prepared-audio";

const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
function words(collection = "Giorni e mesi") {
  click("Inglese");
  click("Lista di parole");
  click(collection);
}
function settings() {
  words();
  click("Conferma la lista");
}
async function ready() {
  click("Continua");
  await screen.findByRole("button", { name: "Avvia il dettato" });
}
beforeEach(() => {
  stubMedia();
  vi.spyOn(window.history, "go").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("starts with language choices and exposes no material editor or technical footer", () => {
  render(<App engine={mockEngine()} />);
  expect(screen.getByRole("heading", { name: "Lingua" })).toBeTruthy();
  expect(
    screen.getByRole("img", { name: "Dettati." }).getAttribute("src"),
  ).toContain("brand/dettati.png");
  words();
  expect(screen.queryByRole("textbox")).toBeNull();
  click("Conferma la lista");
  expect(
    screen.queryByText(
      /Informazioni|servizio remoto|Caratteri da generare|locale/,
    ),
  ).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByRole("combobox", { name: "Voce" }).textContent).toBe(
    "FemminileMaschile",
  );
});
it("keeps calendar removals when selecting topics or returning from settings", () => {
  render(<App engine={mockEngine()} />);
  words();
  expect(
    screen.getAllByRole("button", { name: /Rimuovi parola/ }),
  ).toHaveLength(34);
  click("Rimuovi parola 1: Monday");
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Giorni della settimana" }),
  );
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Giorni della settimana" }),
  );
  click("Conferma la lista");
  click("Indietro");
  expect(
    screen.queryByRole("button", { name: /Rimuovi parola.*Monday/ }),
  ).toBeNull();
  expect(
    screen.getByRole("button", { name: /Rimuovi parola.*Tuesday/ }),
  ).toBeTruthy();
});
it("mixes predefined collections without duplicates or editors and preserves removals", () => {
  render(<App engine={mockEngine()} />);
  words("Mischia le liste");
  expect(
    (
      screen.getByRole("button", {
        name: "Conferma la lista",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  const collections = screen.getByRole("group", { name: "Raccolte" });
  fireEvent.click(
    within(collections).getByRole("checkbox", { name: "Giorni e mesi" }),
  );
  fireEvent.click(
    within(collections).getByRole("checkbox", {
      name: "Il tempo e le stagioni",
    }),
  );
  expect(
    screen.getAllByRole("button", { name: /Rimuovi parola.*autumn/ }),
  ).toHaveLength(1);
  click(/Rimuovi parola.*Monday/);
  fireEvent.click(
    within(collections).getByRole("checkbox", { name: "I colori" }),
  );
  expect(screen.queryByRole("textbox")).toBeNull();
  click("Conferma la lista");
  click("Indietro");
  expect(
    screen.queryByRole("button", { name: /Rimuovi parola.*Monday/ }),
  ).toBeNull();
  expect(
    screen.getByRole("button", { name: /Rimuovi parola.*blue/ }),
  ).toBeTruthy();
});
it.each(wizardLanguages)(
  "uses only voices and predefined text for $name",
  async (language) => {
    const engine = mockEngine();
    render(<App engine={engine} />);
    click(language.name);
    click("Testo");
    expect(screen.getByText("Una giornata")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    const options = within(
      screen.getByRole("combobox", { name: "Voce" }),
    ).getAllByRole("option");
    expect(options).toHaveLength(2);
    fireEvent.change(screen.getByRole("combobox", { name: "Voce" }), {
      target: { value: (options[1] as HTMLOptionElement).value },
    });
    await ready();
    const locale = language.requiredLocale ?? "fr-FR";
    expect(engine.prepare.mock.calls[0][0]).toEqual(
      segmentText(predefinedTexts[language.contentLanguage], locale),
    );
    expect(engine.prepare.mock.calls[0][1].voice.lang).toBe(locale);
    expect(engine.prepare.mock.calls[0][1].voice.name).toBe("Maschile");
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    click("Mostra soluzione");
    expect(
      screen.getByText(
        segmentText(predefinedTexts[language.contentLanguage], locale)[0],
      ),
    ).toBeTruthy();
  },
);
it("retains parameters and the chosen random subset when changing reading speed", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Tutte le parole della lista" }),
  );
  fireEvent.change(
    screen.getByRole("spinbutton", { name: "Numero di parole" }),
    { target: { value: "3" } },
  );
  fireEvent.click(screen.getByRole("radio", { name: "Casuale" }));
  click("Intermedio");
  fireEvent.change(
    screen.getByRole("combobox", { name: "Letture per parola" }),
    { target: { value: "3" } },
  );
  fireEvent.change(
    screen.getByRole("spinbutton", { name: /^Tra le letture/ }),
    { target: { value: "4" } },
  );
  await ready();
  expect(engine.prepare.mock.calls[0][0]).toHaveLength(3);
  expect(engine.prepare.mock.calls[0][1]).toMatchObject({
    rate: 1,
    repetitions: 3,
    repeatPause: 4,
  });
  click("Indietro");
  expect(
    (
      screen.getByRole("spinbutton", {
        name: "Numero di parole",
      }) as HTMLInputElement
    ).value,
  ).toBe("3");
  click("Difficile");
  await ready();
  expect(engine.prepare.mock.calls[1][0]).toEqual(
    engine.prepare.mock.calls[0][0],
  );
  expect(engine.prepare.mock.calls[1][1].rate).toBe(1.2);
});
it("shows animated loading, waits for a gesture and offers a visible Back before playback", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  click("Continua");
  expect(screen.getByRole("status").textContent).toBe("Caricamento…");
  expect(document.querySelector(".loading-spinner")).toBeTruthy();
  expect(screen.queryByText("Preparazione audio")).toBeNull();
  await screen.findByRole("button", { name: "Avvia il dettato" });
  expect(screen.queryByText("Audio pronto")).toBeNull();
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  click("Indietro");
  expect(screen.getByRole("button", { name: "Continua" })).toBeTruthy();
  expect(document.querySelector("audio")).toBeNull();
  expect(URL.revokeObjectURL).toHaveBeenCalled();
});
it("annuls loading and ignores a late result", async () => {
  const engine = mockEngine();
  let finish!: (clip: PreparedAudio) => void;
  engine.prepare.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  render(<App engine={engine} />);
  settings();
  click("Continua");
  await waitFor(() => expect(engine.prepare).toHaveBeenCalled());
  const signal = engine.prepare.mock.calls[0][2];
  click("Annulla");
  expect(signal.aborted).toBe(true);
  await act(async () =>
    finish({ blob: new Blob(["wav"]), cues: [], total: 1, duration: 1 }),
  );
  expect(screen.queryByRole("button", { name: "Avvia il dettato" })).toBeNull();
  expect(document.querySelector("audio")).toBeNull();
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
});
it("shows a retryable download error without starting playback", async () => {
  const engine = mockEngine();
  engine.prepare.mockRejectedValueOnce(
    new Error("Audio non disponibile. Riprova."),
  );
  render(<App engine={engine} />);
  settings();
  click("Continua");
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Audio non disponibile",
  );
  expect(screen.getByRole("button", { name: "Continua" })).toBeTruthy();
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
});
it("reuses the composed clip on replay and hides the solution until requested", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  await ready();
  expect(screen.queryByText("Monday")).toBeNull();
  await act(async () => click("Avvia il dettato"));
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
  act(() => document.querySelector("audio")!.dispatchEvent(new Event("ended")));
  expect(screen.getByText("Dettato concluso.")).toBeTruthy();
  click("Ripeti la sessione");
  expect(engine.prepare).toHaveBeenCalledOnce();
  click("Mostra soluzione");
  expect(screen.getByText("Monday")).toBeTruthy();
});
it("cancels previews and discards stale callbacks when navigating home", () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  click("Ascolta la voce");
  const request = engine.speak.mock.calls[0][0];
  fireEvent.click(
    screen.getByRole("link", { name: "Dettati, pagina iniziale" }),
  );
  act(() => request.onError("stale error"));
  expect(screen.queryByText("stale error")).toBeNull();
  expect(screen.getByRole("heading", { name: "Lingua" })).toBeTruthy();
  expect(engine.cancel).toHaveBeenCalled();
});

it("blocks empty thematic selections and unsupported audio", () => {
  const engine = { ...mockEngine(), supported: false };
  render(<App engine={engine} />);
  words();
  for (const checkbox of screen.getAllByRole("checkbox"))
    fireEvent.click(checkbox);
  expect(
    (
      screen.getByRole("button", {
        name: "Conferma la lista",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Giorni della settimana" }),
  );
  click("Conferma la lista");
  expect(screen.getByRole("alert").textContent).toContain("riproduzione audio");
  expect(
    (screen.getByRole("button", { name: "Continua" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});

it("keeps predefined selections independent for each language", () => {
  render(<App engine={mockEngine()} />);
  words();
  click("Rimuovi parola 1: Monday");
  fireEvent.click(
    screen.getByRole("link", { name: "Dettati, pagina iniziale" }),
  );
  click("Francese");
  click("Lista di parole");
  click("Giorni e mesi");
  expect(
    screen.getByRole("button", { name: /Rimuovi parola.*lundi/ }),
  ).toBeTruthy();
  fireEvent.click(
    screen.getByRole("link", { name: "Dettati, pagina iniziale" }),
  );
  words();
  expect(
    screen.queryByRole("button", { name: /Rimuovi parola.*Monday/ }),
  ).toBeNull();
  expect(
    screen.getByRole("button", { name: /Rimuovi parola.*Tuesday/ }),
  ).toBeTruthy();
});
