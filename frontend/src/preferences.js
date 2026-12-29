let mediaQuery;
let mediaListener;

export function applyPreferences(account = {}) {
  if (mediaQuery && mediaListener) mediaQuery.removeEventListener("change", mediaListener);
  mediaQuery = undefined;
  mediaListener = undefined;

  const theme = account.theme || "dark";
  document.documentElement.lang = account.language || "en";
  document.documentElement.dataset.themePreference = theme;

  if (theme === "system" && typeof window.matchMedia === "function") {
    mediaQuery = window.matchMedia("(prefers-color-scheme: light)");
    mediaListener = (event) => { document.documentElement.dataset.theme = event.matches ? "light" : "dark"; };
    document.documentElement.dataset.theme = mediaQuery.matches ? "light" : "dark";
    mediaQuery.addEventListener("change", mediaListener);
  } else {
    document.documentElement.dataset.theme = theme === "light" ? "light" : "dark";
  }
}
