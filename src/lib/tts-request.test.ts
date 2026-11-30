// @vitest-environment node
import { expect, it } from "vitest";
import {
  billableCharacters,
  buildSsml,
  maximumSsmlBytes,
  speechBatches,
  speechRequestBytes,
} from "../../shared/tts-request";
it("batches by actual UTF-8 bytes including escaped SSML and separator marks", () => {
  const segments = Array.from({ length: 90 }, (_, i) =>
    `${i}: éèö&<>"`.repeat(10),
  );
  const batches = speechBatches(segments);
  expect(batches.length).toBeGreaterThan(1);
  expect(batches.flat()).toEqual(segments);
  for (const batch of batches) {
    expect(
      new TextEncoder().encode(buildSsml(batch)).length,
    ).toBeLessThanOrEqual(maximumSsmlBytes);
    expect(speechRequestBytes(batch)).toBeLessThanOrEqual(5000);
  }
});
it("rejects a single oversized escaped or multibyte segment before any requests", () => {
  expect(() => speechBatches(["valid", "&".repeat(1000)])).toThrow(
    "troppo lungo",
  );
  expect(() => speechBatches(["€".repeat(1700)])).toThrow("troppo lungo");
});
it("estimates billable SSML without charging mark tags", () => {
  expect(billableCharacters(["one", "two"])).toBe(
    '<speak>one<break time="200ms"/>two</speak>'.length,
  );
});

it("adds only non-speaking timepoints to a continuous full reading", async () => {
  const { buildContinuousSsml } = await import("../../shared/tts-request");
  expect(
    buildContinuousSsml(["On Saturday morning,", "we went outside."]),
  ).toBe(
    '<speak>On Saturday morning, <mark name="s1"/>we went outside.</speak>',
  );
  expect(buildContinuousSsml(["one", "two"])).not.toContain("<break");
});
