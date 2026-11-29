// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { createTtsServer } from "./http.mjs";

const servers = [];
afterEach(async () => {
  for (const server of servers.splice(0))
    await new Promise((resolve) => server.close(resolve));
});
async function setup(options = {}) {
  const synthesize = vi.fn(async () => ({ audio: "AQID", boundaries: [] }));
  const server = createTtsServer({
    synthesize,
    origins: ["https://rickymusu-bit.github.io"],
    ...options,
  });
  servers.push(server);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (
    body = { voice: "es-ES-Neural2-A", rate: 1, segments: ["mañana"] },
    origin = "https://rickymusu-bit.github.io",
  ) =>
    fetch(`${url}/synthesize`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  return { synthesize, url, post };
}
it("allows only configured origins and preserves accented words without storing material", async () => {
  const { post, synthesize, url } = await setup();
  expect((await fetch(`${url}/health`)).status).toBe(200);
  expect((await post(undefined, "https://other.example")).status).toBe(403);
  const result = await post();
  expect(result.status).toBe(200);
  expect(result.headers.get("Access-Control-Allow-Origin")).toBe(
    "https://rickymusu-bit.github.io",
  );
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(synthesize.mock.calls[0][0].segments).toEqual(["mañana"]);
  expect(synthesize).toHaveBeenCalledOnce();
});
it("rejects invalid input before synthesis and hides provider error details", async () => {
  const { post, synthesize } = await setup();
  expect((await post({ voice: "invalid" })).status).toBe(400);
  expect(synthesize).not.toHaveBeenCalled();
  synthesize.mockRejectedValueOnce(new Error("private service details"));
  const response = await post();
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private");
});
it("caps all visitors together at twenty requests per minute and recovers after the window", async () => {
  let time = 100_000;
  const { post, synthesize } = await setup({ now: () => time });
  for (let i = 0; i < 20; i++) expect((await post()).status).toBe(200);
  const limited = await post();
  expect(limited.status).toBe(429);
  expect(limited.headers.get("Retry-After")).toBe("60");
  expect(synthesize).toHaveBeenCalledTimes(20);
  time += 60_000;
  expect((await post()).status).toBe(200);
});
it("serializes synthesis jobs so parallel visitors do not flood the provider", async () => {
  let active = 0;
  let maximum = 0;
  const { post } = await setup({
    synthesize: async () => {
      maximum = Math.max(maximum, ++active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      return { audio: "AQID", boundaries: [] };
    },
  });
  const responses = await Promise.all([post(), post(), post()]);
  expect(responses.every((response) => response.status === 200)).toBe(true);
  expect(maximum).toBe(1);
});
