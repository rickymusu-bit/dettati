/** Optional browser tools: see docs/tema-grafico.md. All fixtures stay in /tmp. */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const { chromium } = await import(pathToFileURL(resolve(process.env.DETTATI_VISUAL_TOOLS ?? "/tmp/dettati-theme-verification", "node_modules/playwright-core/index.mjs")));
const directory = await mkdtemp(join(tmpdir(), "dettati-releases-"));
let browser, server;
try {
  for (const id of ["old", "new"]) {
    const result = spawnSync("node", ["node_modules/vite/bin/vite.js", "build", "--outDir", join(directory, id)], {
      env: { ...process.env, GITHUB_SHA: id, GITHUB_RUN_ID: "1", GITHUB_RUN_ATTEMPT: "1" },
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
  }
  let release = "old", staleEntry = false, staleAlways = false, oldAssetsAvailable = true;
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
  server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const path = url.pathname.replace(/^\/dettati\//, "") || "index.html";
    const version = path === "index.html" && (staleAlways || staleEntry && !url.searchParams.has("v")) ? "old" : release;
    const candidates = path.startsWith("assets/") ? [version, version === "old" ? "new" : "old"] : [version];
    for (const candidate of candidates) {
      if (!oldAssetsAvailable && candidate === "old" && path.startsWith("assets/")) continue;
      const file = resolve(directory, candidate, path);
      if (!file.startsWith(join(directory, candidate) + "/")) break;
      try {
        const body = await readFile(file);
        const extension = file.slice(file.lastIndexOf("."));
        response.writeHead(200, { "Content-Type": types[extension] ?? "application/octet-stream", "Cache-Control": "max-age=600" });
        response.end(body); return;
      } catch { /* Try the other build for an asset still used by an open tab. */ }
    }
    response.writeHead(404); response.end();
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${server.address().port}/dettati/`;
  browser = await chromium.launch({ executablePath: process.env.DETTATI_CHROMIUM_PATH ?? "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.clock.install();
  await page.goto(base);
  await page.getByRole("heading", { name: "Lingua", exact: true }).waitFor();
  release = "new";
  await page.clock.runFor(60001);
  await page.getByRole("button", { name: "Aggiorna", exact: true }).click();
  await page.waitForURL(/v=new\.1\.1/);
  await page.getByRole("heading", { name: "Lingua", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Aggiorna", exact: true }).count(), 0);
  staleEntry = true;
  await page.goto(`${base}?lang=fr#crediti`);
  await page.waitForURL(/v=new\.1\.1/);
  assert.equal(new URL(page.url()).hash, "#crediti");
  assert.equal(new URL(page.url()).searchParams.get("lang"), "fr");
  // A clean browser must recover even after Pages deletes the old hashed JS.
  oldAssetsAvailable = false;
  const fresh = await browser.newPage();
  await fresh.goto(base);
  await fresh.waitForURL(/v=new\.1\.1/);
  await fresh.getByRole("heading", { name: "Lingua", exact: true }).waitFor();
  await fresh.close();
  oldAssetsAvailable = true;
  staleAlways = true;
  let navigations = 0;
  page.on("request", (request) => { if (request.isNavigationRequest() && request.resourceType() === "document") navigations++; });
  await page.goto(base);
  await page.getByRole("button", { name: "Aggiorna", exact: true }).waitFor();
  assert.equal(navigations, 2, "A stale CDN edge must not cause a reload loop");
  console.log("Due build reali: scheda aperta, ingresso in cache con vecchio JS rimosso, URL e prevenzione cicli verificati.");
} finally {
  await browser?.close();
  if (server) await new Promise((done) => server.close(done));
  await rm(directory, { recursive: true, force: true });
}
