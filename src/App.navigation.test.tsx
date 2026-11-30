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
import { mockEngine, stubMedia } from "./test-support";
import type { PreparedAudio } from "./lib/prepared-audio";
vi.setConfig({ testTimeout: 15000 });
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
function mix() {
  click("Inglese");
  click("Lista di parole");
  click("Mischia le liste");
  fireEvent.click(screen.getByRole("checkbox", { name: "Colori e forme" }));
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
beforeEach(stubMedia);
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("returns through every word-list view and retains removals on Forward", async () => {
  render(<App engine={mockEngine()} />);
  mix();
  fireEvent.click(screen.getByRole("button", { name: /Rimuovi parola.*blue/ }));
  click("Conferma la lista");
  await travel("back");
  expect(screen.getByText("2/3")).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: /Rimuovi parola.*blue/ }),
  ).toBeNull();
  await travel("back");
  expect(screen.getByText("1/3")).toBeTruthy();
  await travel("back");
  expect(screen.getByRole("button", { name: "Testo" })).toBeTruthy();
  await travel("forward");
  await travel("forward");
  expect(
    screen.queryByRole("button", { name: /Rimuovi parola.*blue/ }),
  ).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});
it("keeps mix collection changes out of the history and restores the current selection", async () => {
  render(<App engine={mockEngine()} />);
  mix();
  click("Conferma la lista");
  await travel("back");
  fireEvent.click(screen.getByRole("checkbox", { name: "Tempo e calendario" }));
  await travel("forward");
  await travel("back");
  expect(
    (
      screen.getByRole("checkbox", {
        name: "Tempo e calendario",
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
  await travel("back");
  expect(screen.getByText("1/3")).toBeTruthy();
});
it("returns from predefined text to modes and languages", async () => {
  render(<App engine={mockEngine()} />);
  click("Francese");
  click("Testo");
  expect(screen.getByRole("heading", { name: "Biblioteca" })).toBeTruthy();
  await travel("back");
  expect(screen.getByRole("heading", { name: "Francese" })).toBeTruthy();
  await travel("back");
  expect(screen.getByRole("heading", { name: "Lingua" })).toBeTruthy();
  await travel("forward");
  await travel("forward");
  expect(screen.getByRole("heading", { name: "Biblioteca" })).toBeTruthy();
});
it("keeps mobile Back from the minimal ready screen without an extra UI button", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  mix();
  click("Conferma la lista");
  click("Continua");
  await screen.findByRole("button", { name: "Avvia il dettato" });
  expect(screen.queryByRole("button", { name: "Indietro" })).toBeNull();
  await travel("back");
  expect(screen.getByRole("button", { name: "Continua" })).toBeTruthy();
  await travel("back");
  expect(screen.getByText("2/3")).toBeTruthy();
  expect(document.querySelector("audio")).toBeNull();
});
it("stops playback on mobile Back and never restarts through Forward", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  mix();
  click("Conferma la lista");
  click("Continua");
  await screen.findByRole("button", { name: "Avvia il dettato" });
  click("Avvia il dettato");
  await travel("back");
  expect(document.querySelector("audio")).toBeNull();
  expect(screen.getByRole("button", { name: "Continua" })).toBeTruthy();
  await travel("forward");
  expect(document.querySelector("audio")).toBeNull();
  expect(engine.prepare).toHaveBeenCalledOnce();
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
});
it("aborts loading on mobile Back and ignores late audio", async () => {
  const engine = mockEngine();
  let finish!: (clip: PreparedAudio) => void;
  engine.prepare.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  render(<App engine={engine} />);
  mix();
  click("Conferma la lista");
  click("Continua");
  await waitFor(() => expect(engine.prepare).toHaveBeenCalled());
  await travel("back");
  expect(engine.prepare.mock.calls[0][2].aborted).toBe(true);
  await act(async () =>
    finish({ blob: new Blob(["wav"]), cues: [], total: 1, duration: 1 }),
  );
  expect(document.querySelector("audio")).toBeNull();
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
});

it("returns from solutions to the existing settings entry for a new dictation", async () => {
  const engine = mockEngine();
  render(<App engine={engine} />);
  mix();
  click("Conferma la lista");
  click("Continua");
  await screen.findByRole("button", { name: "Avvia il dettato" });
  await act(async () => click("Avvia il dettato"));
  act(() => {
    const audio = document.querySelector("audio")!;
    audio.currentTime = 0.05;
    audio.dispatchEvent(new Event("timeupdate"));
  });
  click("Termina dettato");
  expect(screen.getByRole("heading", { name: "Soluzioni" })).toBeTruthy();
  await act(async () => {
    const popped = nextPop();
    click("Nuovo dettato");
    await popped;
  });
  expect(screen.getByRole("button", { name: "Continua" })).toBeTruthy();
  expect(document.querySelector("audio")).toBeNull();
  await travel("back");
  expect(screen.getByText("2/3")).toBeTruthy();
  expect(
    (
      screen.getByRole("checkbox", {
        name: "Colori e forme",
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
});

it("opens a dedicated credits view and restores the library search and filters with Back", async () => {
  render(<App engine={mockEngine()} />);
  click("Inglese");
  click("Testo");
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Stevenson" },
  });
  fireEvent.click(screen.getByRole("link", { name: "Crediti" }));
  expect(
    screen.getByRole("heading", { name: "Crediti", level: 1 }),
  ).toBeTruthy();
  expect(screen.queryByRole("searchbox")).toBeNull();
  await travel("back");
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe(
    "Stevenson",
  );
  expect(screen.getByText("1 testo")).toBeTruthy();
});

it("supports a direct credits link and keeps Back inside the site", async () => {
  window.history.replaceState(null, "", "#crediti");
  render(<App engine={mockEngine()} />);
  expect(
    screen.getByRole("heading", { name: "Crediti", level: 1 }),
  ).toBeTruthy();
  expect(window.location.hash).toBe("#crediti");
  await travel("back");
  expect(screen.getByRole("heading", { name: "Lingua" })).toBeTruthy();
  expect(window.location.hash).toBe("");
});
