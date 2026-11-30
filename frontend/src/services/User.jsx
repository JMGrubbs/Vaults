import { api } from "./api";

export const getCurrentUser = async (config = {}) => {
  const response = await api.get("/api/v1/vault/auth/me", config);
  return response.data;
};
