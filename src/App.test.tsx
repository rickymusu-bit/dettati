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
import { previewText } from "./lib/predefined-material";
import { library, rhythmicGroups } from "./lib/library";
import type { PreparedAudio } from "./lib/prepared-audio";
import { defaults, preferencesKey } from "./lib/preferences";

const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
function words(collection = "Tempo e calendario") {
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

it("uses the selected rhythm for the preview and session and preserves it on reload", async () => {
  const engine = mockEngine();
  render(<App engine={engine} rhythmEnabled />);
  settings();
  fireEvent.click(screen.getByRole("radio", { name: "Intermedio" }));
  click("Ascolta la voce");
  expect(engine.speak).toHaveBeenLastCalledWith(expect.objectContaining({ pronunciation: "moderate", rate: 0.75 }));
  click("Interrompi anteprima");
  await ready();
  expect(engine.prepare.mock.calls[0][1].rhythm).toEqual({ preset: "intermediate", pronunciation: "moderate", writePause: 3, grouping: "medium" });
  cleanup();
  render(<App engine={mockEngine()} rhythmEnabled />);
  settings();
  expect((screen.getByRole("radio", { name: "Intermedio" }) as HTMLInputElement).checked).toBe(true);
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
  ).toHaveLength(38);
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
    within(collections).getByRole("checkbox", { name: "Tempo e calendario" }),
  );
  fireEvent.click(
    within(collections).getByRole("checkbox", {
      name: "Meteorologia",
    }),
  );
  expect(
    screen.getAllByRole("button", { name: /Rimuovi parola.*autumn/ }),
  ).toHaveLength(1);
  click(/Rimuovi parola.*Monday/);
  fireEvent.click(
    within(collections).getByRole("checkbox", { name: "Colori e forme" }),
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
    const selected = library.find(
      (t) => t.language === (language.requiredLocale ?? "fr-FR"),
    )!;
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(selected.title) }),
    );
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
      rhythmicGroups(selected, "short"),
    );
    expect(engine.prepare.mock.calls[0][1].voice.lang).toBe(locale);
    expect(engine.prepare.mock.calls[0][1].voice.name).toBe("Maschile");
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /soluzione/i })).toBeNull();
    await act(async () => click("Avvia il dettato"));
    act(() => {
      document.querySelector("audio")!.currentTime = 10000;
      document.querySelector("audio")!.dispatchEvent(new Event("ended"));
    });
    expect(screen.getByRole("heading", { name: "Soluzioni" })).toBeTruthy();
    expect(screen.getByText(rhythmicGroups(selected, "short")[0])).toBeTruthy();
  },
);
it("exposes only voice selection and ignores legacy pacing preferences", async () => {
  localStorage.setItem(
    preferencesKey,
    JSON.stringify({
      ...defaults,
      rate: 0.5,
      repetitions: 3,
      writePause: 120,
      wordCount: 2,
    }),
  );
  const engine = mockEngine();
  render(<App engine={engine} rhythmEnabled={false} />);
  settings();
  expect(screen.getAllByRole("combobox")).toHaveLength(1);
  expect(screen.queryByRole("slider")).toBeNull();
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(screen.queryByText("Impostazioni avanzate")).toBeNull();
  await ready();
  expect(engine.prepare.mock.calls[0][0]).toHaveLength(38);
  expect(engine.prepare.mock.calls[0][1]).toMatchObject({
    rate: 1,
    repetitions: 1,
    repeatPause: 0,
    writePause: 8,
    initialReading: true,
    finalReading: true,
    spokenPunctuation: true,
  });
});
it("shows animated loading, then only a volume test, advice and start action", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  click("Continua");
  expect(screen.getByRole("status").textContent).toBe("Caricamento…");
  expect(document.querySelector(".loading-spinner")).toBeTruthy();
  await screen.findByRole("button", { name: "Avvia il dettato" });
  expect(
    screen.getByText(
      "Assicurati di sentire l’audio. Regola il volume del dispositivo.",
    ),
  ).toBeTruthy();
  expect(
    screen.getAllByRole("button").map((button) => button.textContent),
  ).toEqual(["Prova audio", "Avvia il dettato"]);
  expect(screen.queryByText(/Audio pronto|Preparazione audio/)).toBeNull();
  expect(document.querySelector(".session svg:not(.ink-border)")).toBeNull();
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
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
it("shows only playback controls and reveals first-heard words once when terminated", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  await ready();
  const order = engine.prepare.mock.calls[0][0];
  const clip: PreparedAudio = await engine.prepare.mock.results[0].value;
  await act(async () => click("Avvia il dettato"));
  expect(
    screen.getAllByRole("button").map((button) => button.textContent),
  ).toEqual(["Precedente", "Pausa", "Successivo", "Termina dettato"]);
  expect(screen.getByRole("status").textContent).toBe("Prima lettura");
  expect(screen.queryByRole("timer")).toBeNull();
  expect(screen.getByRole("progressbar")).toBeTruthy();
  expect(
    screen.queryByText(
      /Segmento|Ripeti segmento|Mostra soluzione|Indietro|Scrivi|Ascolta/,
    ),
  ).toBeNull();
  const audio = document.querySelector("audio")!;
  act(() => {
    audio.currentTime = 0.35;
    audio.dispatchEvent(new Event("timeupdate"));
  });
  click("Successivo");
  click("Successivo");
  click("Successivo");
  const third = clip.cues.find(
    (cue) =>
      cue.index === 2 && cue.phase === "speaking" && cue.role === "group",
  )!;
  act(() => {
    audio.currentTime = third.start + 0.05;
    audio.dispatchEvent(new Event("timeupdate"));
  });
  click("Pausa");
  click("Riprendi");
  click("Termina dettato");
  expect(screen.getByRole("heading", { name: "Soluzioni" })).toBeTruthy();
  expect(
    within(screen.getByRole("list", { name: "Soluzioni" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual([order[0], order[2]]);
  expect(
    screen.getAllByRole("button").map((button) => button.textContent),
  ).toEqual(["Nuovo dettato"]);
  click("Nuovo dettato");
  expect(screen.getByRole("button", { name: "Continua" })).toBeTruthy();
  expect(document.querySelector("audio")).toBeNull();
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
  click("Tempo e calendario");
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

it("plays the selected predefined preview, cancels it before dictation and ignores late callbacks", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  await ready();
  click("Prova audio");
  expect(engine.speak.mock.calls[0][0]).toMatchObject({
    text: previewText.en,
    voice: { lang: "en-GB" },
  });
  expect(screen.getByRole("button", { name: "Interrompi prova" })).toBeTruthy();
  click("Interrompi prova");
  click("Prova audio");
  const request = engine.speak.mock.calls[1][0];
  await act(async () => click("Avvia il dettato"));
  expect(engine.cancel.mock.invocationCallOrder.at(-1)!).toBeLessThan(
    vi.mocked(HTMLMediaElement.prototype.play).mock.invocationCallOrder[0],
  );
  act(() => request.onError("stale preview"));
  expect(screen.queryByText("stale preview")).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("Prima lettura");
});
it("allows starting without a successful optional preview", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  await ready();
  click("Prova audio");
  act(() =>
    engine.speak.mock.calls[0][0].onError("Premi di nuovo per ascoltare"),
  );
  expect(screen.getByRole("alert").textContent).toContain("Premi di nuovo");
  await act(async () => click("Avvia il dettato"));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
});
it("always shuffles old ordered preferences and draws a new order only for a new dictation", async () => {
  localStorage.setItem(
    preferencesKey,
    JSON.stringify({ ...defaults, random: false }),
  );
  const random = vi.spyOn(Math, "random").mockReturnValue(0);
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  await ready();
  const first = engine.prepare.mock.calls[0][0];
  expect(first[0]).not.toBe("Monday");
  expect(screen.queryByText("Ordine di lettura")).toBeNull();
  await act(async () => click("Avvia il dettato"));
  click("Termina dettato");
  expect(screen.getByText("Nessuna parola ascoltata.")).toBeTruthy();
  random.mockReturnValue(0.999);
  click("Nuovo dettato");
  await ready();
  expect(engine.prepare.mock.calls[1][0]).not.toEqual(first);
  expect(JSON.parse(localStorage.getItem(preferencesKey)!)).not.toHaveProperty(
    "random",
  );
});
it("opens solutions automatically at natural completion while hidden", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  await ready();
  await act(async () => click("Avvia il dettato"));
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => {
    const audio = document.querySelector("audio")!;
    audio.currentTime = 10000;
    audio.dispatchEvent(new Event("ended"));
  });
  expect(
    within(screen.getByRole("list", { name: "Soluzioni" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(engine.prepare.mock.calls[0][0]);
});
it("blocks only an actually silenced media element and enables it via a gesture", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  settings();
  await ready();
  const audio = document.querySelector("audio")!;
  act(() => {
    audio.muted = true;
    audio.dispatchEvent(new Event("volumechange"));
  });
  expect(
    screen.getByRole("alertdialog", { name: "Audio disattivato" }),
  ).toBeTruthy();
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  await act(async () => click("Attiva audio"));
  expect(audio.muted).toBe(false);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("Prima lettura");
});

it("keeps the optional preview preload from blocking a valid dictation", async () => {
  const engine = Object.assign(mockEngine(), {
    preloadPreview: vi.fn().mockRejectedValue(new Error("Preview unavailable")),
  });
  render(<App engine={engine} />);
  settings();
  await ready();
  expect(engine.preloadPreview).toHaveBeenCalledOnce();
  expect(screen.queryByRole("alert")).toBeNull();
  await act(async () => click("Avvia il dettato"));
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
});

it("cancels an optional preview preload without opening a late ready screen", async () => {
  let finish!: () => void;
  const engine = Object.assign(mockEngine(), {
    preloadPreview: vi.fn(
      (_voice, _signal: AbortSignal) =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    ),
  });
  render(<App engine={engine} />);
  settings();
  click("Continua");
  await waitFor(() => expect(engine.preloadPreview).toHaveBeenCalled());
  click("Annulla");
  expect(engine.preloadPreview.mock.calls[0][1].aborted).toBe(true);
  await act(async () => finish());
  expect(screen.queryByRole("button", { name: "Avvia il dettato" })).toBeNull();
  expect(document.querySelector("audio")).toBeNull();
});

it("filters the illustrated library without exposing transcripts and keeps artwork controls outside selection buttons", () => {
  render(<App engine={mockEngine()} />);
  click("Inglese");
  click("Testo");
  expect(screen.getByRole("heading", { name: "Biblioteca" })).toBeTruthy();
  expect(screen.queryByText(library[0].text)).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "hedgehog" },
  });
  expect(screen.getByText("1 testo")).toBeTruthy();
  expect(document.querySelector("button button")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Hedgehog spines/,
    }),
  );
  expect(screen.getByRole("heading", { name: "Hedgehog spines" })).toBeTruthy();
  expect(screen.queryByText(library[2].text)).toBeNull();
});

it("shows CEFR and work metadata on cards, and the school mapping in an accessible dialog", () => {
  render(<App engine={mockEngine()} />);
  click("Inglese");
  click("Testo");
  const card = document.querySelector(".library-card")!;
  expect(card.textContent).toContain(library[0].author);
  expect(card.textContent).toContain(library[0].work);
  expect(card.textContent).toContain(library[0].genre);
  expect(card.textContent).toContain(library[0].cefr);
  expect(card.textContent).not.toMatch(
    /Primaria|Medie|Superiori|Molto facile|Difficile/,
  );
  expect(screen.queryByRole("button", { name: /Opera e crediti/ })).toBeNull();
  click("Scuola e CEFR");
  expect(screen.getByRole("dialog", { name: "Scuola e CEFR" })).toBeTruthy();
  expect(screen.getByRole("table").textContent).toContain(
    "Requisiti linguistici",
  );
  click("Chiudi");
});
