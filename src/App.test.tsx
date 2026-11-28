import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { SpeechEngine, SpeechRequest, Voice } from "./lib/speech";
import { defaults, preferencesKey } from "./lib/preferences";

const italian: Voice = {
  id: "it",
  name: "Voce italiana",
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
  local: false,
};
class MockEngine implements SpeechEngine {
  supported = true;
  available = [italian, british, american];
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
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("dictation UI", () => {
  beforeEach(() =>
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ ...defaults, collectionId: "custom" }),
    ),
  );
  it("requires content and a real voice, loads voices asynchronously", () => {
    const engine = new MockEngine();
    engine.available = [];
    render(<App engine={engine} />);
    const start = screen.getByRole("button", {
      name: "Avvia il dettato",
    }) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
      target: { value: "città,perché" },
    });
    expect(start.disabled).toBe(true);
    act(() => engine.refresh([italian]));
    expect(start.disabled).toBe(false);
    expect(screen.getByText("parole riconosciute").textContent).toContain("2");
  });
  it("removes source text from the DOM, reveals only explicitly, and completes", () => {
    vi.useFakeTimers();
    const engine = new MockEngine();
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({
        ...defaults,
        lang: italian.lang,
        voiceId: italian.id,
        repetitions: 1,
        writePause: 0,
      }),
    );
    render(<App engine={engine} />);
    fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
      target: { value: "SEGRETO,PERCHÉ" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Avvia il dettato" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(document.body.textContent).not.toContain("SEGRETO");
    expect(engine.requests[0].text).toBe("SEGRETO");
    fireEvent.click(screen.getByRole("button", { name: "Mostra soluzione" }));
    expect(screen.getByText("SEGRETO")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Nascondi soluzione" }));
    expect(document.body.textContent).not.toContain("SEGRETO");
    act(() => {
      engine.end();
      vi.runOnlyPendingTimers();
    });
    expect(engine.requests[1].text).toBe("PERCHÉ");
    act(() => {
      engine.end();
      vi.runOnlyPendingTimers();
    });
    expect(screen.getByText("Dettato concluso.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ripeti la sessione" }));
    expect(engine.requests.at(-1)!.text).toBe("SEGRETO");
    expect(engine.active).toBe(true);
    expect(document.body.textContent).not.toContain("SEGRETO");
    fireEvent.click(
      screen.getByRole("button", { name: "Torna alla configurazione" }),
    );
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("SEGRETO,PERCHÉ");
    expect(localStorage.getItem(preferencesKey)).not.toContain("SEGRETO");
  });
  it("persists preferences but clears pasted material after a reload", () => {
    const engine = new MockEngine();
    const first = render(<App engine={engine} />);
    fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
      target: { value: "privato" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Difficile" }));
    fireEvent.change(screen.getByLabelText("Lingua"), {
      target: { value: "en" },
    });
    fireEvent.change(screen.getByLabelText("Variante"), {
      target: { value: "en-US" },
    });
    expect((screen.getByLabelText("Voce") as HTMLSelectElement).value).toBe(
      "us",
    );
    first.unmount();
    render(<App engine={engine} />);
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("");
    expect((screen.getByLabelText("Variante") as HTMLSelectElement).value).toBe(
      "en-US",
    );
    expect(
      (
        screen.getByRole("slider", {
          name: /Regolazione fine/,
        }) as HTMLInputElement
      ).value,
    ).toBe("1.2");
  });
  it("does not silently replace a missing voice or regional variant", () => {
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ ...defaults, lang: "en-AU", voiceId: "australian" }),
    );
    const engine = new MockEngine();
    render(<App engine={engine} />);
    expect((screen.getByLabelText("Variante") as HTMLSelectElement).value).toBe(
      "en-AU",
    );
    expect((screen.getByLabelText("Voce") as HTMLSelectElement).value).toBe("");
    expect(screen.getByText(/La voce salvata non è disponibile/)).toBeTruthy();
  });
  it("cancels preview and session on leaving and ignores stale callbacks", () => {
    const engine = new MockEngine();
    const view = render(<App engine={engine} />);
    fireEvent.click(screen.getByRole("button", { name: "Ascolta la voce" }));
    const old = engine.requests[0];
    fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
      target: { value: "città" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Avvia il dettato" }));
    act(() => old.onError("errore obsoleto"));
    expect(screen.queryByText("errore obsoleto")).toBeNull();
    view.unmount();
    expect(engine.cancel).toHaveBeenCalled();
    expect(engine.listeners.size).toBe(0);
  });
  it("communicates unsupported browsers", () => {
    const engine = new MockEngine();
    engine.supported = false;
    render(<App engine={engine} />);
    expect(screen.getByRole("alert").textContent).toContain("non supporta");
    expect(
      (
        screen.getByRole("button", {
          name: "Avvia il dettato",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
  it("shuffles only once on start and keeps that order when repeating the session", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const engine = new MockEngine();
    render(<App engine={engine} />);
    fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
      target: { value: "uno,due,tre" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Casuale" }));
    fireEvent.click(screen.getByRole("button", { name: "Avvia il dettato" }));
    const callsAfterStart = random.mock.calls.length;
    expect(engine.requests[0].text).toBe("due");
    fireEvent.click(screen.getByRole("button", { name: "Ripeti segmento" }));
    fireEvent.click(screen.getByRole("button", { name: "Successivo" }));
    expect(engine.requests.at(-1)!.text).toBe("tre");
    fireEvent.click(screen.getByRole("button", { name: "Termina dettato" }));
    fireEvent.click(screen.getByRole("button", { name: "Ripeti la sessione" }));
    expect(engine.requests.at(-1)!.text).toBe("due");
    expect(random.mock.calls.length).toBe(callsAfterStart);
  });
  it("starts with a built-in collection, adds harder words without changing speech rate", () => {
    localStorage.clear();
    render(<App engine={new MockEngine()} />);
    expect(
      screen.getAllByRole("button", { name: /Rimuovi parola/ }),
    ).toHaveLength(10);
    fireEvent.click(screen.getByRole("radio", { name: /Avanzato/ }));
    expect(
      screen.getAllByRole("button", { name: /Rimuovi parola/ }),
    ).toHaveLength(30);
    expect(
      screen.getByRole("button", { name: /Rimuovi parola.*perturbazione/ }),
    ).toBeTruthy();
    expect((screen.getByRole("slider") as HTMLInputElement).value).toBe("0.75");
  });
  it("edits each collection and level independently, and restores only the current collection", () => {
    render(<App engine={new MockEngine()} />);
    fireEvent.change(screen.getByLabelText("Raccolta di parole"), {
      target: { value: "colors" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Rimuovi parola 1: rosso" }),
    );
    fireEvent.change(screen.getByLabelText("Aggiungi parole"), {
      target: { value: "blu notte,rosa antico" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi" }));
    expect(
      screen.getAllByRole("button", { name: /Rimuovi parola/ }),
    ).toHaveLength(11);
    fireEvent.click(screen.getByRole("radio", { name: /Intermedio.*20/ }));
    expect(
      screen.getAllByRole("button", { name: /Rimuovi parola/ }),
    ).toHaveLength(20);
    fireEvent.click(screen.getByRole("radio", { name: /Base.*10/ }));
    expect(
      screen.getByRole("button", { name: /Rimuovi parola.*blu notte/ }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Rimuovi parola 1: rosso" }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Ripristina raccolta" }),
    );
    expect(
      screen.getAllByRole("button", { name: /Rimuovi parola/ }),
    ).toHaveLength(10);
    expect(
      screen.queryByRole("button", { name: /Rimuovi parola.*blu notte/ }),
    ).toBeNull();
  });
  it("keeps the custom list when switching themes and text mode, without saving its content", () => {
    const engine = new MockEngine();
    const view = render(<App engine={engine} />);
    fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
      target: { value: "MIOSEGRETO,città,città" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Rimuovi parola 2: città" }),
    );
    fireEvent.change(screen.getByLabelText("Raccolta di parole"), {
      target: { value: "home" },
    });
    fireEvent.change(screen.getByLabelText("Raccolta di parole"), {
      target: { value: "custom" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Testo" }));
    fireEvent.change(screen.getByLabelText("Il testo da dettare"), {
      target: { value: "Un testo separato." },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Lista di parole" }));
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("MIOSEGRETO\ncittà");
    expect(localStorage.getItem(preferencesKey)).not.toContain("MIOSEGRETO");
    view.unmount();
    render(<App engine={engine} />);
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("");
  });
  it("dictates only the chosen number and repeats the same selected subset", () => {
    vi.useFakeTimers();
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({
        ...defaults,
        collectionId: "custom",
        repetitions: 1,
        writePause: 0,
      }),
    );
    const engine = new MockEngine();
    render(<App engine={engine} />);
    fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
      target: { value: "uno,due,tre,quattro" },
    });
    fireEvent.click(screen.getByLabelText("Tutte le parole della lista"));
    fireEvent.change(screen.getByLabelText("Numero di parole"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Avvia il dettato" }));
    expect(screen.queryByLabelText("Parole della lista")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    act(() => {
      engine.end();
      vi.runOnlyPendingTimers();
    });
    act(() => {
      engine.end();
      vi.runOnlyPendingTimers();
    });
    expect(engine.requests.map((request) => request.text)).toEqual([
      "uno",
      "due",
    ]);
    expect(screen.getByText("Dettato concluso.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mostra soluzione" }));
    expect(screen.queryByText("tre", { exact: true })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ripeti la sessione" }));
    expect(engine.requests.at(-1)!.text).toBe("uno");
    expect(engine.active).toBe(true);
  });
  it("reduces the effective count after removals and blocks an empty list", () => {
    render(<App engine={new MockEngine()} />);
    fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
      target: { value: "uno,due,tre" },
    });
    fireEvent.click(screen.getByLabelText("Tutte le parole della lista"));
    fireEvent.click(
      screen.getByRole("button", { name: "Rimuovi parola 3: tre" }),
    );
    expect(
      (screen.getByLabelText("Numero di parole") as HTMLInputElement).value,
    ).toBe("2");
    fireEvent.click(screen.getByRole("button", { name: "Svuota" }));
    expect(
      (
        screen.getByRole("button", {
          name: "Avvia il dettato",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
  it("requires a voice matching a collection language without changing the variant silently", () => {
    render(<App engine={new MockEngine()} />);
    fireEvent.change(screen.getByLabelText("Raccolta di parole"), {
      target: { value: "colors" },
    });
    fireEvent.change(screen.getByLabelText("Lingua della raccolta"), {
      target: { value: "en" },
    });
    expect(
      screen.getByRole("button", { name: "Rimuovi parola 1: red" }),
    ).toBeTruthy();
    expect(
      screen.getByText(/La lingua della voce non corrisponde/),
    ).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: "Avvia il dettato",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    fireEvent.change(screen.getByLabelText("Lingua", { exact: true }), {
      target: { value: "en" },
    });
    expect((screen.getByLabelText("Variante") as HTMLSelectElement).value).toBe(
      "en-GB",
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Avvia il dettato",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
});
