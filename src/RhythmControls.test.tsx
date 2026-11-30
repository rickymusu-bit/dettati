import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import RhythmControls from "./RhythmControls";
import { rhythmPreset } from "./lib/rhythm";
afterEach(cleanup);
function Example({ text = false }) {
  const [value, setValue] = useState(rhythmPreset("beginner"));
  return <RhythmControls value={value} text={text} onChange={setValue} />;
}
it("shows three presets, keeps advanced controls closed and hides grouping for word lists", () => {
  const { container } = render(<Example />);
  expect(screen.getAllByRole("radio")).toHaveLength(3);
  expect((screen.getByRole("radio", { name: "Principiante" }) as HTMLInputElement).checked).toBe(true);
  expect(container.querySelector("details")!.open).toBe(false);
  expect(screen.queryByLabelText("Lunghezza delle sequenze")).toBeNull();
  fireEvent.click(screen.getByText("Impostazioni avanzate"));
  fireEvent.change(screen.getByLabelText("Secondi per scrivere ogni parola"), { target: { value: "3.5" } });
  expect(screen.getByRole("status").textContent).toBe("Personalizzato");
  fireEvent.click(screen.getByRole("radio", { name: "Intermedio" }));
  expect((screen.getByLabelText("Secondi per scrivere ogni parola") as HTMLInputElement).value).toBe("3");
  expect((screen.getByLabelText("Velocità di pronuncia") as HTMLSelectElement).value).toBe("moderate");
  expect(screen.queryByRole("status")).toBeNull();
});
it("allows independent grouping and resets only to the selected preset", () => {
  render(<Example text />);
  fireEvent.click(screen.getByText("Impostazioni avanzate"));
  fireEvent.change(screen.getByLabelText("Lunghezza delle sequenze"), { target: { value: "long" } });
  expect((screen.getByLabelText("Velocità di pronuncia") as HTMLSelectElement).value).toBe("slow");
  fireEvent.click(screen.getByRole("button", { name: "Ripristina il ritmo principiante" }));
  expect((screen.getByLabelText("Lunghezza delle sequenze") as HTMLSelectElement).value).toBe("short");
});
