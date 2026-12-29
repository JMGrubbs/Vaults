import { afterEach, expect, test, vi } from "vitest";
import { applyPreferences } from "../src/preferences";

afterEach(() => {
  vi.unstubAllGlobals();
  applyPreferences();
});

test("system theme follows the device setting and removes its listener when changed", () => {
  const listeners = new Set();
  const media = {
    matches: false,
    addEventListener: vi.fn((_event, callback) => listeners.add(callback)),
    removeEventListener: vi.fn((_event, callback) => listeners.delete(callback)),
  };
  vi.stubGlobal("matchMedia", () => media);

  applyPreferences({ language: "es", theme: "system" });
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(document.documentElement.lang).toBe("es");
  media.matches = true;
  for (const listener of listeners) listener({ matches: true });
  expect(document.documentElement.dataset.theme).toBe("light");

  applyPreferences({ language: "en", theme: "dark" });
  expect(media.removeEventListener).toHaveBeenCalledOnce();
  expect(listeners.size).toBe(0);
  expect(document.documentElement.dataset.theme).toBe("dark");
});
