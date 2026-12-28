import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  webServer: { command: "npm run dev:shop", url: "http://localhost:5173", reuseExistingServer: true },
});
