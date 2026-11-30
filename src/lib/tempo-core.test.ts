// @vitest-environment node
import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { stretchSamples, type SoundTouchModule } from "./tempo-core";
// Import the exact separately distributed module, including its published LGPL sources.
const source = readFileSync("public/vendor/soundtouch.js", "utf8");
const module = (await import(
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
)) as SoundTouchModule;
it.each([0.5, 0.75, 0.9, 1, 1.15, 1.5])(
  "preserves pitch and requested duration at %s×",
  (rate) => {
    const sampleRate = 24000;
    const samples = Int16Array.from({ length: sampleRate * 2 }, (_, i) =>
      Math.round(10000 * Math.sin((2 * Math.PI * 440 * i) / sampleRate)),
    );
    const output = stretchSamples(samples, sampleRate, rate, module);
    expect(output.length).toBe(Math.ceil(samples.length / rate));
    const middle = output.slice(
      Math.round(sampleRate * 0.3),
      Math.round(sampleRate * 0.8),
    );
    let crossings = 0;
    for (let i = 1; i < middle.length; i++)
      if (middle[i] >= 0 && middle[i - 1] < 0) crossings++;
    expect(crossings / (middle.length / sampleRate)).toBeCloseTo(440, -1);
    expect(output.some((x) => !Number.isFinite(x))).toBe(false);
  },
);
it("preserves the beginning and ending speech transients while draining buffered overlap", () => {
  const input = new Int16Array(48000);
  for (let i = 0; i < 800; i++) {
    input[100 + i] = 10000;
    input[47000 + i] = -10000;
  }
  for (const rate of [0.75, 1.15]) {
    const output = stretchSamples(input, 24000, rate, module);
    expect(output.slice(0, Math.ceil(3000 / rate)).some((x) => x > 1000)).toBe(
      true,
    );
    expect(output.slice(-Math.ceil(5000 / rate)).some((x) => x < -1000)).toBe(
      true,
    );
  }
});
