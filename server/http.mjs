import { createServer } from "node:http";
import { ApiError, validateRequest } from "./synthesis.mjs";

export function createTtsServer({
  synthesize,
  origins,
  configured = true,
  now = Date.now,
}) {
  const requests = [];
  let tail = Promise.resolve();
  return createServer(async (req, res) => {
    const origin = req.headers.origin;
    const allowed = typeof origin === "string" && origins.includes(origin);
    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      Vary: "Origin",
      ...(allowed
        ? {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Expose-Headers": "Retry-After",
          }
        : {}),
    };
    const reply = (status, value, extra = {}) => {
      if (!res.destroyed && !res.writableEnded) {
        res.writeHead(status, { ...headers, ...extra });
        res.end(JSON.stringify(value));
      }
    };
    if (req.method === "GET" && req.url === "/health") {
      reply(configured ? 200 : 503, { ready: configured });
      return;
    }
    if (!allowed) {
      reply(403, { error: "Origine non autorizzata." });
      return;
    }
    if (req.method === "OPTIONS" && req.url === "/synthesize") {
      res.writeHead(204, headers);
      res.end();
      return;
    }
    if (req.method !== "POST" || req.url !== "/synthesize") {
      reply(404, { error: "Risorsa non trovata." });
      return;
    }
    if (!configured) {
      reply(503, { error: "Servizio vocale non ancora disponibile." });
      return;
    }
    if (!req.headers["content-type"]?.startsWith("application/json")) {
      reply(415, { error: "Formato non valido." });
      return;
    }
    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) controller.abort();
    });
    try {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 50_000) throw new ApiError(413, "Richiesta troppo grande.");
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks).toString("utf8");
      let input;
      try {
        input = JSON.parse(body);
      } catch {
        throw new ApiError(400, "Richiesta non valida.");
      }
      const request = validateRequest(input);
      const time = now();
      while (requests.length && requests[0] <= time - 60_000) requests.shift();
      // Conservative application cap across visitors, independent of the provider quota.
      if (requests.length >= 20) {
        reply(
          429,
          { error: "Troppe preparazioni. Attendi un minuto e riprova." },
          {
            "Retry-After": String(
              Math.max(1, Math.ceil((requests[0] + 60_000 - time) / 1000)),
            ),
          },
        );
        return;
      }
      requests.push(time);
      const job = tail.then(() => {
        if (controller.signal.aborted)
          throw new DOMException("Annullato", "AbortError");
        return synthesize(request, controller.signal);
      });
      tail = job.catch(() => {});
      reply(200, await job);
    } catch (error) {
      if (!controller.signal.aborted)
        reply(error instanceof ApiError ? error.status : 503, {
          error:
            error instanceof ApiError
              ? error.message
              : "Servizio vocale non disponibile. Riprova più tardi.",
        });
    }
  });
}
