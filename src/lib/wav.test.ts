// @vitest-environment node
import { expect, it } from "vitest";
import { encodeWav } from "./prepared-audio";
import { decodeWav } from "./wav";
it("decodes signed mono PCM and skips unknown padded RIFF chunks", async () => {
  const original = await encodeWav(
    [new Int16Array([-32768, -1, 0, 32767])],
    24000,
  ).arrayBuffer();
  const padded = new Uint8Array(original.byteLength + 10);
  padded.set(new Uint8Array(original, 0, 12));
  padded.set([74, 85, 78, 75, 1, 0, 0, 0, 42, 0], 12);
  padded.set(new Uint8Array(original, 12), 22);
  new DataView(padded.buffer).setUint32(4, padded.length - 8, true);
  expect(decodeWav(padded.buffer)).toEqual({
    sampleRate: 24000,
    samples: new Int16Array([-32768, -1, 0, 32767]),
  });
});
it("rejects truncated, non-PCM and stereo audio", async () => {
  const wav = await encodeWav([new Int16Array([1, 2])], 8000).arrayBuffer();
  expect(() => decodeWav(wav.slice(0, -1))).toThrow("incompleto");
  for (const [offset, value] of [
    [20, 3],
    [22, 2],
    [34, 8],
  ]) {
    const invalid = wav.slice(0);
    new DataView(invalid).setUint16(offset, value, true);
    expect(() => decodeWav(invalid)).toThrow("non supportato");
  }
});
