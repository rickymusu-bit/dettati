import { afterEach, expect, it, vi } from "vitest";
import { publishedVersion, refreshAtStartup, updateUrl, watchUpdates } from "./site-updates";

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
it("requests an uncached manifest and accepts only a bounded version identifier", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ version: "sha.123.2" }));
  expect(await publishedVersion(fetcher)).toBe("sha.123.2");
  expect(fetcher).toHaveBeenCalledWith(expect.stringMatching(/version\.json\?check=/), expect.objectContaining({ cache: "no-store", credentials: "omit" }));
  fetcher.mockResolvedValue(Response.json({ version: "https://elsewhere.test/" }));
  expect(await publishedVersion(fetcher)).toBeNull();
  fetcher.mockResolvedValue(new Response("missing", { status: 404 }));
  expect(await publishedVersion(fetcher)).toBeNull();
  fetcher.mockRejectedValue(new Error("offline"));
  expect(await publishedVersion(fetcher)).toBeNull();
});
it("bounds both a hanging request and a hanging response body to 1.5 seconds", async () => {
  vi.useFakeTimers();
  for (const fetcher of [
    vi.fn(() => new Promise<Response>(() => {})),
    vi.fn().mockResolvedValue({ ok: true, json: () => new Promise(() => {}) }),
  ]) {
    const pending = publishedVersion(fetcher);
    await vi.advanceTimersByTimeAsync(1500);
    expect(await pending).toBeNull();
  }
});
it("preserves navigation and query parameters while bypassing a previously cached URL", () => {
  const first = updateUrl("https://example.test/dettati/?lang=fr#crediti", "new");
  const url = new URL(first);
  expect(url.pathname).toBe("/dettati/");
  expect(url.hash).toBe("#crediti");
  expect(url.searchParams.get("lang")).toBe("fr");
  expect(url.searchParams.get("v")).toBe("new");
  expect(updateUrl(first, "new")).not.toBe(first);
});
it("refreshes stale entry pages once and prevents loops on inconsistent edge responses", async () => {
  const location = { href: "https://example.test/dettati/", replace: vi.fn() };
  expect(await refreshAtStartup(location, async () => "new", "old")).toBe(true);
  location.href = location.replace.mock.calls[0][0];
  location.replace.mockClear();
  expect(await refreshAtStartup(location, async () => "new", "old")).toBe(false);
  expect(location.replace).not.toHaveBeenCalled();
  expect(await refreshAtStartup(location, async () => null, "old")).toBe(false);
  expect(await refreshAtStartup(location, async () => "old", "old")).toBe(false);
});
it("polls visible tabs, throttles focus and removes listeners and timers", async () => {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  const check = vi.fn().mockResolvedValue("new");
  const notify = vi.fn();
  const stop = watchUpdates(notify, check, "old");
  await vi.advanceTimersByTimeAsync(0);
  expect(notify).toHaveBeenCalledWith("new");
  window.dispatchEvent(new Event("focus"));
  await vi.advanceTimersByTimeAsync(0);
  expect(check).toHaveBeenCalledTimes(1);
  visibility.mockReturnValue("hidden");
  await vi.advanceTimersByTimeAsync(60000);
  expect(check).toHaveBeenCalledTimes(1);
  visibility.mockReturnValue("visible");
  document.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(0);
  expect(check).toHaveBeenCalledTimes(2);
  stop();
  await vi.advanceTimersByTimeAsync(120000);
  window.dispatchEvent(new Event("focus"));
  expect(check).toHaveBeenCalledTimes(2);
  expect(check.mock.calls[0][0].aborted).toBe(true);
});
it("never overlaps checks or notifies after disposal", async () => {
  let resolve!: (version: string) => void;
  const check = vi.fn(() => new Promise<string>((done) => { resolve = done; }));
  const notify = vi.fn();
  const stop = watchUpdates(notify, check, "old");
  window.dispatchEvent(new Event("focus"));
  expect(check).toHaveBeenCalledTimes(1);
  stop();
  resolve("new");
  await Promise.resolve();
  expect(notify).not.toHaveBeenCalled();
});
