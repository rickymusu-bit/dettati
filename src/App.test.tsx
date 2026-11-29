import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { prepareAudio } from "./lib/prepared-audio";
import type { AudioSpeechEngine } from "./lib/audio-speech";
import { wizardLanguages, type WizardLanguage } from "./lib/word-wizard";
import type { SpeechEngine, SpeechRequest, Voice } from "./lib/speech";
import { defaults, preferencesKey } from "./lib/preferences";

const italian: Voice = {
  id: "it",
  name: "Italiano",
  lang: "it-IT",
  local: true,
};
const british: Voice = {
  id: "gb",
  name: "British",
  lang: "en-GB",
  local: true,
};
const american: Voice = {
  id: "us",
  name: "American",
  lang: "en-US",
  local: true,
};
const french: Voice = {
  id: "fr",
  name: "Français",
  lang: "fr-FR",
  local: true,
};
const canadian: Voice = {
  id: "ca",
  name: "Québec",
  lang: "fr-CA",
  local: false,
};
class MockEngine implements SpeechEngine {
  supported = true;
  available = [italian, british, american, french, canadian];
  listeners = new Set<() => void>();
  requests: SpeechRequest[] = [];
  active = false;
  cancel = vi.fn(() => {
    this.active = false;
  });
  voices() {
    return this.available;
  }
  subscribeVoices(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  speak(request: SpeechRequest) {
    this.active = true;
    this.requests.push(request);
  }
  end() {
    this.active = false;
    this.requests.at(-1)!.onEnd();
  }
  refresh(voices: Voice[]) {
    this.available = voices;
    this.listeners.forEach((listener) => listener());
  }
}
function button(name: string | RegExp) {
  return screen.getByRole("button", { name });
}
function chooseLanguage(language: WizardLanguage = "en-GB") {
  fireEvent.click(
    button(wizardLanguages.find((item) => item.id === language)!.name),
  );
}
function openWords(language: WizardLanguage = "en-GB") {
  chooseLanguage(language);
  fireEvent.click(button("Lista di parole"));
}
function openText(language: WizardLanguage = "en-GB") {
  chooseLanguage(language);
  fireEvent.click(button("Testo"));
}
function customWords(text: string, language: WizardLanguage = "en-GB") {
  openWords(language);
  fireEvent.click(button(/Scrivi la tua lista/));
  if (text)
    fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
      target: { value: text },
    });
}
function settings() {
  fireEvent.click(button("Conferma la lista"));
}
function add(text: string) {
  fireEvent.change(screen.getByLabelText("Aggiungi parole"), {
    target: { value: text },
  });
  fireEvent.click(button("Aggiungi"));
}
// Navigation is tested with real history separately; keep these synchronous UI tests isolated.
beforeEach(() => {
  vi.spyOn(window.history, "go").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("home and guided word preparation", () => {
  it("starts with languages, then offers both modes and opens collections without another language step", () => {
    render(<App engine={new MockEngine()} />);
    expect(screen.getByRole("heading", { name: "Lingua" })).toBeTruthy();
    for (const language of wizardLanguages)
      expect(button(language.name)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Lista di parole" }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Testo" })).toBeNull();
    chooseLanguage("fr");
    expect(document.activeElement?.textContent).toBe("Francese");
    expect(button("Lista di parole")).toBeTruthy();
    expect(button("Testo")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(button("Lista di parole"));
    expect(screen.getByText("1/3")).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Raccolta");
    expect(screen.queryByRole("radio")).toBeNull();
    expect(button(/Scrivi la tua lista/)).toBeTruthy();
    expect(button(/Combina le raccolte/)).toBeTruthy();
    fireEvent.click(button("Indietro"));
    expect(button("Testo")).toBeTruthy();
    fireEvent.click(button("Cambia lingua"));
    expect(document.activeElement?.textContent).toBe("Lingua");
  });
  it("returns from composition to collections before returning to the mode choice", () => {
    render(<App engine={new MockEngine()} />);
    openWords();
    fireEvent.click(button("Combina le raccolte"));
    fireEvent.click(button("Indietro"));
    expect(button("Scrivi la tua lista")).toBeTruthy();
    fireEvent.click(button("Indietro"));
    expect(button("Testo")).toBeTruthy();
  });
  it("selects all calendar subtopics and preserves removals across subtopics and navigation", () => {
    render(<App engine={new MockEngine()} />);
    openWords();
    fireEvent.click(button(/Giorni e mesi/));
    expect(screen.getAllByRole("checkbox")).toHaveLength(5);
    for (const checkbox of screen.getAllByRole("checkbox"))
      expect((checkbox as HTMLInputElement).checked).toBe(true);
    expect(
      screen.getAllByRole("button", { name: /Rimuovi parola/ }),
    ).toHaveLength(34);
    expect(screen.queryByLabelText("Numero di parole")).toBeNull();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Momenti della giornata" }),
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Stagioni" }));
    expect(
      screen.getAllByRole("button", { name: /Rimuovi parola/ }),
    ).toHaveLength(22);
    for (const word of ["yesterday", "today", "tomorrow"])
      expect(
        screen.getByRole("button", {
          name: new RegExp(`Rimuovi parola.*: ${word}$`),
        }),
      ).toBeTruthy();
    fireEvent.click(button("Rimuovi parola 1: Monday"));
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Giorni della settimana/ }),
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Giorni della settimana/ }),
    );
    expect(
      screen.queryByRole("button", { name: /Rimuovi parola.*Monday/ }),
    ).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText("Modifica tutta la lista")).toBeNull();
    expect(screen.queryByRole("button", { name: "Aggiungi" })).toBeNull();
    fireEvent.click(button("Indietro"));
    fireEvent.click(button(/Giorni e mesi/));
    expect(
      screen.queryByRole("button", { name: /Rimuovi parola.*Monday/ }),
    ).toBeNull();
    settings();
    expect(screen.getByText("3/3")).toBeTruthy();
    expect(screen.queryByLabelText("Parole della lista")).toBeNull();
    fireEvent.click(button("Indietro"));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText("Modifica tutta la lista")).toBeNull();
    expect(screen.queryByRole("button", { name: "Aggiungi" })).toBeNull();
  });
  it("prevents confirming an empty custom list or a thematic list with no selected topics", () => {
    render(<App engine={new MockEngine()} />);
    customWords("");
    expect((button("Conferma la lista") as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
      target: { value: " ,\n, " },
    });
    expect((button("Conferma la lista") as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(button("Indietro"));
    fireEvent.click(button(/I colori/));
    for (const checkbox of screen.getAllByRole("checkbox"))
      fireEvent.click(checkbox);
    expect((button("Conferma la lista") as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.queryByLabelText("Aggiungi parole")).toBeNull();
    expect(screen.getByText("Nessuna parola selezionata.")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Colori comuni" }));
    expect((button("Conferma la lista") as HTMLButtonElement).disabled).toBe(
      false,
    );
  });
  it("combines collections and retains the edited result when returning to the chooser", () => {
    render(<App engine={new MockEngine()} />);
    openWords();
    fireEvent.click(button(/Combina le raccolte/));
    expect((button("Rivedi la lista") as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Il tempo e le stagioni/ }),
    );
    fireEvent.click(screen.getByRole("checkbox", { name: /Giorni e mesi/ }));
    fireEvent.click(button("Rivedi la lista"));
    expect(
      screen.getAllByRole("button", { name: /Rimuovi parola/ }),
    ).toHaveLength(60);
    expect(screen.getAllByText("autumn", { exact: true })).toHaveLength(1);
    fireEvent.click(button("Rimuovi parola 1: sun"));
    fireEvent.click(button("Indietro"));
    fireEvent.click(button(/Combina le raccolte/));
    expect(
      (
        screen.getByRole("checkbox", {
          name: /Giorni e mesi/,
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
    fireEvent.click(button("Rivedi la lista"));
    expect(
      screen.queryByRole("button", { name: "Rimuovi parola 1: sun" }),
    ).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByLabelText("Aggiungi parole")).toBeNull();
    expect(screen.queryByText("Modifica tutta la lista")).toBeNull();
    fireEvent.click(
      within(screen.getByRole("group", { name: "Giorni e mesi" })).getByRole(
        "checkbox",
        { name: /^Mesi/ },
      ),
    );
    fireEvent.click(button("Indietro"));
    fireEvent.click(button(/Combina le raccolte/));
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Il tempo e le stagioni/ }),
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Gli oggetti della casa/ }),
    );
    fireEvent.click(button("Rivedi la lista"));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByLabelText("Aggiungi parole")).toBeNull();
    expect(screen.queryByText("Modifica tutta la lista")).toBeNull();
    expect(
      (
        within(screen.getByRole("group", { name: "Giorni e mesi" })).getByRole(
          "checkbox",
          { name: /^Mesi/ },
        ) as HTMLInputElement
      ).checked,
    ).toBe(false);
    expect(
      screen.getByRole("button", { name: /Rimuovi parola.*bed$/ }),
    ).toBeTruthy();
  });
  it("keeps additions and bulk editing in the custom list only", () => {
    render(<App engine={new MockEngine()} />);
    customWords("blue, RED, École");
    add("New York, École");
    expect(
      screen.getAllByRole("button", { name: /Rimuovi parola.*École/ }),
    ).toHaveLength(2);
    fireEvent.click(button("Rimuovi parola 1: blue"));
    fireEvent.click(button("Indietro"));
    fireEvent.click(button(/I colori/));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Aggiungi" })).toBeNull();
    expect(screen.queryByText("Modifica tutta la lista")).toBeNull();
    fireEvent.click(button("Indietro"));
    fireEvent.click(button("Scrivi la tua lista"));
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("RED\nÉcole\nNew York\nÉcole");
  });
  it("keeps word drafts separate when changing the language on the homepage", () => {
    render(<App engine={new MockEngine()} />);
    customWords("MYENGLISH");
    fireEvent.click(button("Torna alle modalità"));
    fireEvent.click(button("Cambia lingua"));
    openWords("fr");
    fireEvent.click(button("Scrivi la tua lista"));
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("");
    add("MONFRANÇAIS");
    fireEvent.click(button("Torna alle modalità"));
    fireEvent.click(button("Cambia lingua"));
    openWords();
    fireEvent.click(button("Scrivi la tua lista"));
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("MYENGLISH");
  });
});

