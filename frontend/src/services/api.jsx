import axios from "axios";

const AUTH_URL = import.meta.env.VITE_AUTH_SERVICE_BACKEND_URL || import.meta.env.VITE_BACKEND_URL;

export const apiConfigError = (() => {
  if (!AUTH_URL) return "The authentication service URL is not configured.";
  try {
    const url = new URL(AUTH_URL);
    if (!["http:", "https:"].includes(url.protocol)) {
      return "The authentication service URL must use HTTP or HTTPS.";
    }
  } catch {
    return "The authentication service URL is invalid.";
  }
  return null;
})();
export const SESSION_EXPIRED_EVENT = "watchtower:session-expired";

export const api = axios.create({
  baseURL: AUTH_URL,
  withCredentials: true,
  timeout: 10000,
});

export const notifySessionExpired = () => {
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
};
