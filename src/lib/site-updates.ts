export const appVersion = __APP_VERSION__;

/** A query unique to each check also bypasses shared Pages caches. */
export async function publishedVersion(
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<string | null> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) controller.abort();
  const timeout = setTimeout(abort, 1500);
  try {
    const url = `${import.meta.env.BASE_URL}version.json?check=${crypto.randomUUID()}`;
    // The race bounds startup even if a browser/network implementation ignores abort.
    const aborted = new Promise<never>((_, reject) => {
      const fail = () => reject(new DOMException("Annullato", "AbortError"));
      if (controller.signal.aborted) fail();
      else controller.signal.addEventListener("abort", fail, { once: true });
    });
    const response = await Promise.race([
      fetcher(url, { cache: "no-store", credentials: "omit", signal: controller.signal }),
      aborted,
    ]);
    if (!response.ok) return null;
    const data = await Promise.race([response.json(), aborted]);
    return typeof data?.version === "string" && /^[a-zA-Z0-9._-]{1,160}$/.test(data.version)
      ? data.version : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

export function updateUrl(href: string, version: string): string {
  const url = new URL(href);
  url.searchParams.set("v", version);
  url.searchParams.set("_refresh", crypto.randomUUID());
  return url.href;
}

export async function refreshAtStartup(
  location: Pick<Location, "href" | "replace"> = window.location,
  check = publishedVersion,
  current = appVersion,
): Promise<boolean> {
  const version = await check();
  if (!version || version === current || new URL(location.href).searchParams.get("v") === version)
    return false;
  location.replace(updateUrl(location.href, version));
  return true;
}

/** Visible tabs only; focus/pageshow share a throttle and an in-flight request. */
export function watchUpdates(
  onVersion: (version: string) => void,
  check: (signal: AbortSignal) => Promise<string | null> = (signal) => publishedVersion(fetch, signal),
  current = appVersion,
) {
  let running = false, disposed = false, lastCheck = -Infinity;
  const controller = new AbortController();
  const poll = async () => {
    if (disposed || running || document.visibilityState === "hidden" || Date.now() - lastCheck < 5000) return;
    running = true;
    lastCheck = Date.now();
    try {
      const version = await check(controller.signal);
      if (!disposed && version && version !== current) onVersion(version);
    } catch { /* A failed background check never interrupts the exercise. */ }
    finally { running = false; }
  };
  const interval = setInterval(() => void poll(), 60000);
  const resume = () => { void poll(); };
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("focus", resume);
  window.addEventListener("pageshow", resume);
  void poll();
  return () => {
    disposed = true;
    controller.abort();
    clearInterval(interval);
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("focus", resume);
    window.removeEventListener("pageshow", resume);
  };
}
