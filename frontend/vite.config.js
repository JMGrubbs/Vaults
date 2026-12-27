import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.js"],
    exclude: ["tests/e2e/**", "node_modules/**"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{js,jsx}"],
      exclude: ["src/main.jsx"],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
  server: {
    port: 5173,
    host: "0.0.0.0",
    allowedHosts: ["dvaults.johnmgrubbs.io", "vaults.johnmgrubbs.io"],
  },
});
