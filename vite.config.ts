import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/dettati/",
  plugins: [react()],
  test: { environment: "jsdom", clearMocks: true },
});
