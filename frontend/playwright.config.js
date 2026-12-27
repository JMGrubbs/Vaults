import { defineConfig, devices } from "@playwright/test";
import process from "node:process";

export default defineConfig({
  testDir: "./tests/e2e",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:15175",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- --host 0.0.0.0 --port 15175 --strictPort",
    url: "http://localhost:15175",
    env: { VITE_AUTH_SERVICE_BACKEND_URL: "http://localhost:18002" },
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
