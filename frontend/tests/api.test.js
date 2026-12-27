import { expect, test } from "vitest";

test("configured API URL enables browser requests with credentials", async () => {
  const { api, apiConfigError } = await import("../src/services/api.jsx");
  expect(apiConfigError).toBeNull();
  expect(api.defaults.baseURL).toBe("http://localhost:8002");
  expect(api.defaults.withCredentials).toBe(true);
});
