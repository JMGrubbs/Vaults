import { api } from "./api";

export async function getAccount(config = {}) {
  const response = await api.get("/api/v1/vault/account", config);
  return response.data;
}

export async function updateAccount(changes) {
  const response = await api.patch("/api/v1/vault/account", changes);
  return response.data;
}

export function profilePhotoUrl(version = 0) {
  const url = new URL("/api/v1/vault/account/photo", api.defaults.baseURL);
  url.searchParams.set("v", String(version));
  return url.toString();
}

export async function uploadProfilePhoto(file) {
  const form = new FormData();
  form.append("photo", file);
  const response = await api.put("/api/v1/vault/account/photo", form);
  return response.data;
}

export async function deleteProfilePhoto() {
  const response = await api.delete("/api/v1/vault/account/photo");
  return response.data;
}

export async function changePassword(currentPassword, newPassword) {
  const response = await api.post("/api/v1/vault/account/password", {
    current_password: currentPassword,
    new_password: newPassword,
  });
  return response.data;
}

export async function getAppSessions(config = {}) {
  const response = await api.get("/api/v1/vault/account/apps", config);
  return response.data;
}

export async function endAppSessions(origin) {
  const response = await api.post("/api/v1/vault/account/apps/disconnect", { origin });
  return response.data;
}

export function accountError(error, fallback) {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).filter(Boolean).join("; ") || fallback;
  return fallback;
}
