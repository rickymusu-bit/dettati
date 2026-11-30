import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import UpdateNotice from "./UpdateNotice";
vi.mock("./lib/site-updates", () => ({
  watchUpdates: (notify: (v: string) => void) => { notify("new"); return () => {}; },
  updateUrl: vi.fn(),
}));
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });
it("defers the update button throughout preparation and the dictation", () => {
  vi.stubEnv("PROD", true);
  const { rerender } = render(<UpdateNotice busy />);
  const button = screen.getByRole("button", { name: "Aggiorna" }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  expect(screen.getByRole("status").textContent).toContain("aggiornamento");
  fireEvent.click(button);
  rerender(<UpdateNotice busy={false} />);
  expect(button.disabled).toBe(false);
});
