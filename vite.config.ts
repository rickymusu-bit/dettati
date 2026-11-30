import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { randomUUID } from "node:crypto";

const version = `${process.env.GITHUB_SHA ?? "local"}.${process.env.GITHUB_RUN_ID ?? randomUUID()}.${process.env.GITHUB_RUN_ATTEMPT ?? "1"}`;

export default defineConfig({
  base: "/dettati/",
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), {
    name: "published-version",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version }) });
    },
  }],
  test: { environment: "jsdom", clearMocks: true },
});
