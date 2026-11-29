// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { buildSsml, createSynthesizer, validateRequest } from "./synthesis.mjs";
import { encodeWav } from "../src/lib/prepared-audio";
const input = {
  voice: "en-GB-Neural2-A",
  rate: 1,
  segments: ["Monday", "Tuesday"],
};
const signal = () => new AbortController().signal;
async function result() {
  const audio = await encodeWav(
    [new Int16Array(52800).fill(1234)],
    24000,
  ).arrayBuffer();
  return {
    audioContent: Buffer.from(audio).toString("base64"),
    timepoints: [{ markName: "s1", timeSeconds: 1.2 }],
  };
}
describe("Google Cloud synthesis", () => {
  it("escapes XML and puts marks only between spoken segments", () => {
    const ssml = buildSsml(['<voice> & "oggi"', "tomorrow"]);
    expect(ssml).toContain("&lt;voice&gt; &amp; &quot;oggi&quot;");
    expect(ssml).toContain('<break time="200ms"/><mark name="s1"/>tomorrow');
    expect(ssml).not.toContain('name="s0"');
    expect(buildSsml(["word"])).toBe("<speak>word</speak>");
  });
  it.each([
    { ...input, voice: "arbitrary" },
    { ...input, rate: 2 },
    { ...input, segments: [] },
    { ...input, segments: [" "] },
    { ...input, segments: ["x".repeat(2001)] },
    { ...input, segments: Array(101).fill("word") },
    { ...input, segments: ["€".repeat(1700)] },
    { ...input, segments: ["&".repeat(1000)] },
  ])(
    "rejects requests outside voice, UTF-8 and escaped SSML limits",
    (invalid) => expect(() => validateRequest(invalid)).toThrow(),
  );
  it("keeps the key in a server-side header and requests WAV, exact locale and timepoints", async () => {
    const payload = await result();
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(payload)));
    const synthesize = createSynthesizer({ apiKey: "test-only-key", fetcher });
    const output = await synthesize(validateRequest(input), signal());
    expect(output.audio).toBe(payload.audioContent);
    expect(output.boundaries).toEqual([
      { start: 0, end: 1 },
      { start: 1.2, end: 2.2 },
    ]);
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe(
      "https://texttospeech.googleapis.com/v1beta1/text:synthesize",
    );
    expect(url).not.toContain("test-only-key");
    expect(options.headers["X-Goog-Api-Key"]).toBe("test-only-key");
    expect(JSON.parse(options.body)).toMatchObject({
      voice: { name: input.voice, languageCode: "en-GB" },
      audioConfig: {
        audioEncoding: "LINEAR16",
        sampleRateHertz: 24000,
        speakingRate: 1,
      },
      enableTimePointing: ["SSML_MARK"],
    });
  });
  it("handles a single segment without edge marks and rejects missing or invalid intermediate timepoints", async () => {
    const payload = await result();
    const fetcher = vi.fn(
      async () => new Response(JSON.stringify({ ...payload, timepoints: [] })),
    );
    const synthesize = createSynthesizer({ apiKey: "test", fetcher });
    expect(
      (
        await synthesize(
          validateRequest({ ...input, segments: ["word"] }),
          signal(),
        )
      ).boundaries,
    ).toEqual([{ start: 0, end: 2.2 }]);
    await expect(
      synthesize(validateRequest(input), signal()),
    ).rejects.toMatchObject({ status: 503 });
    fetcher.mockResolvedValue(
      new Response(
        JSON.stringify({
          ...payload,
          timepoints: [{ markName: "s1", timeSeconds: 10 }],
        }),
      ),
    );
    await expect(
      synthesize(validateRequest(input), signal()),
    ).rejects.toMatchObject({ status: 503 });
  });
  it.each([403, 429, 500])(
    "hides provider error details for HTTP %s",
    async (status) => {
      const fetcher = vi
        .fn()
        .mockResolvedValue(
          new Response("private provider details", { status }),
        );
      await expect(
        createSynthesizer({ apiKey: "test", fetcher })(
          validateRequest(input),
          signal(),
        ),
      ).rejects.toMatchObject({ status: status === 429 ? 429 : 503 });
    },
  );
  it("propagates cancellation before or during synthesis and times out stalled requests", async () => {
    const fetcher = vi.fn(
      (_url, options) =>
        new Promise((_resolve, reject) =>
          options.signal.addEventListener(
            "abort",
            () => reject(options.signal.reason),
            { once: true },
          ),
        ),
    );
    const synthesize = createSynthesizer({ apiKey: "test", fetcher });
    const controller = new AbortController();
    controller.abort();
    await expect(
      synthesize(validateRequest(input), controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(fetcher).not.toHaveBeenCalled();
    const active = new AbortController();
    const job = synthesize(validateRequest(input), active.signal);
    active.abort();
    await expect(job).rejects.toMatchObject({ name: "AbortError" });
    await expect(
      createSynthesizer({ apiKey: "test", fetcher, timeoutMs: 5 })(
        validateRequest(input),
        signal(),
      ),
    ).rejects.toMatchObject({ status: 504 });
  });
});
