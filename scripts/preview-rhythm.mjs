import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const root = process.env.DETTATI_VISUAL_TOOLS ?? "/tmp/dettati-theme-verification";
const { chromium } = await import(pathToFileURL(resolve(root, "node_modules/playwright-core/index.mjs")));
const { default: AxeBuilder } = await import(pathToFileURL(resolve(root, "node_modules/@axe-core/playwright/dist/index.mjs")));
const output = resolve("docs/previews/rhythm");
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.DETTATI_CHROMIUM_PATH ?? "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });
const results = [];
try {
  for (const [name, width, height, touch] of [["desktop", 1280, 1000, false], ["mobile", 390, 844, true], ["narrow", 320, 844, true], ["zoom-200", 640, 1000, false]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: name === "zoom-200" ? 2 : 1 });
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:3001/dettati/");
    await page.getByRole("button", { name: "Inglese", exact: true }).click();
    await page.getByRole("button", { name: "Lista di parole", exact: true }).click();
    await page.getByRole("button", { name: "Tempo e calendario", exact: true }).click();
    await page.getByRole("button", { name: "Conferma la lista", exact: true }).click();
    const check = async (state) => {
      await page.locator(".rhythm-controls").scrollIntoViewIfNeeded();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Overflow: ${name}/${state}`);
      const audit = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      assert.deepEqual(audit.violations.map((v) => ({ id: v.id, impact: v.impact })), [], `${name}/${state}`);
      results.push({ viewport: name, state, axeViolations: [], horizontalOverflow: false });
      if (name !== "narrow") await page.screenshot({ path: resolve(output, `${name}-${state}.jpg`), type: "jpeg", quality: 85, fullPage: true });
    };
    assert.equal(await page.locator(".advanced-settings").evaluate((node) => node.open), false);
    assert.equal(await page.getByLabel("Lunghezza delle sequenze").count(), 0);
    await check("word-presets");
    await page.getByText("Impostazioni avanzate", { exact: true }).click();
    await page.getByLabel("Velocità di pronuncia").selectOption("natural");
    await page.getByLabel("Secondi per scrivere ogni parola").fill("3.5");
    await page.getByText("Personalizzato", { exact: true }).waitFor();
    await check("customized");
    await page.getByRole("button", { name: "Torna alle modalità", exact: true }).click();
    await page.getByRole("button", { name: "Testo", exact: true }).click();
    await page.getByRole("button", { name: /Hedgehog spines/ }).click();
    await page.getByText("Impostazioni avanzate", { exact: true }).click();
    await page.getByLabel("Lunghezza delle sequenze").selectOption("long");
    await check("text-grouping");
    await context.close();
  }
  await writeFile(resolve(output, "verification.json"), JSON.stringify({ method: "Chromium emulated desktop/touch/reflow; pending real Android/iOS screen-lock verification", results }, null, 2) + "\n");
  console.log(JSON.stringify({ states: results.length, axeViolations: 0 }));
} finally { await browser.close(); }