describe("voices and existing dictation settings", () => {
  it.each([
    {
      language: "es-ES" as const,
      other: "es-MX",
      day: "lunes",
      relative: "ayer",
      month: "enero",
    },
    {
      language: "de-DE" as const,
      other: "de-AT",
      day: "Montag",
      relative: "gestern",
      month: "Januar",
    },
  ])(
    "prepares $language vocabulary and excludes voices from $other",
    ({ language, other, day, relative, month }) => {
      const engine = new MockEngine();
      const foreign: Voice = {
        id: other,
        name: other,
        lang: other,
        local: true,
      };
      const first: Voice = {
        id: language,
        name: language,
        lang: language,
        local: true,
      };
      const second: Voice = {
        id: `${language}-2`,
        name: `${language} 2`,
        lang: language,
        local: false,
      };
      engine.available = [foreign];
      localStorage.setItem(
        preferencesKey,
        JSON.stringify({ ...defaults, lang: other, voiceId: other }),
      );
      render(<App engine={engine} />);
      openWords(language);
      fireEvent.click(button("Giorni e mesi"));
      expect(screen.getByText(day, { exact: true })).toBeTruthy();
      expect(screen.getByText(relative, { exact: true })).toBeTruthy();
      expect(screen.getByText(month, { exact: true })).toBeTruthy();
      expect(
        screen.getAllByRole("button", { name: /Rimuovi parola/ }),
      ).toHaveLength(34);
      settings();
      expect((button("Avvia il dettato") as HTMLButtonElement).disabled).toBe(
        true,
      );
      expect((button("Ascolta la voce") as HTMLButtonElement).disabled).toBe(
        true,
      );
      expect(screen.queryByLabelText("Variante")).toBeNull();
      act(() => engine.refresh([foreign, first, second]));
      const selector = screen.getByRole("combobox", { name: "Voce" });
      expect(
        within(selector)
          .getAllByRole("option")
          .map((option) => (option as HTMLOptionElement).value),
      ).toEqual([language, `${language}-2`]);
      fireEvent.change(selector, { target: { value: second.id } });
      fireEvent.click(button("Ascolta la voce"));
      expect(engine.requests.at(-1)!.voice.lang).toBe(language);
      fireEvent.click(button("Avvia il dettato"));
      expect(engine.requests.at(-1)).toMatchObject({
        text: day,
        voice: { id: second.id, lang: language },
      });
    },
  );
  it.each(["es-ES", "de-DE"] as const)(
    "uses the exact locale for a custom list in %s",
    (language) => {
      const engine = new MockEngine();
      engine.available.push({
        id: language,
        name: language,
        lang: language,
        local: true,
      });
      render(<App engine={engine} />);
      customWords(language === "es-ES" ? "mañana" : "Straße", language);
      settings();
      expect(screen.queryByRole("combobox", { name: "Voce" })).toBeNull();
      fireEvent.click(button("Avvia il dettato"));
      expect(engine.requests.at(-1)).toMatchObject({
        text: language === "es-ES" ? "mañana" : "Straße",
        voice: { lang: language },
      });
    },
  );
  it("allows preparing a British list without a British voice, blocks audio and responds to late voice loading", () => {
    const engine = new MockEngine();
    engine.available = [american];
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ ...defaults, lang: "en-US", voiceId: "us" }),
    );
    render(<App engine={engine} />);
    customWords("Monday");
    settings();
    expect(screen.queryByLabelText("Variante")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Voce" })).toBeNull();
    expect((button("Avvia il dettato") as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((button("Ascolta la voce") as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByText(/Serve una voce britannica/)).toBeTruthy();
    act(() => engine.refresh([american, british]));
    expect((button("Avvia il dettato") as HTMLButtonElement).disabled).toBe(
      false,
    );
    fireEvent.click(button("Avvia il dettato"));
    expect(engine.requests.at(-1)).toMatchObject({
      text: "Monday",
      voice: { id: "gb", lang: "en-GB" },
    });
  });
  it("offers only voices of the current variant and automatically uses a sole voice", () => {
    const secondBritish: Voice = {
      ...british,
      id: "gb-2",
      name: "British 2",
      local: false,
    };
    const engine = new MockEngine();
    engine.available.push(secondBritish);
    render(<App engine={engine} />);
    customWords("Monday");
    settings();
    expect(screen.queryByLabelText("Variante")).toBeNull();
    const selector = screen.getByRole("combobox", { name: "Voce" });
    expect(
      within(selector)
        .getAllByRole("option")
        .map((option) => (option as HTMLOptionElement).value),
    ).toEqual(["gb", "gb-2"]);
    fireEvent.change(selector, { target: { value: "gb-2" } });
    fireEvent.click(button("Ascolta la voce"));
    expect(engine.requests.at(-1)!.voice).toMatchObject({
      id: "gb-2",
      lang: "en-GB",
    });
    act(() => engine.refresh([american, british]));
    expect(screen.queryByRole("combobox", { name: "Voce" })).toBeNull();
    fireEvent.click(button("Avvia il dettato"));
    expect(engine.requests.at(-1)).toMatchObject({
      text: "Monday",
      voice: { id: "gb", lang: "en-GB" },
    });
  });
  it("keeps a saved French variant without offering a different variant as a voice", () => {
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ ...defaults, lang: "fr-CA", voiceId: "ca" }),
    );
    const engine = new MockEngine();
    render(<App engine={engine} />);
    openWords("fr");
    fireEvent.click(button(/Giorni e mesi/));
    settings();
    expect(screen.queryByLabelText("Variante")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Voce" })).toBeNull();
    fireEvent.click(button("Ascolta la voce"));
    expect(engine.requests.at(-1)!.voice.lang).toBe("fr-CA");
    act(() => engine.refresh([french]));
    expect((button("Avvia il dettato") as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.queryByRole("combobox", { name: "Voce" })).toBeNull();
    act(() => engine.refresh([french, canadian]));
    fireEvent.click(button("Avvia il dettato"));
    expect(engine.requests.at(-1)).toMatchObject({
      text: "lundi",
      voice: { lang: "fr-CA" },
    });
  });
  it("keeps speed, repeats and pauses independent, and retains them when going back", () => {
    render(<App engine={new MockEngine()} />);
    customWords("one,two,three");
    settings();
    fireEvent.click(button("Difficile"));
    fireEvent.change(screen.getByLabelText("Letture per parola"), {
      target: { value: "3" },
    });
    fireEvent.change(
      screen.getByRole("spinbutton", { name: /Tra le letture/ }),
      { target: { value: "0" } },
    );
    fireEvent.change(screen.getByRole("spinbutton", { name: /Per scrivere/ }), {
      target: { value: "120" },
    });
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Tutte le parole della lista" }),
    );
    fireEvent.change(screen.getByLabelText("Numero di parole"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Casuale" }));
    fireEvent.click(button("Indietro"));
    settings();
    expect((screen.getByRole("slider") as HTMLInputElement).value).toBe("1.2");
    expect(
      (screen.getByLabelText("Letture per parola") as HTMLSelectElement).value,
    ).toBe("3");
    expect(
      (screen.getByLabelText("Numero di parole") as HTMLInputElement).value,
    ).toBe("2");
    expect(
      (screen.getByRole("radio", { name: "Casuale" }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(
      (
        screen.getByRole("spinbutton", {
          name: /Tra le letture/,
        }) as HTMLInputElement
      ).value,
    ).toBe("0");
    expect(
      (
        screen.getByRole("spinbutton", {
          name: /Per scrivere/,
        }) as HTMLInputElement
      ).value,
    ).toBe("120");
  });
  it("reports unsupported speech without preventing list preparation", () => {
    const engine = new MockEngine();
    engine.supported = false;
    render(<App engine={engine} />);
    customWords("one");
    settings();
    expect(screen.getByRole("alert").textContent).toContain("non supporta");
    expect((button("Avvia il dettato") as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
  it("cancels previews and ignores old callbacks when going back", () => {
    const engine = new MockEngine();
    const view = render(<App engine={engine} />);
    customWords("one");
    settings();
    fireEvent.click(button("Ascolta la voce"));
    const old = engine.requests[0];
    fireEvent.click(button("Indietro"));
    expect(engine.active).toBe(false);
    act(() => old.onError("stale error"));
    settings();
    expect(screen.queryByText("stale error")).toBeNull();
    view.unmount();
    expect(engine.listeners.size).toBe(0);
    expect(engine.active).toBe(false);
  });
});

describe("session integration and privacy", () => {
  it("continues speech, pauses between words and completion while the page is hidden", () => {
    vi.useFakeTimers();
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ ...defaults, repetitions: 1, writePause: 2 }),
    );
    const engine = new MockEngine();
    render(<App engine={engine} />);
    customWords("one,two");
    settings();
    fireEvent.click(button("Avvia il dettato"));
    engine.cancel.mockClear();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    expect(engine.cancel).not.toHaveBeenCalled();
    expect(engine.active).toBe(true);
    expect(screen.getByRole("status").textContent).toBe("Ascolta");
    act(() => engine.end());
    act(() => vi.advanceTimersByTime(1000));
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.getByRole("timer").textContent).toBe("1sec");
    act(() => vi.advanceTimersByTime(1000));
    expect(engine.requests.at(-1)!.text).toBe("two");
    expect(engine.active).toBe(true);
    hidden.mockReturnValue(false);
    fireEvent(document, new Event("visibilitychange"));
    expect(engine.requests).toHaveLength(2);
    act(() => engine.end());
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole("status").textContent).toBe("Dettato concluso.");
    expect(vi.getTimerCount()).toBe(0);
  });
  it("keeps manual pause on visibility changes and still stops speech when leaving the page", () => {
    vi.useFakeTimers();
    const engine = new MockEngine();
    const app = render(<App engine={engine} />);
    customWords("one,two");
    settings();
    fireEvent.click(button("Avvia il dettato"));
    fireEvent.click(button("Pausa"));
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    act(() => vi.advanceTimersByTime(10000));
    hidden.mockReturnValue(false);
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.getByRole("status").textContent).toBe("In pausa");
    expect(engine.requests).toHaveLength(1);
    fireEvent.click(button("Riprendi"));
    fireEvent(window, new Event("pagehide"));
    expect(engine.active).toBe(false);
    expect(screen.getByRole("status").textContent).toBe("In pausa");
    app.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("shows one accessible countdown, preserves it during pause and removes it on completion", () => {
    vi.useFakeTimers();
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ ...defaults, repetitions: 1, writePause: 3 }),
    );
    const engine = new MockEngine();
    render(<App engine={engine} />);
    customWords("one");
    settings();
    fireEvent.click(button("Avvia il dettato"));
    expect(screen.queryByRole("timer")).toBeNull();
    act(() => engine.end());
    expect(screen.getAllByRole("timer")).toHaveLength(1);
    expect(
      screen.getByRole("timer", { name: "Secondi rimanenti" }).textContent,
    ).toBe("3sec");
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole("timer").textContent).toBe("2sec");
    fireEvent.click(button("Pausa"));
    expect(screen.getByRole("status").textContent).toBe("In pausa");
    expect(screen.queryByRole("timer")).toBeNull();
    act(() => vi.advanceTimersByTime(10000));
    fireEvent.click(button("Riprendi"));
    expect(screen.getByRole("timer").textContent).toBe("2sec");
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole("status").textContent).toBe("Dettato concluso.");
    expect(screen.queryByRole("timer")).toBeNull();
  });
  it("hides the entire preparation UI, reveals only explicitly and repeats the same session safely", () => {
    vi.useFakeTimers();
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ ...defaults, repetitions: 1, writePause: 0 }),
    );
    const engine = new MockEngine();
    render(<App engine={engine} />);
    customWords("TOPSECRET,SECONDSECRET");
    settings();
    fireEvent.click(button("Avvia il dettato"));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByLabelText("Parole della lista")).toBeNull();
    expect(document.body.textContent).not.toContain("TOPSECRET");
    fireEvent.click(button("Mostra soluzione"));
    expect(screen.getByText("TOPSECRET")).toBeTruthy();
    fireEvent.click(button("Nascondi soluzione"));
    expect(document.body.textContent).not.toContain("TOPSECRET");
    act(() => {
      engine.end();
      vi.runOnlyPendingTimers();
    });
    act(() => {
      engine.end();
      vi.runOnlyPendingTimers();
    });
    expect(screen.getByText("Dettato concluso.")).toBeTruthy();
    fireEvent.click(button("Ripeti la sessione"));
    expect(engine.requests.at(-1)!.text).toBe("TOPSECRET");
    expect(engine.active).toBe(true);
    fireEvent.click(button("Torna alla configurazione"));
    expect(engine.active).toBe(false);
    expect(screen.getByText("3/3")).toBeTruthy();
    fireEvent.click(button("Indietro"));
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("TOPSECRET,SECONDSECRET");
    expect(localStorage.getItem(preferencesKey)).not.toContain("TOPSECRET");
  });
  it("shuffles the whole pool once before limiting words and reuses that subset", () => {
    vi.useFakeTimers();
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ ...defaults, repetitions: 1, writePause: 0 }),
    );
    const engine = new MockEngine();
    render(<App engine={engine} />);
    customWords("one,two,three,four");
    settings();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Tutte le parole della lista" }),
    );
    fireEvent.change(screen.getByLabelText("Numero di parole"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Casuale" }));
    fireEvent.click(button("Avvia il dettato"));
    const calls = random.mock.calls.length;
    expect(engine.requests.at(-1)!.text).toBe("two");
    act(() => {
      engine.end();
      vi.runOnlyPendingTimers();
    });
    expect(engine.requests.at(-1)!.text).toBe("three");
    act(() => {
      engine.end();
      vi.runOnlyPendingTimers();
    });
    expect(engine.requests).toHaveLength(2);
    fireEvent.click(button("Ripeti la sessione"));
    expect(engine.requests.at(-1)!.text).toBe("two");
    expect(random.mock.calls.length).toBe(calls);
  });
  it("preserves preparation in memory through home navigation but never saves words on reload", () => {
    const engine = new MockEngine();
    const first = render(<App engine={engine} />);
    customWords("PRIVATEWORD");
    settings();
    fireEvent.click(button("Difficile"));
    fireEvent.click(button("Torna alle modalità"));
    fireEvent.click(button("Lista di parole"));
    fireEvent.click(button(/Scrivi la tua lista/));
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("PRIVATEWORD");
    first.unmount();
    render(<App engine={engine} />);
    customWords("");
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("");
    expect(localStorage.getItem(preferencesKey)).not.toContain("PRIVATEWORD");
    add("one");
    settings();
    expect((screen.getByRole("slider") as HTMLInputElement).value).toBe("1.2");
  });
  it("ends audio and timers when the brand link returns home during a session", () => {
    vi.useFakeTimers();
    const engine = new MockEngine();
    render(<App engine={engine} />);
    customWords("one,two");
    settings();
    fireEvent.click(button("Avvia il dettato"));
    const stale = engine.requests.at(-1)!;
    fireEvent.click(
      screen.getByRole("link", { name: "Dettati, pagina iniziale" }),
    );
    expect(screen.getByRole("heading", { name: "Lingua" })).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Lista di parole" }),
    ).toBeNull();
    expect(engine.active).toBe(false);
    act(() => {
      stale.onEnd();
      vi.runAllTimers();
    });
    expect(engine.requests).toHaveLength(1);
  });
});

