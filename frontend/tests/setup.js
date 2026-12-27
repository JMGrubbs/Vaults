import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

vi.stubEnv("VITE_AUTH_SERVICE_BACKEND_URL", "http://localhost:8002");
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
