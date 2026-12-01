/** Optional local browser verification. Tooling lives outside application dependencies. */
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const toolRoot =
  process.env.DETTATI_VISUAL_TOOLS ?? "/tmp/dettati-theme-verification";
const { chromium } = await import(
  pathToFileURL(resolve(toolRoot, "node_modules/playwright-core/index.mjs"))
);
const { default: AxeBuilder } = await import(
  pathToFileURL(
    resolve(toolRoot, "node_modules/@axe-core/playwright/dist/index.mjs"),
  )
);
const directory = resolve(process.env.DETTATI_PREVIEW_DIR ?? "docs/previews/notebook-theme");
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.DETTATI_CHROMIUM_PATH ?? "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio"],
});
const results = [],
  gallery = [];
async function settle(page) {
  await page.locator("img").evaluateAll((images) => {
    for (const image of images) image.loading = "eager";
  });
  await page.waitForLoadState("networkidle");
  await page
    .locator("img")
    .evaluateAll((images) =>
      Promise.all(images.map((image) => image.decode())),
    );
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".ink-surface")]
      .filter((el) => el.clientWidth > 0 && el.clientHeight > 0)
      .every(
        (el) =>
          el.querySelector(":scope > .ink-border path") ||
          el.matches(".settings"),
      ),
  );
}
async function check(page, name, viewport, capture = true) {
  if (viewport === "narrow-320") capture = false;
  await settle(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const dimensions = await page.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  assert(
    dimensions.scroll <= dimensions.width,
    `Horizontal overflow: ${viewport}/${name}: ${JSON.stringify(dimensions)}`,
  );
  const ruling = await page.evaluate(() => {
    const header = document.querySelector('.site-header').getBoundingClientRect();
    const origin = header.bottom + scrollY;
    const step = parseFloat(getComputedStyle(document.querySelector('.notebook-page')).lineHeight);
    const error = value => { const r = ((value - origin) % step + step) % step; return Math.min(r, step - r); };
    const blocks = [...document.querySelectorAll('.notebook-block')].filter(el => el.getBoundingClientRect().width > 0);
    const text = [...document.querySelectorAll('.notebook-writing')].filter(el => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0);
    return {
      origin, step,
      blocks: blocks.map(el => { const r = el.getBoundingClientRect(); return {id: el.querySelector('.ink-border')?.dataset.inkId ?? el.className,topError: error(r.top + scrollY),bottomError: error(r.bottom + scrollY)}; }),
      writing: text.map(el => { const marker = document.createElement('span'); marker.style.cssText = 'display:inline-block;width:0;height:0;padding:0;margin:0;border:0;vertical-align:baseline'; el.append(marker); const y = marker.getBoundingClientRect().top + scrollY; marker.remove(); return {text: el.textContent.trim().slice(0,80),baselineError:error(y)}; }),
      content: [...document.querySelectorAll('main,.site-header,.site-credits')].map(el => {const r=el.getBoundingClientRect();return {left:r.left,right:r.right};}),
      logo: (()=>{const r=document.querySelector('.brand-logo').getBoundingClientRect();return {baselineError:Math.abs(r.top + scrollY + r.width * 588 / 2172 - origin)};})(),
    };
  });
  assert(ruling.blocks.every(b => b.topError < 0.75 && b.bottomError < 0.75), `Card ruling: ${viewport}/${name}: ${JSON.stringify(ruling.blocks.filter(b=>b.topError>=.75 || b.bottomError>=.75))}`);
  assert(ruling.writing.every(t=>t.baselineError<0.75), `Text ruling: ${viewport}/${name}: ${JSON.stringify(ruling.writing.filter(t=>t.baselineError>=.75))}`);
  assert(ruling.logo.baselineError<1, `Logo ruling: ${viewport}/${name}`);
  assert(ruling.content.every(r=>r.left>=dimensions.width*.125 && r.right<=dimensions.width*.875+.5), `Paper margins: ${viewport}/${name}`);
  const surface = await page
    .locator(".ink-surface")
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => n.clientWidth > 0)
        .map((n) => ({
          radius: getComputedStyle(n).borderTopLeftRadius,
          pointer: n.querySelector(":scope > .ink-border")
            ? getComputedStyle(n.querySelector(":scope > .ink-border"))
                .pointerEvents
            : "none",
        })),
    );
  assert(
    surface.every((n) => n.radius === "0px" && n.pointer === "none"),
    `Invalid surface: ${name}`,
  );
  const analysis = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  results.push({
    viewport,
    name,
    axeViolations: analysis.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        summary: n.failureSummary,
      })),
    })),
    horizontalOverflow: false,
    ruling,
  });
  if (capture) {
    const file = `${viewport}-${name}.jpg`;
    await page.screenshot({
      path: resolve(directory, file),
      type: "jpeg",
      quality: 85,
      fullPage: ["home", "wizard", "solutions"].includes(name),
    });
    gallery.push({ viewport, name, file });
  }
  assert.equal(
    analysis.violations.length,
    0,
    `Accessibility: ${viewport}/${name}: ${analysis.violations.map((v) => v.id).join(", ")}`,
  );
}
async function run(viewport, width, height, scale = 1, fontSize) {
  if (process.env.DETTATI_PREVIEW_ONLY && process.env.DETTATI_PREVIEW_ONLY !== viewport) return;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    isMobile: width <= 440,
    hasTouch: width <= 440,
    reducedMotion: "reduce",
  });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return ["localhost", "127.0.0.1"].includes(url.hostname) ||
      ["blob:", "data:"].includes(url.protocol)
      ? route.continue()
      : route.abort();
  });
  const page = await context.newPage();
  if (fontSize) await page.addInitScript(size => {
    const apply = () => { document.documentElement.style.fontSize = size + 'px'; };
    if (document.documentElement) apply();
    else document.addEventListener('DOMContentLoaded', apply, {once:true});
  }, fontSize);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto("http://localhost:3000/dettati/");
    await check(page, "home", viewport);
    const identity = await page
      .locator(".languages-grid .ink-border")
      .evaluateAll((xs) =>
        Object.fromEntries(
          xs.map((x) => [
            x.dataset.inkId,
            x.querySelector("path").getAttribute("d"),
          ]),
        ),
      );
    await page.reload();
    await settle(page);
    assert.deepEqual(
      await page
        .locator(".languages-grid .ink-border")
        .evaluateAll((xs) =>
          Object.fromEntries(
            xs.map((x) => [
              x.dataset.inkId,
              x.querySelector("path").getAttribute("d"),
            ]),
          ),
        ),
      identity,
      "Border identity changed on reload",
    );
    await page
      .locator(".languages-grid")
      .evaluate((grid) => grid.prepend(grid.lastElementChild));
    assert.deepEqual(
      await page
        .locator(".languages-grid .ink-border")
        .evaluateAll((xs) =>
          Object.fromEntries(
            xs.map((x) => [
              x.dataset.inkId,
              x.querySelector("path").getAttribute("d"),
            ]),
          ),
        ),
      identity,
      "Border identity changed on reorder",
    );
    await page.reload();
    await settle(page);
    await page.getByRole("button", { name: "Inglese", exact: true }).click();
    await check(page, "modes", viewport);
    await page
      .getByRole("button", { name: "Lista di parole", exact: true })
      .click();
    await check(page, "collections", viewport);
    const seeds = await page
      .locator(".collections-grid .ink-border")
      .evaluateAll((xs) =>
        xs.map((x) => x.querySelector("path").getAttribute("d")),
      );
    assert.equal(
      new Set(seeds).size,
      seeds.length,
      "Different cards share borders",
    );
    await page
      .getByRole("button", { name: "Tempo e calendario", exact: true })
      .click();
    for (const label of [
      "Mesi dell’anno",
      "Ieri, oggi e domani",
      "Momenti della giornata",
      "Stagioni",
      "Orari ed espressioni temporali",
    ])
      await page.getByRole("checkbox", { name: label, exact: true }).uncheck();
    const checkbox = page.getByRole("checkbox", {
      name: "Giorni della settimana",
      exact: true,
    });
    await page.keyboard.press("Tab");
    await checkbox.focus();
    assert.equal(
      await checkbox.evaluate(
        (el) => getComputedStyle(el.closest("label")).outlineStyle,
      ),
      "solid",
      "Keyboard focus is missing",
    );
    assert.equal(
      await checkbox.evaluate(
        (el) =>
          getComputedStyle(
            el.closest("label").querySelector(".ink-border__retrace"),
          ).opacity,
      ),
      "0.9",
      "Selected border is missing",
    );
    await check(page, "wizard", viewport);
    await page
      .getByRole("button", { name: "Conferma la lista", exact: true })
      .click();
    await check(page, "settings", viewport);
    await page.getByRole("button", { name: "Continua", exact: true }).click();
    await page
      .getByRole("button", { name: "Avvia il dettato", exact: true })
      .waitFor({ timeout: 30000 });
    await check(page, "ready", viewport);
    await page
      .getByRole("button", { name: "Avvia il dettato", exact: true })
      .click();
    await page.waitForFunction(
      () => document.querySelector(".phase-name")?.textContent === "Dettato",
      null,
      { timeout: 30000 },
    );
    await page.getByRole("button", { name: "Pausa", exact: true }).click();
    await check(page, "reader", viewport);
    await page.locator('audio').evaluate(audio => {
      audio.muted=true;
      audio.dispatchEvent(new Event('volumechange'));
    });
    await page.getByRole('alertdialog', {name:'Audio disattivato'}).waitFor();
    await check(page, 'volume-alert', viewport, false);
    await page.getByRole('button', {name:'Attiva audio', exact:true}).click();
    await page
      .getByRole("button", { name: "Termina dettato", exact: true })
      .click();
    await check(page, "solutions", viewport);
    assert.equal(
      await page.getByRole("list", { name: "Soluzioni" }).locator("li").count(),
      7,
      "The initial reading did not preserve the full solution order",
    );
    await page.getByRole("link", { name: "Dettati, pagina iniziale" }).click();
    await page.getByRole("button", { name: "Inglese", exact: true }).click();
    await page.getByRole("button", { name: "Testo", exact: true }).click();
    await check(page, "library", viewport);
    await page
      .getByRole("button", { name: "Scuola e CEFR", exact: true })
      .click();
    await check(page, "school-dialog", viewport, false);
    await page.getByRole("button", { name: "Chiudi", exact: true }).click();
    await page
      .locator(".library-card h2")
      .evaluate(
        (el) =>
          (el.textContent =
            "Un titolo molto lungo con parole composte: Donaudampfschifffahrtsgesellschaft e informazioni aggiuntive per verificare la leggibilità"),
      );
    await check(page, "long-title", viewport, false);
    await page.getByRole('link', {name:'Crediti', exact:true}).click();
    await check(page, 'credits', viewport);
    assert.deepEqual(errors, [], "Browser errors");
  } finally {
    await context.close();
  }
}
try {
  await run("desktop", 1280, 1000);
  await run("mobile", 390, 844);
  await run("zoom-200", 640, 500, 2);
  await run("narrow-320", 320, 844);
  await run("large-text", 390, 844, 1, 20);
} finally {
  await browser.close();
  await writeFile(
    resolve(directory, "verification.json"),
    JSON.stringify(
      {
        method:
          "Chromium local UI; axe WCAG A/AA; desktop 1280px, mobile/touch 390px, narrow/touch 320px and 200% equivalent reflow (640 CSS px at DPR 2). No physical-phone test.",
        results,
        gallery,
      },
      null,
      2,
    ) + "\n",
  );
}
console.log(
  JSON.stringify(
    {
      screenshots: gallery.length,
      states: results.length,
      axeViolations: results.reduce((n, r) => n + r.axeViolations.length, 0),
    },
    null,
    2,
  ),
);
