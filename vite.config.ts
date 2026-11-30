import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { transformWithEsbuild } from "vite";

const version = `${process.env.GITHUB_SHA ?? "local"}.${process.env.GITHUB_RUN_ID ?? randomUUID()}.${process.env.GITHUB_RUN_ATTEMPT ?? "1"}`;

export default defineConfig({
  base: "/dettati/",
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), {
    name: "published-version",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      async handler(html) {
        const entry = html.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"[^>]*><\/script>/);
        if (!entry) throw new Error("Modulo di avvio della build non trovato.");
        const source = await readFile(new URL("./src/lib/site-updates.ts", import.meta.url), "utf8");
        const startup = `${source}\nvoid (async () => {
          if (await refreshAtStartup()) return;
          try { await import(__ENTRY_URL__); }
          catch {
            const root = document.getElementById('root');
            const message = document.createElement('p');
            message.textContent = 'Impossibile caricare il sito. Riprova.';
            const retry = document.createElement('button');
            retry.textContent = 'Ricarica';
            retry.onclick = () => window.location.replace(updateUrl(window.location.href, appVersion));
            root?.replaceChildren(message, retry);
          }
        })();`;
        const compiled = await transformWithEsbuild(startup, "site-bootstrap.ts", {
          format: "iife", target: "es2022", minify: true,
          define: {
            __APP_VERSION__: JSON.stringify(version),
            __ENTRY_URL__: JSON.stringify(entry[1]),
            "import.meta.env.BASE_URL": JSON.stringify("/dettati/"),
          },
        });
        return html.replace(entry[0], `<script type="module">${compiled.code}</script>`);
      },
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version }) });
    },
  }],
  test: { environment: "jsdom", clearMocks: true },
});
