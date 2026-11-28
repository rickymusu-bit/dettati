import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
      "SEGRETO,PERCHÉ",
    );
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
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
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
    fireEvent.change(screen.getByRole("textbox"), {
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
    fireEvent.change(screen.getByRole("textbox"), {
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
});
