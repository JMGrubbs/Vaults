import { afterEach, expect, test, vi } from "vitest";
import { api, notifySessionExpired, SESSION_EXPIRED_EVENT } from "../src/services/api";
import { loginUser, logoutUser, registerUser } from "../src/services/AuthService";
import { getCurrentUser } from "../src/services/User";
import { accountError, changePassword, endAppSessions, getAccount, getAppSessions, updateAccount } from "../src/services/Account";

const originalAdapter = api.defaults.adapter;
afterEach(() => { api.defaults.adapter = originalAdapter; });

test("browser auth wrappers call only the Vault namespace and return response bodies", async () => {
  const requests = [];
  api.defaults.adapter = async (config) => {
    requests.push({ method: config.method, url: config.url, data: config.data });
    return { data: { ok: true }, status: 200, statusText: "OK", headers: {}, config };
  };
  expect(await registerUser("person@example.com", "Valid1!Password")).toEqual({ ok: true });
  expect(await loginUser("person@example.com", "Valid1!Password")).toEqual({ ok: true });
  expect(await getCurrentUser()).toEqual({ ok: true });
  expect(await logoutUser()).toEqual({ ok: true });
  expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
    "post /api/v1/vault/auth/register",
    "post /api/v1/vault/auth/login",
    "get /api/v1/vault/auth/me",
    "post /api/v1/vault/auth/logout",
  ]);
  expect(JSON.parse(requests[0].data)).toEqual({ email: "person@example.com", password: "Valid1!Password" });
});

test("session expiration sends one browser event", () => {
  const received = vi.fn();
  window.addEventListener(SESSION_EXPIRED_EVENT, received, { once: true });
  notifySessionExpired();
  expect(received).toHaveBeenCalledOnce();
});

test("account wrappers use the Vault account namespace", async () => {
  const requests = [];
  api.defaults.adapter = async (config) => {
    requests.push({ method: config.method, url: config.url, data: config.data });
    return { data: { ok: true }, status: 200, statusText: "OK", headers: {}, config };
  };
  await getAccount();
  await updateAccount({ display_name: "Ada" });
  await changePassword("old", "new");
  await getAppSessions();
  await endAppSessions("https://notes.example.com");
  expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
    "get /api/v1/vault/account",
    "patch /api/v1/vault/account",
    "post /api/v1/vault/account/password",
    "get /api/v1/vault/account/apps",
    "post /api/v1/vault/account/apps/disconnect",
  ]);
  expect(JSON.parse(requests[4].data)).toEqual({ origin: "https://notes.example.com" });
});

test("account errors present validation details without rendering objects", () => {
  expect(accountError({ response: { data: { detail: "Wrong password" } } }, "fallback")).toBe("Wrong password");
  expect(accountError({ response: { data: { detail: [{ msg: "Unknown time zone" }] } } }, "fallback")).toBe("Unknown time zone");
  expect(accountError({ response: { data: { detail: [] } } }, "fallback")).toBe("fallback");
  expect(accountError(new Error("offline"), "fallback")).toBe("fallback");
});

test.each([
  ["", "not configured"],
  ["ftp://example.com", "HTTP or HTTPS"],
  ["not a url", "invalid"],
])("bad API URL %j reports a configuration error", async (url, message) => {
  vi.resetModules();
  vi.stubEnv("VITE_AUTH_SERVICE_BACKEND_URL", url);
  vi.stubEnv("VITE_BACKEND_URL", "");
  const { apiConfigError } = await import("../src/services/api");
  expect(apiConfigError).toContain(message);
  vi.stubEnv("VITE_AUTH_SERVICE_BACKEND_URL", "http://localhost:8002");
});

test("legacy local API URL remains usable when the new setting is absent", async () => {
  vi.resetModules();
  vi.stubEnv("VITE_AUTH_SERVICE_BACKEND_URL", "");
  vi.stubEnv("VITE_BACKEND_URL", "http://localhost:8002");
  const { api, apiConfigError } = await import("../src/services/api");
  expect(apiConfigError).toBeNull();
  expect(api.defaults.baseURL).toBe("http://localhost:8002");
  vi.stubEnv("VITE_AUTH_SERVICE_BACKEND_URL", "http://localhost:8002");
  vi.stubEnv("VITE_BACKEND_URL", "");
});
