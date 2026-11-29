import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { SpeechEngine, SpeechRequest } from "./lib/speech";
class Engine implements SpeechEngine {
  supported = true;
  active = false;
  requests: SpeechRequest[] = [];
  voices() {
    return [
      { id: "gb", name: "English", lang: "en-GB", local: true },
      { id: "es", name: "Español", lang: "es-ES", local: true },
    ];
  }
  subscribeVoices() {
    return () => {};
  }
  speak(request: SpeechRequest) {
    this.active = true;
    this.requests.push(request);
  }
  cancel() {
    this.active = false;
  }
}
function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}
function words() {
  click("Inglese");
  click("Lista di parole");
}
function custom() {
  words();
  click("Scrivi la tua lista");
  fireEvent.change(screen.getByLabelText("Le parole da dettare"), {
    target: { value: "SECRETWORD,Monday" },
  });
  click("Conferma la lista");
}
function nextPop() {
  return new Promise<void>((resolve) =>
    window.addEventListener("popstate", () => resolve(), { once: true }),
  );
}
async function travel(direction: "back" | "forward") {
  await act(async () => {
    const popped = nextPop();
    window.history[direction]();
    await popped;
  });
}
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("browser and mobile Back navigation", () => {
  it("goes through every word-list view and retains edits on Forward", async () => {
    render(<App engine={new Engine()} />);
    const root = window.history.state;
    custom();
    expect(screen.getByText("3/3")).toBeTruthy();
    expect(JSON.stringify(window.history.state)).not.toContain("SECRETWORD");
    await travel("back");
    expect(screen.getByText("2/3")).toBeTruthy();
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("SECRETWORD,Monday");
    await travel("back");
    expect(screen.getByText("1/3")).toBeTruthy();
    await travel("back");
    expect(screen.getByRole("heading", { name: "Inglese" })).toBeTruthy();
    await travel("back");
    expect(screen.getByRole("heading", { name: "Lingua" })).toBeTruthy();
    expect(window.history.state).toEqual(root);
    await travel("forward");
    await travel("forward");
    await travel("forward");
    expect(
      (screen.getByLabelText("Le parole da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("SECRETWORD,Monday");
  });
  it("returns from text to mode and home without losing the text", async () => {
    render(<App engine={new Engine()} />);
    click("Spagnolo");
    click("Testo");
    fireEvent.change(screen.getByLabelText("Il testo da dettare"), {
      target: { value: "Un texto privado." },
    });
    await travel("back");
    expect(screen.getByRole("heading", { name: "Spagnolo" })).toBeTruthy();
    await travel("back");
    expect(screen.getByRole("heading", { name: "Lingua" })).toBeTruthy();
    await travel("forward");
    await travel("forward");
    expect(
      (screen.getByLabelText("Il testo da dettare") as HTMLTextAreaElement)
        .value,
    ).toBe("Un texto privado.");
    expect(JSON.stringify(window.history.state)).not.toContain("privado");
  });
  it("treats composition as a view and keeps checkbox changes out of the back stack", async () => {
    render(<App engine={new Engine()} />);
    words();
    click("Combina le raccolte");
    const length = window.history.length;
    fireEvent.click(screen.getByRole("checkbox", { name: "I colori" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Giorni e mesi" }));
    expect(window.history.length).toBe(length);
    await travel("back");
    expect(
      screen.getByRole("button", { name: "Scrivi la tua lista" }),
    ).toBeTruthy();
    await travel("forward");
    expect(
      (screen.getByRole("checkbox", { name: "I colori" }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(
      (
        screen.getByRole("checkbox", {
          name: "Giorni e mesi",
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
  });
  it("consumes existing history entries when an in-app Back button is used", async () => {
    render(<App engine={new Engine()} />);
    words();
    click("I colori");
    await act(async () => {
      const popped = nextPop();
      click("Indietro");
      await popped;
    });
    await travel("back");
    expect(screen.getByRole("heading", { name: "Inglese" })).toBeTruthy();
  });
  it("records a fast new choice made before the previous back navigation finishes", async () => {
    render(<App engine={new Engine()} />);
    words();
    click("I colori");
    const popped = nextPop();
    click("Indietro");
    click("Scrivi la tua lista");
    await act(async () => {
      await popped;
    });
    expect(screen.getByLabelText("Le parole da dettare")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    await travel("back");
    expect(screen.getByText("1/3")).toBeTruthy();
    await travel("forward");
    expect(screen.getByLabelText("Le parole da dettare")).toBeTruthy();
  });
  it("stops playback on Back and never restarts a session through Forward", async () => {
    const engine = new Engine();
    render(<App engine={engine} />);
    custom();
    click("Avvia il dettato");
    expect(engine.active).toBe(true);
    await travel("back");
    expect(screen.getByText("3/3")).toBeTruthy();
    expect(engine.active).toBe(false);
    await travel("forward");
    expect(screen.getByText("3/3")).toBeTruthy();
    expect(engine.requests).toHaveLength(1);
    expect(engine.active).toBe(false);
  });
  it("aborts preparation on Back and ignores the late synthesis result", async () => {
    let complete!: (value: {
      samples: Int16Array<ArrayBuffer>;
      sampleRate: number;
    }) => void;
    const engine = Object.assign(new Engine(), {
      render: () =>
        new Promise<{ samples: Int16Array<ArrayBuffer>; sampleRate: number }>(
          (resolve) => {
            complete = resolve;
          },
        ),
    });
    render(<App engine={engine} />);
    custom();
    click("Prepara il dettato");
    expect(
      screen.getByRole("heading", { name: "Preparazione audio" }),
    ).toBeTruthy();
    await travel("back");
    await act(async () =>
      complete({ samples: new Int16Array(8000), sampleRate: 8000 }),
    );
    expect(screen.getByText("3/3")).toBeTruthy();
    expect(screen.queryByText("Audio pronto")).toBeNull();
    expect(document.querySelector("audio")).toBeNull();
  });
});