describe("text after selecting the language on home", () => {
  it.each([
    {
      language: "es-ES" as const,
      other: "es-MX",
      text: "Mañana es miércoles.",
    },
    {
      language: "de-DE" as const,
      other: "de-AT",
      text: "Die Straße ist weiß.",
    },
    {
      language: "en-GB" as const,
      other: "en-US",
      text: "Dr. Smith is here. Hello!",
    },
  ])(
    "uses the homepage locale $language for text without another selector",
    ({ language, other, text }) => {
      const engine = new MockEngine();
      engine.available = [{ id: other, name: other, lang: other, local: true }];
      render(<App engine={engine} />);
      openText(language);
      expect(document.activeElement?.textContent).toBe("Testo");
      expect(screen.queryByLabelText("Lingua del materiale")).toBeNull();
      expect(screen.queryByLabelText("Variante")).toBeNull();
      fireEvent.change(screen.getByLabelText("Il testo da dettare"), {
        target: { value: text },
      });
      expect((button("Avvia il dettato") as HTMLButtonElement).disabled).toBe(
        true,
      );
      act(() =>
        engine.refresh([
          ...engine.available,
          { id: language, name: language, lang: language, local: false },
        ]),
      );
      fireEvent.click(button("Avvia il dettato"));
      expect(engine.requests.at(-1)).toMatchObject({
        text: language === "en-GB" ? "Dr. Smith is here." : text,
        voice: { lang: language },
      });
      expect(screen.queryByRole("textbox")).toBeNull();
    },
  );
  it("uses the same French voice in text and lists, cancels previews when returning to modes and preserves both drafts", () => {
    const engine = new MockEngine();
    render(<App engine={engine} />);
    openText("fr");
    fireEvent.change(screen.getByLabelText("Il testo da dettare"), {
      target: { value: "Bonjour !" },
    });
    fireEvent.click(button("Ascolta la voce"));
    expect(engine.requests.at(-1)!.voice.lang).toBe("fr-FR");
    fireEvent.click(button("Torna alle modalità"));
    expect(engine.active).toBe(false);
    fireEvent.click(button("Lista di parole"));
    fireEvent.click(button("Scrivi la tua lista"));
    add("école");
    settings();
    fireEvent.click(button("Avvia il dettato"));
    expect(engine.requests.at(-1)).toMatchObject({
      text: "école",
      voice: { lang: "fr-FR" },
    });
    fireEvent.click(button("Torna alla configurazione"));
    fireEvent.click(button("Torna alle modalità"));
    fireEvent.click(button("Testo"));
    expect(
      (screen.getByLabelText("Il testo da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("Bonjour !");
  });
  it("keeps text drafts separate by language and never restores material after reload", () => {
    const engine = new MockEngine();
    const first = render(<App engine={engine} />);
    openText("fr");
    fireEvent.change(screen.getByLabelText("Il testo da dettare"), {
      target: { value: "Mon texte privé." },
    });
    fireEvent.click(button("Torna alle modalità"));
    fireEvent.click(button("Cambia lingua"));
    openText("de-DE");
    expect(
      (screen.getByLabelText("Il testo da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("");
    fireEvent.change(screen.getByLabelText("Il testo da dettare"), {
      target: { value: "Mein Text." },
    });
    fireEvent.click(button("Torna alle modalità"));
    fireEvent.click(button("Cambia lingua"));
    openText("fr");
    expect(
      (screen.getByLabelText("Il testo da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("Mon texte privé.");
    expect(localStorage.getItem(preferencesKey)).not.toContain("privé");
    first.unmount();
    render(<App engine={engine} />);
    expect(screen.getByRole("heading", { name: "Lingua" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Testo" })).toBeNull();
    openText("fr");
    expect(
      (screen.getByLabelText("Il testo da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("");
  });
});

describe("prepared audio in the app", () => {
  function stubMedia() {
    const OriginalURL = URL;
    vi.stubGlobal(
      "URL",
      class extends OriginalURL {
        static createObjectURL = vi.fn(() => "blob:dictation");
        static revokeObjectURL = vi.fn();
      },
    );
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  }
  it.each([false, true])(
    "prepares one file, waits for a playback gesture and reuses the clip on restart (batch=%s)",
    async (batch) => {
      stubMedia();
      localStorage.setItem(
        preferencesKey,
        JSON.stringify({ ...defaults, repetitions: 1, writePause: 2 }),
      );
      const engine = Object.assign(new MockEngine(), {
        render: vi.fn(async () => ({
          samples: new Int16Array(8000),
          sampleRate: 8000,
        })),
      });
      const prepare = vi.fn<NonNullable<AudioSpeechEngine["prepare"]>>(
        (segments, settings, signal, progress) =>
          prepareAudio(engine.render, segments, settings, signal, progress),
      );
      if (batch) Object.assign(engine, { prepare });
      render(<App engine={engine} />);
      customWords("SECRETONE,SECRETTWO");
      settings();
      await act(async () => {
        fireEvent.click(button("Prepara il dettato"));
      });
      expect(screen.getByRole("status").textContent).toBe("Audio pronto");
      expect(document.body.textContent).not.toContain("SECRETONE");
      expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
      fireEvent.click(button("Avvia il dettato"));
      const audio = document.querySelector("audio")!;
      expect(screen.getByRole("status").textContent).toBe("Ascolta");
      act(() => {
        audio.currentTime = 3.5;
        audio.dispatchEvent(new Event("timeupdate"));
      });
      expect(
        screen
          .getByRole("progressbar", { name: "Segmenti completati" })
          .getAttribute("value"),
      ).toBe("1");
      act(() => audio.dispatchEvent(new Event("ended")));
      expect(screen.getByText("Dettato concluso.")).toBeTruthy();
      fireEvent.click(button("Ripeti la sessione"));
      expect(screen.getByRole("status").textContent).toBe("Ascolta");
      expect(engine.render).toHaveBeenCalledTimes(2);
      expect(prepare).toHaveBeenCalledTimes(batch ? 1 : 0);
    },
  );
  it("cancels preparation without allowing a late result to start playback", async () => {
    stubMedia();
    let complete!: (value: {
      samples: Int16Array<ArrayBuffer>;
      sampleRate: number;
    }) => void;
    const engine = Object.assign(new MockEngine(), {
      render: vi.fn(
        () =>
          new Promise<{ samples: Int16Array<ArrayBuffer>; sampleRate: number }>(
            (resolve) => {
              complete = resolve;
            },
          ),
      ),
    });
    render(<App engine={engine} />);
    customWords("word");
    settings();
    fireEvent.click(button("Prepara il dettato"));
    expect(
      screen.getByRole("heading", { name: "Preparazione audio" }),
    ).toBeTruthy();
    fireEvent.click(button("Annulla"));
    await act(async () =>
      complete({ samples: new Int16Array(8000), sampleRate: 8000 }),
    );
    expect(button("Prepara il dettato")).toBeTruthy();
    expect(screen.queryByText("Audio pronto")).toBeNull();
    expect(document.querySelector("audio")).toBeNull();
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });
});

it("loads the language-specific example and keeps it editable", () => {
  const engine = new MockEngine();
  render(<App engine={engine} />);
  fireEvent.click(button("Spagnolo"));
  fireEvent.click(button("Testo"));
  fireEvent.click(button("Testo di esempio"));
  const input = screen.getByRole("textbox", {
    name: "Il testo da dettare",
  }) as HTMLTextAreaElement;
  expect(input.value).toContain("Hoy es lunes.");
  fireEvent.change(input, { target: { value: "Mi texto nuevo." } });
  expect(input.value).toBe("Mi texto nuevo.");
});
