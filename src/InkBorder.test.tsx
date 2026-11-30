import { cleanup, render } from "@testing-library/react";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import InkBorder from "./InkBorder";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("is decorative, tracks actual dimensions, preserves identity on selection and disconnects on unmount", () => {
  let notify!: ResizeObserverCallback;
  const disconnect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        notify = callback;
      }
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  let width = 240;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
    () => width,
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(160);
  const { container, rerender, unmount } = render(
    <button className="ink-surface">
      <InkBorder id="card:calendar" />
      Calendario
    </button>,
  );
  const svg = container.querySelector("svg")!;
  expect(svg.getAttribute("aria-hidden")).toBe("true");
  expect(svg.getAttribute("focusable")).toBe("false");
  expect(svg.getAttribute("viewBox")).toBe("0 0 246 166");
  const before = container.querySelector("path")!.getAttribute("d");
  rerender(
    <button className="ink-surface">
      <InkBorder id="card:calendar" selected />
      Calendario
    </button>,
  );
  expect(container.querySelector("path")!.getAttribute("d")).toBe(before);
  expect(svg.classList.contains("ink-border--selected")).toBe(true);
  width = 400;
  act(() => notify([], {} as ResizeObserver));
  expect(svg.getAttribute("viewBox")).toBe("0 0 406 166");
  expect(container.querySelector("path")!.getAttribute("d")).not.toBe(before);
  expect(
    [...container.querySelectorAll("path")].every(
      (p) => p.getAttribute("vector-effect") === "non-scaling-stroke",
    ),
  ).toBe(true);
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
});
